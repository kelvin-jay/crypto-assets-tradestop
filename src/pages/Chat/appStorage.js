const readStorage = () => JSON.parse(localStorage.getItem('appStorageDb') || '{}');
const writeStorage = (value) => localStorage.setItem('appStorageDb', JSON.stringify(value));
const readAtPath = (path) => {
  const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!cleanPath) {
    return readStorage();
  }
  const parts = cleanPath.split('/').filter(Boolean);
  let cursor = readStorage();
  for (const part of parts) {
    if (!cursor || typeof cursor !== 'object') {
      return null;
    }
    cursor = cursor[part];
  }
  return cursor;
};
const writeAtPath = (path, value) => {
  const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
  const db = readStorage();
  const parts = cleanPath.split('/').filter(Boolean);
  if (!parts.length) {
    writeStorage(value);
    return;
  }
  let cursor = db;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const segment = parts[i];
    if (!cursor[segment] || typeof cursor[segment] !== 'object') {
      cursor[segment] = {};
    }
    cursor = cursor[segment];
  }
  cursor[parts[parts.length - 1]] = value;
  writeStorage(db);
};
const removeAtPath = (path) => {
  const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!cleanPath) {
    localStorage.removeItem('appStorageDb');
    return;
  }
  const db = readStorage();
  const parts = cleanPath.split('/').filter(Boolean);
  if (!parts.length) {
    localStorage.removeItem('appStorageDb');
    return;
  }
  let cursor = db;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const segment = parts[i];
    if (!cursor[segment] || typeof cursor[segment] !== 'object') {
      return;
    }
    cursor = cursor[segment];
  }
  delete cursor[parts[parts.length - 1]];
  writeStorage(db);
};

const makeSnapshot = (value) => ({
  val: () => value,
  exists: () => value !== null && value !== undefined,
});

const makeRef = (path = '') => {
  const targetPath = String(path || '').replace(/^\/+|\/+$/g, '');
  const latestPeriod = { current: null };

  const refObject = {
    path: targetPath,
    on(eventName, callback) {
      if (typeof callback !== 'function') {
        return this;
      }
      const value = readAtPath(targetPath);
      callback(makeSnapshot(value));
      latestPeriod.current = callback;
      return this;
    },
    once(eventName, callback) {
      if (typeof callback !== 'function') {
        return Promise.resolve();
      }
      const value = readAtPath(targetPath);
      callback(makeSnapshot(value));
      return Promise.resolve();
    },
    set(value) {
      writeAtPath(targetPath, value);
      if (latestPeriod.current) {
        latestPeriod.current(makeSnapshot(value));
      }
      return Promise.resolve();
    },
    update(value) {
      const existing = readAtPath(targetPath) || {};
      writeAtPath(targetPath, { ...existing, ...value });
      if (latestPeriod.current) {
        latestPeriod.current(makeSnapshot(readAtPath(targetPath)));
      }
      return Promise.resolve();
    },
    remove() {
      removeAtPath(targetPath);
      return Promise.resolve();
    },
    push(value) {
      const existing = readAtPath(targetPath) || {};
      const key = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
      const next = { ...existing, [key]: value };
      writeAtPath(targetPath, next);
      if (latestPeriod.current) {
        latestPeriod.current(makeSnapshot(next));
      }
      return Promise.resolve({ key });
    },
    off() {
      latestPeriod.current = null;
      return this;
    },
    limitToLast() {
      return this;
    },
  };

  return refObject;
};

export const db = { ref: (path = '') => makeRef(path) };
export const auth = {
  currentUser: (() => {
    try {
      return JSON.parse(localStorage.getItem('mongoAuthUser') || 'null');
    } catch {
      return null;
    }
  })(),
  onAuthStateChanged(callback) {
    if (typeof callback === 'function') {
      callback(this.currentUser);
    }
    return () => {};
  },
};

export const ref = (path = '') => makeRef(path);
export const set = async (path, value) => makeRef(path).set(value);
export const get = async (pathRef) => {
  const snapshot = await pathRef?.once?.('value');
  return snapshot || makeSnapshot(null);
};
export const child = (refObject, childPath) =>
  makeRef(`${refObject.path || ''}/${childPath}`.replace(/\/+/g, '/'));
export const remove = (path) => makeRef(path).remove();
export const update = (path, value) => makeRef(path).update(value);
