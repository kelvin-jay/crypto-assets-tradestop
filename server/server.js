// server/server.js
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import process from 'node:process';
import cryptoRoutes from './routes/crypto.js';
import stripeRoutes from './routes/stripe.js';
import kyc2faRoutes from './routes/kyc2fa.js'; // ✅ You mistakenly called this "kycRoutes" below
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import fundsRoutes from './routes/funds.js';
import notificationsRoutes from './routes/notifications.js';
import supportRoutes from './routes/support.js';
import announcementsRoutes from './routes/announcements.js';
import dbRoutes from './routes/db.js';
import tradingRoutes from './routes/Trading.js';
import copyTradingRoutes from './routes/copyTradingRoutes.js';
import upgradeRoutes from './routes/upgrade.js';
import siteVisitRoutes from './routes/siteVisits.js';
import { connectMongo, isMongoConnecting, isMongoReady } from './db/mongo.js';
import { ensureAdminUser } from './db/seedAdmin.js';

dotenv.config();
const app = express();

// Simple request logger to help debug routing and 404s
app.use((req, res, next) => {
  console.log(
    `${new Date().toISOString()} ${req.method} ${req.url} - Origin: ${req.headers.origin || '-'} `
  );
  next();
});

app.use(cors());
app.use(express.json());

const requireMongo = (_req, res, next) => {
  if (_req.path === '/') {
    return next();
  }

  if (isMongoReady() || isMongoConnecting()) {
    return next();
  }

  return res.status(503).json({
    error: 'Database unavailable. Configure MONGODB_URI and ensure MongoDB is running.',
  });
};

connectMongo().then(async () => {
  console.log('✅ Connected to MongoDB');
  try {
    await ensureAdminUser();
  } catch (error) {
    console.error('❌ Failed to seed admin user:', error.message);
  }
});

// Routes
app.use('/api', cryptoRoutes); // CoinGecko, MoonPay, NOWPayments
app.use('/api/site-visits', requireMongo, siteVisitRoutes);
app.use('/api/trading', requireMongo, tradingRoutes);
app.use('/api/copy-trading', requireMongo, copyTradingRoutes);
app.use('/api/upgrade', requireMongo, upgradeRoutes);
app.use('/stripe', stripeRoutes); // Stripe checkout
app.use('/auth', requireMongo, authRoutes);
app.use('/api/admin', requireMongo, adminRoutes);
app.use('/api/funds', requireMongo, fundsRoutes);
app.use('/api/notifications', requireMongo, notificationsRoutes);
app.use('/api/support', requireMongo, supportRoutes);
app.use('/api/announcements', requireMongo, announcementsRoutes);
app.use('/db', requireMongo, dbRoutes);

// Keep KYC/2FA routes mounted at root for compatibility with existing frontend paths.
app.use('/', requireMongo, kyc2faRoutes); // ✅ Correct name used here

// Default
app.get('/', (req, res) => res.send('Crypto App Backend API'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Unified server running on port ${PORT}`);
});

export default app;
