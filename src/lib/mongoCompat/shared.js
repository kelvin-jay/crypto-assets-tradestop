
const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
const USER_STORAGE_KEY = 'mongoAuthUser';
const TOKEN_STORAGE_KEY = 'mongoAuthToken';

const authListeners = new Set();
const refIntervals = new Map();
const reauthPasswords = new Map();

const safeJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return {};
  }
};

const apiRequest = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await safeJson(response);
  if (!response.ok) {
    const error = new Error(payload.error || `Request failed: ${response.status}`);
    error.code = payload.code || 'request/failed';
    throw error;
  }

  return payload;
};

const normalizeUser = (user) => {
  if (!user) {
    return null;
  }

  return {
    uid: user.uid || user._id,
    email: user.email || '',
    displayName: user.displayName || user.name || '',
    role: user.role || 'user',
    emailVerified: Boolean(user.emailVerified),
    phoneNumber: user.phoneNumber || null,
  };
};

const getAuthToken = () => {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

const setAuthToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
};

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    return normalizeUser(JSON.parse(raw));
  } catch {
    return null;
  }
};

let currentUser = readStoredUser();

const notifyAuth = () => {
  authListeners.forEach((listener) => listener(currentUser));
};

const setCurrentUser = (user, token = getAuthToken()) => {
  currentUser = normalizeUser(user);
  if (currentUser) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(currentUser));
  } else {
    localStorage.removeItem(USER_STORAGE_KEY);
  }

  setAuthToken(token || user?.token || '');
  notifyAuth();
  return currentUser;
};

const addAuthListener = (callback) => {
  authListeners.add(callback);
  callback(currentUser);
  return () => {
    authListeners.delete(callback);
  };
};

const normalizePath = (rawPath = '') =>
  String(rawPath).trim().replace(/^\/+/, '').replace(/\/+$/, '');

const applyLimitToLast = (value, limitToLast) => {
  if (!limitToLast || !value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }

  const entries = Object.entries(value);
  if (entries.length <= limitToLast) {
    return value;
  }

  const trimmed = entries.slice(-limitToLast);
  return Object.fromEntries(trimmed);
};

const createSnapshot = (value) => ({
  val: () => value,
  exists: () => value !== null && value !== undefined,
});

const readPath = async (path, limitToLast) => {
  const normalizedPath = normalizePath(path);
  const query = normalizedPath ? `?path=${encodeURIComponent(normalizedPath)}` : '';
  const payload = await apiRequest(`/db${query}`);
  return applyLimitToLast(payload.value ?? null, limitToLast);
};

const writePath = async (path, value) => {
  const normalizedPath = normalizePath(path);
  const query = normalizedPath ? `?path=${encodeURIComponent(normalizedPath)}` : '';
  await apiRequest(`/db${query}`, {
    method: 'PUT',
    body: JSON.stringify({ value }),
  });
};

const updatePath = async (path, value) => {
  const normalizedPath = normalizePath(path);
  const query = normalizedPath ? `?path=${encodeURIComponent(normalizedPath)}` : '';
  await apiRequest(`/db${query}`, {
    method: 'PATCH',
    body: JSON.stringify({ value }),
  });
};

const removePath = async (path) => {
  const normalizedPath = normalizePath(path);
  const query = normalizedPath ? `?path=${encodeURIComponent(normalizedPath)}` : '';
  await apiRequest(`/db${query}`, {
    method: 'DELETE',
  });
};

const pushPath = async (path, value) => {
  const normalizedPath = normalizePath(path);
  const query = normalizedPath ? `?path=${encodeURIComponent(normalizedPath)}` : '';
  const payload = await apiRequest(`/db/push${query}`, {
    method: 'POST',
    body: JSON.stringify({ value }),
  });

  return payload;
};

class DBRef {
  constructor(path = '') {
    this.path = normalizePath(path);
    this.limitToLastCount = null;
  }

  child(childPath) {
    const merged = [this.path, normalizePath(childPath)].filter(Boolean).join('/');
    const next = new DBRef(merged);
    next.limitToLastCount = this.limitToLastCount;
    return next;
  }

  limitToLast(count) {
    this.limitToLastCount = Number(count) || null;
    return this;
  }

  async once(_eventType, callback) {
    const value = await readPath(this.path, this.limitToLastCount);
    const snapshot = createSnapshot(value);
    if (typeof callback === 'function') {
      callback(snapshot);
    }
    return snapshot;
  }

  on(_eventType, callback) {
    if (typeof callback !== 'function') {
      return callback;
    }

    const run = async () => {
      const value = await readPath(this.path, this.limitToLastCount);
      callback(createSnapshot(value));
    };

    run();
    const intervalId = window.setInterval(run, 2000);

    const key = `${this.path}::${Date.now()}::${Math.random().toString(36).slice(2)}`;
    refIntervals.set(key, intervalId);
    return key;
  }

  off() {
    for (const [key, intervalId] of refIntervals.entries()) {
      if (key.startsWith(`${this.path}::`)) {
        window.clearInterval(intervalId);
        refIntervals.delete(key);
      }
    }
  }

  async set(value) {
    await writePath(this.path, value);
  }

  async update(value) {
    await updatePath(this.path, value);
  }

  async remove() {
    await removePath(this.path);
  }

  async push(value) {
    const payload = await pushPath(this.path, value ?? null);
    return { key: payload.key };
  }
}

const databaseInstance = {
  __isCompatDatabase: true,
  ref: (path = '') => new DBRef(path),
};

class GoogleAuthProvider {}

const signInWithEmailAndPassword = async (_auth, email, password) => {
  const payload = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  const user = setCurrentUser(payload.user, payload.token);
  return { user };
};

const createUserWithEmailAndPassword = async (_auth, email, password) => {
  const payload = await apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  const user = setCurrentUser(payload.user, payload.token);
  return { user };
};

const signInWithPopup = async (_auth, _provider) => {
  const email = window.prompt('Enter Google account email');
  if (!email) {
    const error = new Error('Google sign-in cancelled');
    error.code = 'auth/popup-closed-by-user';
    throw error;
  }

  const displayName = email.split('@')[0];
  const payload = await apiRequest('/auth/google-login', {
    method: 'POST',
    body: JSON.stringify({ email, displayName }),
  });

  const user = setCurrentUser(payload.user, payload.token);
  return { user };
};

const sendEmailVerification = async (user) => {
  if (!user?.uid) {
    return;
  }

  const payload = await apiRequest('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ uid: user.uid }),
  });

  setCurrentUser(payload.user || user);
};

const sendPasswordResetEmail = async (_auth, email) => {
  await apiRequest('/auth/reset-password-email', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
};

const updateProfile = async (user, data) => {
  if (!user?.uid) {
    throw new Error('No active user found.');
  }

  const payload = await apiRequest('/auth/update-profile', {
    method: 'POST',
    body: JSON.stringify({ uid: user.uid, displayName: data?.displayName || '' }),
  });

  const updatedUser = setCurrentUser(payload.user || user);
  return updatedUser;
};

const EmailAuthProvider = {
  credential: (email, password) => ({ email, password }),
};

const reauthenticateWithCredential = async (user, credential) => {
  await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: credential.email, password: credential.password }),
  });

  if (user?.uid) {
    reauthPasswords.set(user.uid, credential.password);
  }

  return { user };
};

const updatePassword = async (user, newPassword) => {
  if (!user?.uid) {
    throw new Error('No active user found.');
  }

  await apiRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({
      uid: user.uid,
      currentPassword: reauthPasswords.get(user.uid) || '',
      newPassword,
    }),
  });
};

const signOut = async () => {
  setCurrentUser(null, '');
};

const authInstance = {
  get currentUser() {
    return currentUser;
  },
  onAuthStateChanged: addAuthListener,
  signInWithEmailAndPassword: (email, password) =>
    signInWithEmailAndPassword(authInstance, email, password),
  createUserWithEmailAndPassword: (email, password) =>
    createUserWithEmailAndPassword(authInstance, email, password),
  signInWithPopup: (provider) => signInWithPopup(authInstance, provider),
  signOut,
  setPersistence: async () => {},
};

const mongoCompat = {
  initializeApp: () => mongoCompat,
  auth: () => authInstance,
  database: () => databaseInstance,
};

mongoCompat.auth.Auth = { Persistence: { LOCAL: 'local' } };
mongoCompat.auth.GoogleAuthProvider = GoogleAuthProvider;

export {
  API_BASE,
  DBRef,
  EmailAuthProvider,
  GoogleAuthProvider,
  addAuthListener,
  apiRequest,
  authInstance,
  getAuthToken,
  createSnapshot,
  createUserWithEmailAndPassword,
  currentUser,
  databaseInstance,
  normalizePath,
  pushPath,
  reauthenticateWithCredential,
  readPath,
  removePath,
  sendEmailVerification,
  sendPasswordResetEmail,
  setCurrentUser,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updatePath,
  updateProfile,
  writePath,
};

export function getCurrentUser() {
  return currentUser;
}

export function getStoredAuthToken() {
  return getAuthToken();
}

export async function searchUsersByEmail(email) {
  const normalizedEmail = String(email || '')
    .trim()
    .toLowerCase();
  if (!normalizedEmail) {
    return { exists: false, user: null };
  }

  const payload = await apiRequest(
    `/auth/user-by-email?email=${encodeURIComponent(normalizedEmail)}`
  );
  return payload;
}

export default mongoCompat;
