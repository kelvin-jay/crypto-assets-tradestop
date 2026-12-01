import crypto from 'node:crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import speakeasy from 'speakeasy';
import AdminAuditLog from '../models/AdminAuditLog.js';
import Deposit from '../models/Deposit.js';
import FundsAccount from '../models/FundsAccount.js';
import Notification from '../models/Notification.js';
import TransactionLedger from '../models/TransactionLedger.js';
import User from '../models/User.js';
import User2FASecret from '../models/User2FASecret.js';
import Withdrawal from '../models/Withdrawal.js';
import WithdrawalAuthorization from '../models/WithdrawalAuthorization.js';
import { decryptSensitiveValue } from './SensitiveFieldService.js';

const supportedCurrencies = new Set([
  'BTC',
  'ETH',
  'USDT',
  'LTC',
  'BNB',
  'SOL',
  'ADA',
  'TRX',
  'DOGE',
  'MATIC',
  'SHIB',
  'XRP',
]);
const codeLength = 8;

const writeNotification = (session, notification) =>
  Notification.create([notification], { session }).then(([record]) => record);

const writeAudit = (session, req, entry) =>
  AdminAuditLog.create(
    [
      {
        admin: req.user.role === 'admin' ? req.user._id : null,
        actor: req.user._id,
        actorType: req.user.role === 'admin' ? 'admin' : 'user',
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: String(entry.resourceId),
        previousState: entry.previousState ?? null,
        newState: entry.newState ?? null,
        ipAddress: req.ip || '',
        userAgent: String(req.get('user-agent') || '').slice(0, 500),
      },
    ],
    { session }
  ).then(([record]) => record);

const writeLedger = (session, entry) =>
  TransactionLedger.create([entry], { session }).then(([record]) => record);

const normalizeDepositInput = (body = {}) => {
  const amount = Number(body.amount);
  const currency = String(body.currency || '')
    .trim()
    .toUpperCase();
  const network = String(body.network || '').trim();
  const transactionReference = String(body.transactionReference || '').trim();
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero.');
  if (!supportedCurrencies.has(currency)) throw new Error('Unsupported deposit currency.');
  if (!network || network.length > 40) throw new Error('A valid network is required.');
  if (!transactionReference || transactionReference.length > 200)
    throw new Error('A valid transaction reference is required.');
  return { amount, currency, network, transactionReference };
};

const verifyTwoFactor = async (user, token) => {
  const normalizedToken = String(token || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(normalizedToken))
    throw new Error('A valid six-digit authenticator code is required.');
  const secret = await User2FASecret.findOne({ email: user.email })
    .select('+secretEncrypted')
    .lean();
  if (!secret?.secretEncrypted)
    throw new Error('Set up authenticator 2FA before requesting a withdrawal.');
  const valid = speakeasy.totp.verify({
    secret: decryptSensitiveValue(secret.secretEncrypted),
    encoding: 'base32',
    token: normalizedToken,
    window: 1,
  });
  if (!valid) throw new Error('Authenticator code is invalid.');
};

const getCodeSettings = () => {
  const pepper = String(process.env.AUTHORIZATION_CODE_SECRET || '');
  const expiryMinutes = Math.min(
    120,
    Math.max(1, Number(process.env.AUTHORIZATION_CODE_EXPIRY_MINUTES) || 30)
  );
  const maxAttempts = Math.min(
    10,
    Math.max(1, Number(process.env.AUTHORIZATION_CODE_MAX_ATTEMPTS) || 5)
  );
  if (pepper.length < 32) {
    const error = new Error('Withdrawal authorization is not configured on the server.');
    error.status = 503;
    throw error;
  }
  return { pepper, expiryMinutes, maxAttempts };
};

const hashAuthorizationCode = (code, pepper) =>
  crypto.createHmac('sha256', pepper).update(code).digest('hex');

const createMailTransport = () => {
  const host = String(process.env.SMTP_HOST || '');
  const user = String(process.env.SMTP_USER || '');
  const password = String(process.env.SMTP_PASSWORD || '');
  const port = Number(process.env.SMTP_PORT) || 587;
  if (!host || !user || !password) {
    const error = new Error('Secure authorization email delivery is not configured.');
    error.status = 503;
    throw error;
  }
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass: password },
  });
};

export const createDepositRequest = async (user, body) => {
  const input = normalizeDepositInput(body);
  if (user.status && user.status !== 'active')
    throw new Error('This account cannot submit deposit requests.');
  const existing = await Deposit.findOne({
    user: user._id,
    currency: input.currency,
    transactionReference: input.transactionReference,
  });
  if (existing) {
    const error = new Error('That transaction reference has already been submitted.');
    error.status = 409;
    throw error;
  }
  const deposit = await Deposit.create({ user: user._id, ...input, method: 'crypto' });
  return deposit;
};

export const approveDeposit = async (depositId, req, status, reviewNote = '') => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const deposit = await Deposit.findById(depositId).session(session);
      if (!deposit) {
        const error = new Error('Deposit not found.');
        error.status = 404;
        throw error;
      }
      if (deposit.status !== 'pending') {
        const error = new Error('Deposit is no longer pending.');
        error.status = 409;
        throw error;
      }
      const previousState = { status: deposit.status };
      if (status === 'approved') {
        const account = await FundsAccount.findOneAndUpdate(
          { user: deposit.user, currency: deposit.currency },
          {
            $setOnInsert: { user: deposit.user, currency: deposit.currency },
            $set: { status: 'active' },
          },
          { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, session }
        );
        const previousBalance = account.availableBalance;
        account.availableBalance += deposit.amount;
        await account.save({ session });
        await writeLedger(session, {
          user: deposit.user,
          fundsAccount: account._id,
          balanceType: 'available',
          type: 'deposit',
          amount: deposit.amount,
          currency: deposit.currency,
          previousBalance,
          resultingBalance: account.availableBalance,
          referenceType: 'deposit',
          referenceId: String(deposit._id),
          idempotencyKey: `deposit:${deposit._id}:credit`,
          description: 'Admin-approved crypto deposit.',
          performedBy: req.user._id,
        });
      }
      deposit.status = status;
      deposit.reviewedBy = req.user._id;
      deposit.reviewedAt = new Date();
      deposit.reviewNote = String(reviewNote || '').slice(0, 500);
      await deposit.save({ session });
      await writeAudit(session, req, {
        action: status === 'approved' ? 'deposit.approved' : 'deposit.rejected',
        resourceType: 'deposit',
        resourceId: deposit._id,
        previousState,
        newState: { status: deposit.status, reviewNote: deposit.reviewNote },
      });
      await writeNotification(session, {
        user: deposit.user,
        type: 'deposit',
        title: `Deposit ${status}`,
        message:
          status === 'approved'
            ? `Your ${deposit.amount} ${deposit.currency} deposit was approved.`
            : `Your ${deposit.currency} deposit request was declined.`,
        metadata: { depositId: String(deposit._id), status },
      });
      result = deposit;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const createWithdrawalRequest = async (user, body) => {
  if (user.status && user.status !== 'active')
    throw new Error('This account cannot request withdrawals.');
  if (user.withdrawalsDisabled) throw new Error('Withdrawals are disabled for this account.');
  await verifyTwoFactor(user, body.twoFactorCode);
  const amount = Number(body.amount);
  const currency = String(body.currency || '')
    .trim()
    .toUpperCase();
  const network = String(body.network || '').trim();
  const destination = String(body.destination || '').trim();
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero.');
  if (!supportedCurrencies.has(currency)) throw new Error('Unsupported withdrawal currency.');
  if (!network || network.length > 40 || !destination || destination.length > 300)
    throw new Error('Network and destination are required.');

  const session = await mongoose.startSession();
  let withdrawal;
  try {
    await session.withTransaction(async () => {
      const account = await FundsAccount.findOne({ user: user._id, currency }).session(session);
      if (!account || account.status !== 'active' || account.availableBalance < amount) {
        const error = new Error(`Insufficient available ${currency} balance.`);
        error.status = 409;
        throw error;
      }
      account.availableBalance -= amount;
      account.reservedBalance += amount;
      await account.save({ session });
      const [created] = await Withdrawal.create(
        [
          {
            user: user._id,
            fundsAccount: account._id,
            amount,
            currency,
            network,
            destination,
            status: 'pending',
            authorizationRequired: false,
            authorizationStatus: 'none',
          },
        ],
        { session }
      );
      await writeLedger(session, {
        user: user._id,
        fundsAccount: account._id,
        balanceType: 'available',
        type: 'withdrawal_reserved',
        amount: -amount,
        currency,
        previousBalance: account.availableBalance + amount,
        resultingBalance: account.availableBalance,
        referenceType: 'withdrawal',
        referenceId: String(created._id),
        idempotencyKey: `withdrawal:${created._id}:available-reserve`,
        description: 'Funds reserved for withdrawal review.',
        performedBy: user._id,
      });
      await writeLedger(session, {
        user: user._id,
        fundsAccount: account._id,
        balanceType: 'reserved',
        type: 'withdrawal_reserved',
        amount,
        currency,
        previousBalance: account.reservedBalance - amount,
        resultingBalance: account.reservedBalance,
        referenceType: 'withdrawal',
        referenceId: String(created._id),
        idempotencyKey: `withdrawal:${created._id}:reserved`,
        description: 'Funds held pending withdrawal review.',
        performedBy: user._id,
      });
      await writeNotification(session, {
        user: user._id,
        type: 'withdrawal',
        title: 'Withdrawal requested',
        message: `Your ${amount} ${currency} withdrawal request is pending review.`,
        metadata: { withdrawalId: String(created._id), status: created.status },
      });
      withdrawal = created;
    });
    return withdrawal;
  } finally {
    await session.endSession();
  }
};

export const updateWithdrawalStatus = async (
  withdrawalId,
  req,
  status,
  reviewNote = '',
  externalTransactionReference = ''
) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findById(withdrawalId).session(session);
      if (!withdrawal) {
        const error = new Error('Withdrawal not found.');
        error.status = 404;
        throw error;
      }
      if (!['approved', 'declined', 'cancelled'].includes(status))
        throw new Error('Unsupported withdrawal transition.');
      if (!['pending', 'authorization_required', 'processing'].includes(withdrawal.status)) {
        const error = new Error('Withdrawal is no longer actionable.');
        error.status = 409;
        throw error;
      }
      if (
        status === 'approved' &&
        withdrawal.authorizationRequired &&
        withdrawal.authorizationStatus !== 'verified'
      ) {
        const error = new Error('Withdrawal authorization has not been verified.');
        error.status = 409;
        throw error;
      }
      if (status === 'approved' && !String(externalTransactionReference || '').trim()) {
        const error = new Error('An external payout reference is required for approval.');
        error.status = 400;
        throw error;
      }

      const account = await FundsAccount.findById(withdrawal.fundsAccount).session(session);
      if (!account) throw new Error('Funds account not found.');
      const previousState = {
        status: withdrawal.status,
        authorizationStatus: withdrawal.authorizationStatus,
      };
      const previousReserved = account.reservedBalance;
      account.reservedBalance = Math.max(0, account.reservedBalance - withdrawal.amount);
      if (status !== 'approved') account.availableBalance += withdrawal.amount;
      await account.save({ session });

      if (status === 'approved') {
        await writeLedger(session, {
          user: withdrawal.user,
          fundsAccount: account._id,
          balanceType: 'reserved',
          type: 'withdrawal',
          amount: -withdrawal.amount,
          currency: withdrawal.currency,
          previousBalance: previousReserved,
          resultingBalance: account.reservedBalance,
          referenceType: 'withdrawal',
          referenceId: String(withdrawal._id),
          idempotencyKey: `withdrawal:${withdrawal._id}:payout`,
          description: 'Reserved funds paid out by administrator.',
          performedBy: req.user._id,
        });
      } else {
        const previousAvailable = account.availableBalance - withdrawal.amount;
        await writeLedger(session, {
          user: withdrawal.user,
          fundsAccount: account._id,
          balanceType: 'available',
          type: 'refund',
          amount: withdrawal.amount,
          currency: withdrawal.currency,
          previousBalance: previousAvailable,
          resultingBalance: account.availableBalance,
          referenceType: 'withdrawal',
          referenceId: String(withdrawal._id),
          idempotencyKey: `withdrawal:${withdrawal._id}:refund`,
          description: 'Withdrawal reservation refunded.',
          performedBy: req.user._id,
        });
        await writeLedger(session, {
          user: withdrawal.user,
          fundsAccount: account._id,
          balanceType: 'reserved',
          type: 'refund',
          amount: -withdrawal.amount,
          currency: withdrawal.currency,
          previousBalance: previousReserved,
          resultingBalance: account.reservedBalance,
          referenceType: 'withdrawal',
          referenceId: String(withdrawal._id),
          idempotencyKey: `withdrawal:${withdrawal._id}:release`,
          description: 'Withdrawal reservation released.',
          performedBy: req.user._id,
        });
      }

      withdrawal.status = status;
      withdrawal.reviewedBy = req.user._id;
      withdrawal.reviewedAt = new Date();
      withdrawal.reviewNote = String(reviewNote || '').slice(0, 500);
      withdrawal.externalTransactionReference = String(externalTransactionReference || '').slice(
        0,
        200
      );
      if (status !== 'approved') withdrawal.authorizationStatus = 'cancelled';
      await withdrawal.save({ session });
      await WithdrawalAuthorization.updateOne(
        { withdrawal: withdrawal._id, status: 'pending' },
        { $set: { status: 'cancelled', codeHash: '' } },
        { session }
      );
      await writeAudit(session, req, {
        action: `withdrawal.${status}`,
        resourceType: 'withdrawal',
        resourceId: withdrawal._id,
        previousState,
        newState: {
          status,
          reviewNote: withdrawal.reviewNote,
          externalTransactionReference: withdrawal.externalTransactionReference,
        },
      });
      await writeNotification(session, {
        user: withdrawal.user,
        type: 'withdrawal',
        title: `Withdrawal ${status}`,
        message:
          status === 'approved'
            ? `Your ${withdrawal.amount} ${withdrawal.currency} withdrawal was approved.`
            : `Your ${withdrawal.amount} ${withdrawal.currency} withdrawal was ${status}.`,
        metadata: { withdrawalId: String(withdrawal._id), status },
      });
      result = withdrawal;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const requireWithdrawalAuthorization = async (withdrawalId, req) => {
  const { pepper, expiryMinutes } = getCodeSettings();
  const transporter = createMailTransport();
  const code = String(crypto.randomInt(0, 10 ** codeLength)).padStart(codeLength, '0');
  const codeHash = hashAuthorizationCode(code, pepper);
  const session = await mongoose.startSession();
  let delivery;
  try {
    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findById(withdrawalId).session(session);
      if (!withdrawal) {
        const error = new Error('Withdrawal not found.');
        error.status = 404;
        throw error;
      }
      if (withdrawal.status !== 'pending') {
        const error = new Error('Only pending withdrawals can require authorization.');
        error.status = 409;
        throw error;
      }
      const user = await User.findById(withdrawal.user).select('email name').session(session);
      if (!user) throw new Error('Withdrawal owner not found.');
      const now = new Date();
      await WithdrawalAuthorization.findOneAndUpdate(
        { withdrawal: withdrawal._id },
        {
          $set: {
            user: withdrawal.user,
            codeHash,
            status: 'pending',
            createdAt: now,
            expiresAt: new Date(now.getTime() + expiryMinutes * 60000),
            attempts: 0,
            createdBy: req.user._id,
            verifiedAt: null,
          },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, session }
      );
      const previousState = {
        status: withdrawal.status,
        authorizationRequired: withdrawal.authorizationRequired,
      };
      withdrawal.status = 'authorization_required';
      withdrawal.authorizationRequired = true;
      withdrawal.authorizationStatus = 'pending';
      await withdrawal.save({ session });
      await writeAudit(session, req, {
        action: 'withdrawal.authorization.required',
        resourceType: 'withdrawal',
        resourceId: withdrawal._id,
        previousState,
        newState: {
          status: withdrawal.status,
          authorizationStatus: withdrawal.authorizationStatus,
          expiresAt: new Date(now.getTime() + expiryMinutes * 60000),
        },
      });
      await writeNotification(session, {
        user: withdrawal.user,
        type: 'withdrawal',
        title: 'Authorization required',
        message:
          'Withdrawal authorization required. Contact Support for your 8-digit authorization code.',
        metadata: { withdrawalId: String(withdrawal._id), status: withdrawal.status },
      });
      delivery = {
        email: user.email,
        name: user.name,
        withdrawalId: String(withdrawal._id),
        amount: withdrawal.amount,
        currency: withdrawal.currency,
      };
    });
  } finally {
    await session.endSession();
  }

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: delivery.email,
      subject: 'Withdrawal authorization code',
      text: `Hello ${delivery.name || 'Crypto Assets Tradestop user'}, your ${delivery.amount} ${delivery.currency} withdrawal requires authorization. Your one-time 8-digit code is ${code}. It expires in ${expiryMinutes} minutes. Do not share this code.`,
    });
  } catch {
    const error = new Error(
      'Authorization is required, but secure email delivery failed. The administrator can issue a new code after fixing SMTP configuration.'
    );
    error.status = 502;
    throw error;
  }
  return {
    withdrawalId: delivery.withdrawalId,
    delivered: true,
    channel: 'email',
    expiresInMinutes: expiryMinutes,
  };
};

export const removeWithdrawalAuthorization = async (withdrawalId, req) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findById(withdrawalId).session(session);
      if (!withdrawal) {
        const error = new Error('Withdrawal not found.');
        error.status = 404;
        throw error;
      }
      if (
        withdrawal.status !== 'authorization_required' ||
        withdrawal.authorizationStatus !== 'pending'
      ) {
        const error = new Error('Only pending withdrawal authorization can be removed.');
        error.status = 409;
        throw error;
      }
      const previousState = {
        status: withdrawal.status,
        authorizationRequired: withdrawal.authorizationRequired,
        authorizationStatus: withdrawal.authorizationStatus,
      };
      await WithdrawalAuthorization.updateOne(
        { withdrawal: withdrawal._id, status: 'pending' },
        { $set: { status: 'cancelled', codeHash: '' } },
        { session }
      );
      withdrawal.status = 'pending';
      withdrawal.authorizationRequired = false;
      withdrawal.authorizationStatus = 'cancelled';
      await withdrawal.save({ session });
      await writeAudit(session, req, {
        action: 'withdrawal.authorization.removed',
        resourceType: 'withdrawal',
        resourceId: withdrawal._id,
        previousState,
        newState: {
          status: withdrawal.status,
          authorizationRequired: false,
          authorizationStatus: withdrawal.authorizationStatus,
        },
      });
      await writeNotification(session, {
        user: withdrawal.user,
        type: 'withdrawal',
        title: 'Authorization requirement removed',
        message:
          'The additional authorization requirement for your withdrawal was removed. Your request remains pending review.',
        metadata: { withdrawalId: String(withdrawal._id), status: withdrawal.status },
      });
      result = withdrawal;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const verifyWithdrawalAuthorization = async (withdrawalId, user, submittedCode, req) => {
  const { pepper, maxAttempts } = getCodeSettings();
  const code = String(submittedCode || '');
  if (!/^\d{8}$/.test(code)) throw new Error('Enter the 8-digit authorization code.');
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findOne({ _id: withdrawalId, user: user._id }).session(
        session
      );
      if (!withdrawal) {
        const error = new Error('Withdrawal not found.');
        error.status = 404;
        throw error;
      }
      if (withdrawal.status !== 'authorization_required') {
        const error = new Error('This withdrawal does not require authorization.');
        error.status = 409;
        throw error;
      }
      const challenge = await WithdrawalAuthorization.findOne({ withdrawal: withdrawal._id })
        .select('+codeHash')
        .session(session);
      if (!challenge || challenge.status !== 'pending') {
        const error = new Error('Authorization challenge is not active.');
        error.status = 409;
        throw error;
      }
      if (challenge.expiresAt <= new Date()) {
        challenge.status = 'expired';
        challenge.codeHash = '';
        await challenge.save({ session });
        withdrawal.authorizationStatus = 'expired';
        await withdrawal.save({ session });
        result = {
          status: 410,
          error: 'Authorization code expired. Contact Support for a new code.',
        };
        return;
      }
      if (challenge.attempts >= maxAttempts) {
        challenge.status = 'locked';
        challenge.codeHash = '';
        await challenge.save({ session });
        withdrawal.authorizationStatus = 'locked';
        await withdrawal.save({ session });
        result = { status: 423, error: 'Authorization attempts exceeded. Contact Support.' };
        return;
      }

      const expected = Buffer.from(challenge.codeHash, 'hex');
      const actual = Buffer.from(hashAuthorizationCode(code, pepper), 'hex');
      const valid = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
      if (!valid) {
        challenge.attempts += 1;
        if (challenge.attempts >= maxAttempts) {
          challenge.status = 'locked';
          challenge.codeHash = '';
          withdrawal.authorizationStatus = 'locked';
        }
        await challenge.save({ session });
        await withdrawal.save({ session });
        result = {
          status: challenge.status === 'locked' ? 423 : 401,
          error:
            challenge.status === 'locked'
              ? 'Authorization attempts exceeded. Contact Support.'
              : 'Authorization code is incorrect.',
        };
        return;
      }

      const previousState = {
        status: withdrawal.status,
        authorizationStatus: withdrawal.authorizationStatus,
      };
      challenge.status = 'verified';
      challenge.verifiedAt = new Date();
      challenge.codeHash = '';
      await challenge.save({ session });
      withdrawal.status = 'pending';
      withdrawal.authorizationStatus = 'verified';
      await withdrawal.save({ session });
      await writeAudit(session, req, {
        action: 'withdrawal.authorization.verified',
        resourceType: 'withdrawal',
        resourceId: withdrawal._id,
        previousState,
        newState: {
          status: withdrawal.status,
          authorizationStatus: withdrawal.authorizationStatus,
        },
      });
      await writeNotification(session, {
        user: user._id,
        type: 'withdrawal',
        title: 'Authorization verified',
        message: 'Your withdrawal authorization was verified and is awaiting administrator review.',
        metadata: { withdrawalId: String(withdrawal._id), status: withdrawal.status },
      });
      result = {
        status: 200,
        withdrawalId: String(withdrawal._id),
        authorizationStatus: withdrawal.authorizationStatus,
      };
    });
    return result;
  } finally {
    await session.endSession();
  }
};
