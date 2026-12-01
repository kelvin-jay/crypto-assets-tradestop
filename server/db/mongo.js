import mongoose from 'mongoose';

let isConnected = false;
let isConnecting = false;
let activeConnectPromise = null;
let listenersBound = false;

const RETRY_DELAY_MS = 5000;

const wait = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const bindConnectionListeners = () => {
  if (listenersBound) {
    return;
  }

  listenersBound = true;

  mongoose.connection.on('connected', () => {
    isConnected = true;
    isConnecting = false;
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
  });

  mongoose.connection.on('error', () => {
    isConnected = false;
  });
};

export const isMongoReady = () => mongoose.connection.readyState === 1;

export const isMongoConnecting = () => mongoose.connection.readyState === 2 || isConnecting;

export const connectMongo = async () => {
  bindConnectionListeners();

  if (isMongoReady() || isConnected) {
    return mongoose.connection;
  }

  if (activeConnectPromise) {
    return activeConnectPromise;
  }

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cryptoapp';
  if (!mongoUri) {
    throw new Error('MONGODB_URI is not configured. Add it to your .env file.');
  }

  activeConnectPromise = (async () => {
    while (!isMongoReady()) {
      try {
        isConnecting = true;
        await mongoose.connect(mongoUri, {
          serverSelectionTimeoutMS: 5000,
        });

        isConnected = true;
        isConnecting = false;
        return mongoose.connection;
      } catch (error) {
        isConnected = false;
        isConnecting = false;
        console.error(`❌ MongoDB connection failed: ${error.message}`);
        console.log(`↻ Retrying MongoDB connection in ${RETRY_DELAY_MS / 1000}s...`);
        await wait(RETRY_DELAY_MS);
      }
    }

    return mongoose.connection;
  })();

  try {
    return await activeConnectPromise;
  } finally {
    activeConnectPromise = null;
  }
};
