import { DBRef, createSnapshot } from './shared';

const resolvePath = (dbOrRef, maybePath) => {
  if (dbOrRef instanceof DBRef) {
    if (!maybePath) {
      return dbOrRef;
    }
    return dbOrRef.child(maybePath);
  }

  return new DBRef(maybePath || '');
};

const ref = (dbOrRef, path = '') => resolvePath(dbOrRef, path);

const child = (dbRef, childPath) => dbRef.child(childPath);

const set = async (dbRef, value) => {
  await dbRef.set(value);
};

const update = async (dbRef, value) => {
  await dbRef.update(value);
};

const get = async (dbRef) => dbRef.once('value');

const remove = async (dbRef) => {
  await dbRef.remove();
};

const push = async (dbRef, value) => dbRef.push(value);

export { child, createSnapshot, get, push, ref, remove, set, update };
