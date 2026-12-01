const crypto = require('crypto');
const User = require('../models/User');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const DashboardControlConfig = require('../models/DashboardControlConfig');
const generateToken = require('../utils/generateToken');
const { sendEmail } = require('../services/emailService');
const { setupTwoFA, verifyTwoFAToken } = require('../services/twoFAService');
const { generateUniqueReferralCode } = require('../utils/referralCode');

const DEFAULT_DASHBOARD_CONTROL = {
  signupEnabled: true,
  defaultAccountType: 'standard',
  welcomeTitle: 'Welcome to SwiftTrade',
  welcomeBody: 'Your account is now active. Explore your dashboard and trading tools.',
  clientIdTitle: 'Your Client ID',
  clientIdBodyTemplate:
    'Your account ID is {{clientId}}. Keep this for support and verification requests.',
  referralTitle: 'Referral Program Activated',
  referralBodyTemplate:
    'Your referral code is {{referralCode}}. Visit the Referrals page to copy and share your link instantly.',
  defaultBalancesByAccountType: {
    standard: { USD: 10000, BTC: 0.3, ETH: 2, EUR: 8000 },
    pro: { USD: 25000, BTC: 0.8, ETH: 5, EUR: 15000 },
    enterprise: { USD: 100000, BTC: 3, ETH: 15, EUR: 50000 },
  },
};

const buildAuthPayload = (user) => ({
  token: generateToken(user._id),
  user: {
    id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    accountType: user.accountType,
    role: user.role,
    clientId: user.clientId,
    referralCode: user.referralCode,
    isEmailVerified: user.isEmailVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    balances: user.balances,
    profile: user.profile,
  },
});

const generateClientId = async () => {
  let clientId;
  let exists = true;

  while (exists) {
    clientId = `ST-${Math.floor(100000 + Math.random() * 900000)}`;
    exists = await User.exists({ clientId });
  }

  return clientId;
};

const getOrCreateDashboardControl = async () => {
  let config = await DashboardControlConfig.findOne().sort({ createdAt: -1 });
  if (!config) config = await DashboardControlConfig.create(DEFAULT_DASHBOARD_CONTROL);
  return config;
};

const renderTemplate = (template = '', values = {}) =>
  Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{{${key}}}`, String(value ?? '')),
    String(template || '')
  );

const normalizePhone = (value = '') =>
  String(value || '')
    .replace(/[^\d+]/g, '')
    .slice(0, 24);

const normalizeEmail = (value = '') =>
  String(value || '')
    .trim()
    .toLowerCase();

const register = async (req, res) => {
  const {
    firstName,
    lastName,
    username,
    fullName,
    email,
    password,
    confirmPassword,
    referralCode,
    accountType,
    country,
    phone,
    acceptTerms,
  } = req.body;
  const normalizedEmail = normalizeEmail(email);

  const control = await getOrCreateDashboardControl();

  if (!control.signupEnabled) {
    return res.status(403).json({ message: 'New registrations are temporarily disabled.' });
  }

  if (String(password || '') !== String(confirmPassword || '')) {
    return res.status(400).json({ message: 'Password confirmation does not match.' });
  }

  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(String(password || ''))) {
    return res
      .status(400)
      .json({ message: 'Password must be at least 8 chars and include letters and numbers.' });
  }

  if (acceptTerms !== true) {
    return res.status(400).json({ message: 'You must accept the terms to create an account.' });
  }

  const normalizedUsername = String(username || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  if (normalizedUsername.length < 3 || normalizedUsername.length > 20) {
    return res
      .status(400)
      .json({ message: 'Username must be 3-20 chars (letters, numbers, underscore).' });
  }

  const normalizedFirstName = String(firstName || '').trim();
  const normalizedLastName = String(lastName || '').trim();
  const normalizedFullName =
    `${normalizedFirstName} ${normalizedLastName}`.trim() || String(fullName || '').trim();
  if (normalizedFullName.length < 2) {
    return res.status(400).json({ message: 'First and last name are required.' });
  }

  const normalizedCountry = String(country || '').trim();
  const normalizedPhone = normalizePhone(phone);
  if (!normalizedCountry) return res.status(400).json({ message: 'Country is required.' });
  if (normalizedPhone.length < 7) {
    return res.status(400).json({ message: 'Please provide a valid phone number.' });
  }

  const resolvedAccountType = ['standard', 'pro', 'enterprise'].includes(accountType)
    ? accountType
    : control.defaultAccountType || 'standard';

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) return res.status(400).json({ message: 'Email already exists.' });
  const existingUsername = await User.findOne({ username: normalizedUsername });
  if (existingUsername) return res.status(400).json({ message: 'Username already exists.' });

  const referredByUser = referralCode ? await User.findOne({ referralCode }) : null;
  const emailVerificationToken = crypto.randomBytes(24).toString('hex');
  const clientId = await generateClientId();
  const generatedReferralCode = await generateUniqueReferralCode(User, 8);
  const onboardingBalances =
    control.defaultBalancesByAccountType?.[resolvedAccountType] ||
    DEFAULT_DASHBOARD_CONTROL.defaultBalancesByAccountType.standard;

  const user = await User.create({
    firstName: normalizedFirstName,
    lastName: normalizedLastName,
    fullName: normalizedFullName,
    username: normalizedUsername,
    email: normalizedEmail,
    password,
    accountType: resolvedAccountType,
    clientId,
    balances: onboardingBalances,
    profile: {
      country: normalizedCountry,
      phone: normalizedPhone,
    },
    emailVerificationToken,
    referralCode: generatedReferralCode,
    referredBy: referredByUser?._id,
  });

  await Notification.insertMany([
    {
      user: user._id,
      title: control.welcomeTitle || 'Welcome to SwiftTrade',
      body: control.welcomeBody || DEFAULT_DASHBOARD_CONTROL.welcomeBody,
      type: 'system',
    },
    {
      user: user._id,
      title: control.clientIdTitle || 'Your Client ID',
      body: renderTemplate(
        control.clientIdBodyTemplate || DEFAULT_DASHBOARD_CONTROL.clientIdBodyTemplate,
        { clientId }
      ),
      type: 'admin',
    },
    {
      user: user._id,
      title: control.referralTitle || 'Referral Program Activated',
      body: renderTemplate(
        control.referralBodyTemplate || DEFAULT_DASHBOARD_CONTROL.referralBodyTemplate,
        { referralCode: generatedReferralCode }
      ),
      type: 'system',
    },
    {
      user: user._id,
      title: 'Complete your profile',
      body: 'Add address, date of birth, and KYC documents to unlock full account functionality.',
      type: 'system',
    },
  ]);

  const verifyLink = `${process.env.CLIENT_URL}/verify-email?token=${emailVerificationToken}`;
  await sendEmail({
    to: user.email,
    subject: 'Verify your SwiftTrade email',
    html: `<p>Welcome to SwiftTrade.</p><p>Verify your email: <a href="${verifyLink}">${verifyLink}</a></p>`,
  });

  await ActivityLog.create({ user: user._id, event: 'register', ip: req.ip });
  return res.status(201).json(buildAuthPayload(user));
};

const login = async (req, res) => {
  const { email, password, twoFactorToken } = req.body;
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });

  if (!user || !(await user.matchPassword(password))) {
    return res.status(400).json({ message: 'Invalid credentials.' });
  }

  if (user.twoFactorEnabled) {
    if (!twoFactorToken) {
      return res.status(400).json({ message: '2FA token required.' });
    }
    const valid2FA = verifyTwoFAToken(user.twoFactorSecret, twoFactorToken);
    if (!valid2FA) return res.status(400).json({ message: 'Invalid 2FA token.' });
  }

  user.lastLoginAt = new Date();
  user.lastLoginIP = req.ip;
  await user.save();

  await ActivityLog.create({ user: user._id, event: 'login', ip: req.ip });

  return res.json(buildAuthPayload(user));
};

const verifyEmail = async (req, res) => {
  const { token } = req.query;
  const user = await User.findOne({ emailVerificationToken: token });
  if (!user) return res.status(400).json({ message: 'Invalid verification token.' });

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  await user.save();

  return res.json({ message: 'Email verified successfully.' });
};

const forgotPassword = async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) return res.json({ message: 'If email exists, reset link has been sent.' });

  const token = crypto.randomBytes(24).toString('hex');
  user.resetPasswordToken = token;
  user.resetPasswordExpires = new Date(Date.now() + 1000 * 60 * 30);
  await user.save();

  const resetLink = `${process.env.CLIENT_URL}/reset-password?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: 'SwiftTrade reset password',
    html: `<p>Reset password: <a href="${resetLink}">${resetLink}</a></p>`,
  });

  return res.json({ message: 'If email exists, reset link has been sent.' });
};

const resetPassword = async (req, res) => {
  const { token, newPassword } = req.body;
  const user = await User.findOne({
    resetPasswordToken: token,
    resetPasswordExpires: { $gt: new Date() },
  });

  if (!user) return res.status(400).json({ message: 'Invalid or expired reset token.' });

  user.password = newPassword;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  return res.json({ message: 'Password reset successful.' });
};

const setup2FA = async (req, res) => {
  const user = await User.findById(req.user._id);
  const { base32, qrCodeDataUrl } = await setupTwoFA(user.email);
  user.twoFactorSecret = base32;
  await user.save();

  return res.json({ qrCodeDataUrl, secret: base32 });
};

const enable2FA = async (req, res) => {
  const { token } = req.body;
  const user = await User.findById(req.user._id);

  const valid = verifyTwoFAToken(user.twoFactorSecret, token);
  if (!valid) return res.status(400).json({ message: 'Invalid token.' });

  user.twoFactorEnabled = true;
  await user.save();

  return res.json({ message: '2FA enabled successfully.' });
};

module.exports = {
  register,
  login,
  verifyEmail,
  forgotPassword,
  resetPassword,
  setup2FA,
  enable2FA,
};
