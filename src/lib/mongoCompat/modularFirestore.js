import { DBRef } from './shared';

const doc = (_db, collection, id) => ({ path: [collection, id].filter(Boolean).join('/') });

const setDoc = async (documentRef, value) => {
  const ref = new DBRef(documentRef.path);
  await ref.set(value);
};

export { doc, setDoc };
