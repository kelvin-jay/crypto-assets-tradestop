import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import SupportConversation from '../models/SupportConversation.js';
import { requireAuth } from '../db/middleware/auth.js';
import User from '../models/User.js';
import { createAdminAlert } from '../services/AdminAlertService.js';

const router = express.Router();
router.use(requireAuth);

const uploadsRoot = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsRoot, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsRoot),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10);
      cb(null, `support-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set([
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'application/pdf', 'text/plain',
    ]);
    if (!allowed.has(file.mimetype)) return cb(new Error('Only images, PDF files, and text files are allowed.'));
    cb(null, true);
  },
});

const handleAttachmentUpload = (req, res, next) => {
  upload.single('attachment')(req, res, (error) => {
    if (!error) return next();
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? 'Attachments must be 8 MB or smaller.' : (error.message || 'Unable to upload attachment.'),
    });
  });
};

const sendAttachment = (res, absolutePath, attachment) => {
  const originalName = String(attachment.originalName || attachment.filename || 'support-attachment');
  const safeName = originalName.replace(/[\r\n\"\\]/g, '_').replace(/[^\x20-\x7E]/g, '_');
  const encodedName = encodeURIComponent(originalName).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  res.setHeader('Content-Type', attachment.mimetype || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename=\"${safeName}\"; filename*=UTF-8''${encodedName}`);
  return res.sendFile(absolutePath);
};

const displayName = (user) => user?.name || user?.email?.split('@')[0] || 'there';

const classifyMessage = (message) => {
  const lower = String(message || '').toLowerCase().trim();
  const human = /(^|\b)(human|real person|live agent|support agent|agent|representative|someone from support|speak to support|contact support|escalate)(\b|$)/.test(lower);
  const urgentSecurity = /(hacked|hack(ed)?|unauthori[sz]ed|stolen|account takeover|someone accessed|fraud|scam|phish|phishing|compromised|security breach)/.test(lower);
  const dispute = /(wrong amount|incorrect amount|charged twice|duplicate charge|missing deposit|deposit missing|withdrawal missing|money missing|funds missing|transaction.*(wrong|missing|unauthori[sz]ed)|i did not make|not my transaction)/.test(lower);
  const sensitive = /(password|login|2fa|two factor|verification code|otp|authorization code|withdrawal code|wallet address|bank account|identity|kyc|personal information)/.test(lower);
  const angry = /(angry|furious|upset|frustrat|ridiculous|terrible|worst|scam|cheat|cheated|stolen|you people|unacceptable|complaint|complain)/.test(lower);
  if (human || urgentSecurity || dispute) return { mode: 'escalation', escalate: true };
  if (angry) return { mode: 'deescalation', escalate: false };
  if (sensitive) return { mode: 'normal', escalate: false };
  return { mode: 'normal', escalate: false };
};

const getBotReply = (message, userName = 'there') => {
  const lower = String(message || '').toLowerCase().trim();
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(lower)) return `Hello ${userName}! 👋 Welcome to Crypto Assets Tradestop support. What can I help you with today?`;
  if (/withdraw|cashout|payout/.test(lower)) return `I can help with withdrawal questions. Please check the Withdraw section for the current status and instructions. If your withdrawal is pending, declined, missing, or requires an authorization step, I can route the conversation to a support agent for account-specific assistance.`;
  if (/deposit|fund|add money|payment|funding/.test(lower)) return `For deposits, open the Deposit/Funds section and follow the available payment instructions. I can explain the general process, but an agent should review account-specific payment problems such as a missing or disputed deposit.`;
  if (/trade|trading|order|position|profit|loss|leverage|margin/.test(lower)) return `For trading questions, I can explain general order, position, margin, and trading-history information. I cannot see or invent your private account results, so account-specific trade issues should be reviewed by Support.`;
  if (/password|login|sign in|forgot.*password|reset.*password/.test(lower)) return `You can use the account password-reset flow to regain access. Never send your password, OTP, 2FA secret, or authorization code in chat. If you cannot sign in after resetting it, I can escalate the issue to Support.`;
  if (/2fa|two[- ]factor|otp|verification code/.test(lower)) return `For security, never share an OTP, 2FA secret, recovery code, or authorization code with anyone in chat. Use the verification flow provided by the platform. If a code is not arriving or your 2FA is locked, Support can review the account safely.`;
  if (/kyc|verify|verification|identity/.test(lower)) return `KYC questions can usually be handled from the verification section. Only upload documents through the platform's official secure form. Do not post identity documents or sensitive personal numbers directly in chat unless Support specifically requests a safe upload through the platform.`;
  if (/fee|fees|charge|commission|spread/.test(lower)) return `Fees and trading costs can depend on the transaction or account configuration. I can explain the general fee information shown by the platform, but I won't invent a charge or quote an account-specific amount without verified account data.`;
  if (/history|transactions|statement|activity/.test(lower)) return `Your account activity and trading history are available from the dashboard and Trade History areas. If a transaction is missing or looks incorrect, Support can investigate it with you.`;
  if (/bonus|reward|promo|promotion|plan|upgrade/.test(lower)) return `Available promotions, plans, and account benefits are shown by the platform. Eligibility can vary by account, so Support should confirm any account-specific offer before you rely on it.`;
  if (/safe|secure|security|protect|privacy/.test(lower)) return `Keep your password private, enable two-factor authentication where available, and never share OTPs, recovery codes, or authorization codes. If you believe the account is compromised, request Support immediately and avoid sending secrets in chat.`;
  if (/what can you do|help|how can you help/.test(lower)) return `I can help with deposits, withdrawals, trading, account access, KYC, security, fees, transaction history, and general platform questions. For account-specific disputes, suspicious activity, or anything requiring an internal review, I can escalate you to Support.`;
  if (lower.length < 5) return 'Could you please provide a little more detail so I can help you better?';
  return `Thanks for explaining that, ${userName}. I can help with platform, account, deposits, withdrawals, trading, security, and support questions. If this requires an account review or a human decision, I can escalate it to Support.`;
};

const cleanAttachment = (file) => file ? ({ filename: file.filename, originalName: file.originalname, mimetype: file.mimetype, size: file.size, storagePath: file.path }) : undefined;

router.get('/conversation', async (req, res) => {
  try {
    let conversation = await SupportConversation.findOne({ user: req.user._id });
    if (!conversation) conversation = await SupportConversation.create({ user: req.user._id });
    const unread = conversation.messages.some((message) => message.senderRole !== 'user' && !message.readByUser);
    if (unread) {
      conversation.messages.forEach((message) => { if (message.senderRole !== 'user') message.readByUser = true; });
      await conversation.save();
    }
    return res.json({ conversation });
  } catch {
    return res.status(500).json({ error: 'Unable to load support conversation.' });
  }
});

router.post('/conversation/messages', handleAttachmentUpload, async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text && !req.file) return res.status(400).json({ error: 'Enter a message or attach a file.' });
    if (text.length > 4000) return res.status(400).json({ error: 'Message must contain 1 to 4000 characters.' });

    let conversation = await SupportConversation.findOne({ user: req.user._id });
    if (!conversation) conversation = new SupportConversation({ user: req.user._id });
    if (conversation.status === 'resolved') conversation.status = 'open';

    const userMessage = conversation.messages.create({ sender: req.user._id, senderRole: 'user', text, attachment: cleanAttachment(req.file), readByAdmin: false });
    conversation.messages.push(userMessage);
    conversation.lastMessageAt = new Date();

    const classification = classifyMessage(text);
    if (classification.escalate) {
      conversation.escalated = true;
      conversation.mode = 'escalation';
      conversation.status = 'open';
    } else if (classification.mode === 'deescalation') {
      conversation.mode = 'deescalation';
    }

    if (!conversation.escalated && conversation.mode !== 'human') {
      const admin = await User.findOne({ role: 'admin', status: { $ne: 'locked' } }).select('_id').lean();
      if (admin) {
        conversation.messages.push({ sender: admin._id, senderRole: 'admin', text: getBotReply(text, displayName(req.user)), readByAdmin: true, readByUser: false });
        conversation.lastMessageAt = new Date();
      }
    }

    await conversation.save();
    void createAdminAlert({
      type: 'support',
      title: classification.escalate ? 'Support request needs attention' : 'New support message',
      message: classification.escalate
        ? 'A user sent a message that was escalated to the support team.'
        : 'A user sent a new message in Support.',
      metadata: {
        conversationId: String(conversation._id),
        messageId: String(userMessage._id),
        escalated: Boolean(classification.escalate),
        hasAttachment: Boolean(req.file),
      },
    }).catch((error) => console.error('Unable to create support alert:', error.message));
    return res.status(201).json({ conversation, message: conversation.messages.at(-2) || conversation.messages.at(-1), status: conversation.status, escalated: conversation.escalated, mode: conversation.mode });
  } catch (error) {
    if (req.file?.path) fs.rm(req.file.path, { force: true }, () => {});
    return res.status(500).json({ error: error.message || 'Unable to send support message.' });
  }
});

router.get('/attachments/:conversationId/:messageId', async (req, res) => {
  try {
    const conversation = await SupportConversation.findOne({ _id: req.params.conversationId, user: req.user._id }).lean();
    if (!conversation) return res.status(404).json({ error: 'Support conversation not found.' });
    const message = conversation.messages.find((item) => String(item._id) === String(req.params.messageId));
    if (!message?.attachment?.storagePath) return res.status(404).json({ error: 'Attachment not found.' });
    const absolutePath = path.resolve(message.attachment.storagePath);
    const relative = path.relative(uploadsRoot, absolutePath);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !fs.existsSync(absolutePath)) return res.status(404).json({ error: 'Attachment not found.' });
    return sendAttachment(res, absolutePath, message.attachment);
  } catch {
    return res.status(400).json({ error: 'Unable to open attachment.' });
  }
});

router.post('/conversation/escalate', async (req, res) => {
  try {
    const conversation = await SupportConversation.findOneAndUpdate({ user: req.user._id }, { $set: { escalated: true, mode: 'escalation', status: 'open' }, $setOnInsert: { user: req.user._id } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
    return res.json({ escalated: conversation.escalated, mode: conversation.mode });
  } catch {
    return res.status(500).json({ error: 'Unable to contact support.' });
  }
});

export default router;
