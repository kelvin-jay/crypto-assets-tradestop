import express from 'express';
import UpgradePaymentRequest from '../models/UpgradePaymentRequest.js';
import { requireAuth } from '../db/middleware/auth.js';
import {
  defaultBitcoinWallet,
  networksByCurrency,
  upgradePlans,
} from '../services/UpgradePaymentConfig.js';

const router = express.Router();

const activeRequestStatuses = ['awaiting_instructions', 'awaiting_payment', 'payment_reported'];

router.use(requireAuth);

router.get('/current', async (req, res) => {
  try {
    const request = await UpgradePaymentRequest.findOne({ user: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      accountPlan: req.user.accountPlan || 'starter',
      request,
    });
  } catch (error) {
    console.error('Unable to load current upgrade request.', error);
    return res.status(500).json({ error: 'Unable to load your upgrade request.' });
  }
});

router.post('/requests', async (req, res) => {
  try {
    const planId = String(req.body?.planId || '').trim().toLowerCase();
    const plan = upgradePlans[planId];
    if (!plan) return res.status(400).json({ error: 'Choose a valid upgrade plan.' });

    const requestedCurrency = String(req.body?.currency || 'BTC').trim().toUpperCase();
    if (!Object.hasOwn(networksByCurrency, requestedCurrency)) {
      return res.status(400).json({ error: 'Choose a supported cryptocurrency.' });
    }

    const currentRank = upgradePlans[req.user.accountPlan]?.rank || 0;
    if (plan.rank <= currentRank) {
      return res.status(409).json({ error: 'Choose an upgrade above your current account plan.' });
    }

    const existing = await UpgradePaymentRequest.findOne({
      user: req.user._id,
      status: { $in: activeRequestStatuses },
    }).sort({ createdAt: -1 });
    if (existing) {
      return res.status(409).json({
        error: 'You already have an upgrade request in progress.',
        request: existing,
      });
    }

    const usesBitcoin = requestedCurrency === 'BTC';
    const request = await UpgradePaymentRequest.create({
      user: req.user._id,
      userEmail: req.user.email,
      planId,
      planName: plan.name,
      amountUsd: plan.amountUsd,
      requestedCurrency,
      paymentCurrency: usesBitcoin ? 'BTC' : '',
      paymentNetwork: usesBitcoin ? 'Bitcoin' : '',
      walletAddress: usesBitcoin ? defaultBitcoinWallet : '',
      status: usesBitcoin ? 'awaiting_payment' : 'awaiting_instructions',
    });

    return res.status(201).json({ request });
  } catch (error) {
    console.error('Unable to create upgrade request.', error);
    return res.status(500).json({ error: 'Unable to start your upgrade request.' });
  }
});

router.post('/requests/:requestId/report-payment', async (req, res) => {
  try {
    const request = await UpgradePaymentRequest.findOne({
      _id: req.params.requestId,
      user: req.user._id,
    });
    if (!request) return res.status(404).json({ error: 'Upgrade request not found.' });
    if (request.status !== 'awaiting_payment') {
      return res.status(409).json({ error: 'This request is not ready to report a payment.' });
    }

    request.status = 'payment_reported';
    request.paymentReportedAt = new Date();
    await request.save();
    return res.json({ request });
  } catch (error) {
    console.error('Unable to report upgrade payment.', error);
    return res.status(400).json({ error: 'Unable to report this payment.' });
  }
});

export default router;
