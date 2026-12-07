import express from 'express';
import axios from 'axios';
import FundsAccount from '../models/FundsAccount.js';
import Deposit from '../models/Deposit.js';
import Withdrawal from '../models/Withdrawal.js';
import KVNode from '../models/KVNode.js';
import { requireAuth } from '../db/middleware/auth.js';
import { defaultBitcoinWallet } from '../services/UpgradePaymentConfig.js';
import {
  createDepositRequest,
  createWithdrawalRequest,
  verifyWithdrawalAuthorization,
} from '../services/FundsService.js';

const router = express.Router();
router.use(requireAuth);

let cachedBitcoinQuote = null;
let cachedBitcoinQuoteAt = 0;
const BITCOIN_QUOTE_CACHE_MS = 30_000;

router.get('/deposit-instructions', async (_req, res) => {
  const now = Date.now();
  if (cachedBitcoinQuote && now - cachedBitcoinQuoteAt < BITCOIN_QUOTE_CACHE_MS) {
    return res.json({
      walletAddress: defaultBitcoinWallet,
      btcUsd: cachedBitcoinQuote,
      quotedAt: new Date(cachedBitcoinQuoteAt).toISOString(),
      quoteSource: 'CoinGecko',
    });
  }

  try {
    const response = await axios.get(
      'https://api.coingecko.com/api/v3/simple/price',
      { params: { ids: 'bitcoin', vs_currencies: 'usd' }, timeout: 8000 }
    );
    const btcUsd = Number(response.data?.bitcoin?.usd);
    if (!Number.isFinite(btcUsd) || btcUsd <= 0) {
      return res.status(503).json({ error: 'Bitcoin price is temporarily unavailable. Please try again.' });
    }

    cachedBitcoinQuote = btcUsd;
    cachedBitcoinQuoteAt = now;
    return res.json({
      walletAddress: defaultBitcoinWallet,
      btcUsd,
      quotedAt: new Date(now).toISOString(),
      quoteSource: 'CoinGecko',
    });
  } catch (error) {
    console.error('Unable to load Bitcoin deposit quote.', error.message);
    return res.status(503).json({ error: 'Bitcoin price is temporarily unavailable. Please try again.' });
  }
});

router.get('/accounts', async (req, res) => {
  try {
    const [accounts, legacyBalancesRecord] = await Promise.all([
      FundsAccount.find({ user: req.user._id }).sort({ currency: 1 }).lean(),
      KVNode.findOne({ path: `users/${req.user._id}/balances` }).select('value').lean(),
    ]);
    const legacyBalances =
      legacyBalancesRecord?.value &&
      typeof legacyBalancesRecord.value === 'object' &&
      !Array.isArray(legacyBalancesRecord.value)
        ? legacyBalancesRecord.value
        : {};
    const balances = {
      ...legacyBalances,
      ...Object.fromEntries(
        accounts.map((account) => [
          account.currency,
          Number(account.availableBalance || 0),
        ])
      ),
    };
    return res.json({
      accounts,
      balances,
      metrics: req.user.adminMetrics || {},
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load funds accounts.' });
  }
});

router.get('/deposits', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const [deposits, total] = await Promise.all([
      Deposit.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Deposit.countDocuments({ user: req.user._id }),
    ]);
    return res.json({ deposits, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load deposit history.' });
  }
});

router.post('/deposits', async (req, res) => {
  try {
    const deposit = await createDepositRequest(req.user, req.body);
    return res.status(201).json({ deposit });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to submit deposit request.' });
  }
});

router.get('/withdrawals', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const [withdrawals, total] = await Promise.all([
      Withdrawal.find({ user: req.user._id })
        .select('-destination')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Withdrawal.countDocuments({ user: req.user._id }),
    ]);
    return res.json({ withdrawals, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load withdrawal history.' });
  }
});

router.post('/withdrawals', async (req, res) => {
  try {
    const withdrawal = await createWithdrawalRequest(req.user, req.body);
    const safeWithdrawal = withdrawal.toObject();
    delete safeWithdrawal.destination;
    return res.status(201).json({ withdrawal: safeWithdrawal });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to submit withdrawal request.' });
  }
});

router.post('/withdrawals/:withdrawalId/authorization/verify', async (req, res) => {
  try {
    const result = await verifyWithdrawalAuthorization(
      req.params.withdrawalId,
      req.user,
      req.body?.code,
      req
    );
    if (result.status !== 200) return res.status(result.status).json({ error: result.error });
    return res.json({
      withdrawalId: result.withdrawalId,
      authorizationStatus: result.authorizationStatus,
    });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to verify authorization.' });
  }
});

export default router;
