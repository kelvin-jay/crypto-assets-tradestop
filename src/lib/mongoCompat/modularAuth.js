import {
  EmailAuthProvider,
  GoogleAuthProvider,
  addAuthListener,
  authInstance,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setCurrentUser,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from './shared';

const getAuth = () => authInstance;

const onAuthStateChanged = (auth, callback) => auth.onAuthStateChanged(callback);

export {
  EmailAuthProvider,
  GoogleAuthProvider,
  addAuthListener,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setCurrentUser,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
};
