import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import SupportConversation from '../models/SupportConversation.js';
import { requireAuth } from '../db/middleware/auth.js';
import { createAdminAlert } from '../services/AdminAlertService.js';
import { getSupportBotReply } from '../../shared/supportBot.js';
import {
  isSupportedAttachmentMimeType,
  resolveUploadPath,
  uploadsRoot,
} from '../services/UploadStorage.js';

const router = express.Router();
router.use(requireAuth);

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
    if (!isSupportedAttachmentMimeType(file.mimetype)) {
      return cb(new Error('Attach a supported image, PDF, text, or Office document.'));
    }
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
  const mimetype = attachment.mimetype || 'application/octet-stream';
  const inline = mimetype.startsWith('image/') || mimetype === 'application/pdf' || mimetype.startsWith('text/');
  res.setHeader('Content-Type', mimetype);
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename=\"${safeName}\"; filename*=UTF-8''${encodedName}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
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
      conversation.messages.push({
        sender: req.user._id,
        senderRole: 'support',
        text: getSupportBotReply(text, displayName(req.user)),
        readByAdmin: true,
        readByUser: false,
      });
      conversation.lastMessageAt = new Date();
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
    const absolutePath = resolveUploadPath(message.attachment.storagePath);
    if (!absolutePath) return res.status(404).json({ error: 'Attachment not found.' });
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
