const Investment = require('../models/Investment');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { getIO } = require('../config/socket');

const curatedPlans = [
  {
    id: 'vip-plan',
    name: 'VIP Plan',
    minAmount: 36000,
    maxAmount: 60000,
    durationMonths: 4,
    monthlyRoi: 15.7,
    bonus: 7890,
    accent: 'vip',
    description: '4 months plan with 15.7% monthly returns for high-conviction growth.',
    roiLabel: '700% - 750% ROI',
  },
  {
    id: 'executive-plan',
    name: 'Executive Plan',
    minAmount: 25100,
    maxAmount: 50000,
    durationMonths: 6,
    monthlyRoi: 12.4,
    bonus: 4300,
    accent: 'executive',
    description: 'Balanced medium-term allocation focused on capital growth and flexibility.',
    roiLabel: '420% - 520% ROI',
  },
  {
    id: 'diamond-plan',
    name: 'Diamond Plan',
    minAmount: 15100,
    maxAmount: 32000,
    durationMonths: 3,
    monthlyRoi: 9.6,
    bonus: 2100,
    accent: 'diamond',
    description: 'Fast-entry plan designed for shorter cycles with controlled downside exposure.',
    roiLabel: '220% - 300% ROI',
  },
  {
    id: 'gold-plan',
    name: 'Gold Plan',
    minAmount: 5600,
    maxAmount: 14000,
    durationMonths: 3,
    monthlyRoi: 8.1,
    bonus: 980,
    accent: 'gold',
    description: 'Growth-focused plan for investors seeking strong medium-tier exposure.',
    roiLabel: '150% - 210% ROI',
  },
  {
    id: 'silver-plan',
    name: 'Silver Plan',
    minAmount: 2500,
    maxAmount: 5400,
    durationMonths: 2,
    monthlyRoi: 6.3,
    bonus: 320,
    accent: 'silver',
    description: 'Flexible entry plan with moderate returns and short duration cycles.',
    roiLabel: '90% - 140% ROI',
  },
  {
    id: 'starter-premium-plan',
    name: 'Starter Premium Plan',
    minAmount: 750,
    maxAmount: 2400,
    durationMonths: 1,
    monthlyRoi: 4.8,
    bonus: 85,
    accent: 'starter-premium',
    description: 'Begin with a low entry point while maintaining access to managed returns.',
    roiLabel: '35% - 65% ROI',
  },
];

const listPlans = async (req, res) => {
  const user = await User.findById(req.user._id).select('balances');
  const myPlans = await Investment.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(10);

  res.json({
    plans: curatedPlans,
    balances: user?.balances || {},
    myPlans,
  });
};

const listMyPlans = async (req, res) => {
  const myPlans = await Investment.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(myPlans);
};

const investInPlan = async (req, res) => {
  const { planId, amount, paymentMethod = 'account_balance' } = req.body;
  const numericAmount = Number(amount);

  if (!planId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ message: 'Plan and valid amount are required.' });
  }

  const plan = curatedPlans.find((item) => item.id === planId);
  if (!plan) {
    return res.status(404).json({ message: 'Investment plan not found.' });
  }

  if (numericAmount < plan.minAmount || numericAmount > plan.maxAmount) {
    return res.status(400).json({
      message: `Amount must be between ${plan.minAmount} and ${plan.maxAmount}.`,
    });
  }

  const user = await User.findById(req.user._id);
  if ((user.balances?.USD || 0) < numericAmount) {
    return res.status(400).json({ message: 'Insufficient USD account balance.' });
  }

  user.balances.USD = Number(((user.balances.USD || 0) - numericAmount).toFixed(2));
  await user.save();

  const maturityDate = new Date();
  maturityDate.setMonth(maturityDate.getMonth() + plan.durationMonths);

  const projectedReturn = Number(
    (
      numericAmount +
      numericAmount * ((plan.monthlyRoi / 100) * plan.durationMonths) +
      plan.bonus
    ).toFixed(2)
  );

  const investment = await Investment.create({
    user: user._id,
    planId: plan.id,
    planName: plan.name,
    amount: numericAmount,
    durationMonths: plan.durationMonths,
    monthlyRoi: plan.monthlyRoi,
    projectedReturn,
    paymentMethod,
    maturityDate,
  });

  const transaction = await Transaction.create({
    user: user._id,
    type: 'investment',
    asset: 'USD',
    amount: numericAmount,
    status: 'completed',
    reference: `INV-${investment._id.toString().slice(-6).toUpperCase()}`,
    notes: `Investment: ${plan.name}`,
  });

  await Notification.create({
    user: user._id,
    type: 'wallet',
    title: `${plan.name} activated`,
    body: `Your ${plan.name} investment of $${numericAmount.toLocaleString()} is now active.`,
  });

  const io = getIO();
  if (io) {
    io.to(`user:${user._id}`).emit('wallet:transaction', transaction);
    io.to(`user:${user._id}`).emit('balance:update', user.balances);
  }

  res.status(201).json({
    investment,
    transaction,
    balances: user.balances,
    plans: curatedPlans,
  });
};

module.exports = {
  listPlans,
  listMyPlans,
  investInPlan,
};
