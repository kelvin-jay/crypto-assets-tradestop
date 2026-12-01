const { v4: uuidv4 } = require('uuid');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { getIO } = require('../config/socket');

const assetRates = {
  USD: 1,
  EUR: 1.08,
  BTC: 67345.06,
  ETH: 2053.67,
  USDT: 1,
};

const requestDeposit = async (req, res) => {
  const { asset, amount, method } = req.body;
  const tx = await Transaction.create({
    user: req.user._id,
    type: 'deposit',
    asset,
    amount,
    reference: `DEP-${uuidv4().slice(0, 8)}`,
    notes: `Method: ${method || 'simulation'}`,
  });

  res.status(201).json(tx);
};

const requestWithdraw = async (req, res) => {
  const { asset, amount, walletAddress } = req.body;
  const user = await User.findById(req.user._id);

  if ((user.balances[asset] || 0) < amount) {
    return res.status(400).json({ message: `Insufficient ${asset} balance.` });
  }

  const tx = await Transaction.create({
    user: req.user._id,
    type: 'withdrawal',
    asset,
    amount,
    reference: `WDR-${uuidv4().slice(0, 8)}`,
    notes: `Wallet: ${walletAddress}`,
  });

  res.status(201).json(tx);
};

const requestTransfer = async (req, res) => {
  const { transferType, fromAsset, toAsset, amount, recipientClientId, recipientEmail, note } =
    req.body;

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ message: 'A valid transfer amount is required.' });
  }

  if (!fromAsset) {
    return res.status(400).json({ message: 'Source asset is required.' });
  }

  const sender = await User.findById(req.user._id);
  if ((sender.balances[fromAsset] || 0) < numericAmount) {
    return res.status(400).json({ message: `Insufficient ${fromAsset} balance.` });
  }

  const reference = `TRF-${uuidv4().slice(0, 8)}`;

  if (transferType === 'internal') {
    if (!toAsset) {
      return res.status(400).json({ message: 'Destination asset is required.' });
    }

    if (fromAsset === toAsset) {
      return res.status(400).json({ message: 'Choose a different destination asset.' });
    }

    const sourceRate = assetRates[fromAsset];
    const destinationRate = assetRates[toAsset];
    if (!sourceRate || !destinationRate) {
      return res.status(400).json({ message: 'Unsupported asset conversion.' });
    }

    const usdValue = numericAmount * sourceRate;
    const convertedAmount = Number((usdValue / destinationRate).toFixed(8));

    sender.balances[fromAsset] = Number(
      ((sender.balances[fromAsset] || 0) - numericAmount).toFixed(8)
    );
    sender.balances[toAsset] = Number(
      ((sender.balances[toAsset] || 0) + convertedAmount).toFixed(8)
    );
    await sender.save();

    const tx = await Transaction.create({
      user: sender._id,
      type: 'transfer',
      asset: fromAsset,
      amount: numericAmount,
      status: 'completed',
      reference,
      notes: `Transfer: Internal ${fromAsset} to ${toAsset}; received ${convertedAmount} ${toAsset}${
        note ? `; note: ${note}` : ''
      }`,
    });

    await Notification.create({
      user: sender._id,
      type: 'wallet',
      title: `Transfer ${reference} completed`,
      body: `${numericAmount} ${fromAsset} converted to ${convertedAmount} ${toAsset}.`,
    });

    const io = getIO();
    if (io) {
      io.to(`user:${sender._id}`).emit('wallet:transaction', tx);
      io.to(`user:${sender._id}`).emit('balance:update', sender.balances);
    }

    return res.status(201).json({
      transaction: tx,
      balances: sender.balances,
      convertedAmount,
      destinationAsset: toAsset,
    });
  }

  if (!recipientClientId && !recipientEmail) {
    return res.status(400).json({ message: 'Recipient Client ID or email is required.' });
  }

  const recipient = await User.findOne({
    $or: [
      ...(recipientClientId ? [{ clientId: recipientClientId.trim() }] : []),
      ...(recipientEmail ? [{ email: recipientEmail.trim().toLowerCase() }] : []),
    ],
  });

  if (!recipient) {
    return res.status(404).json({ message: 'Recipient account not found.' });
  }

  if (String(recipient._id) === String(sender._id)) {
    return res.status(400).json({ message: 'You cannot transfer funds to yourself.' });
  }

  sender.balances[fromAsset] = Number(
    ((sender.balances[fromAsset] || 0) - numericAmount).toFixed(8)
  );
  recipient.balances[fromAsset] = Number(
    ((recipient.balances[fromAsset] || 0) + numericAmount).toFixed(8)
  );

  await sender.save();
  await recipient.save();

  const senderTx = await Transaction.create({
    user: sender._id,
    type: 'transfer',
    asset: fromAsset,
    amount: numericAmount,
    status: 'completed',
    reference,
    notes: `Transfer: Sent to ${recipient.clientId || recipient.email}${note ? `; note: ${note}` : ''}`,
  });

  await Transaction.create({
    user: recipient._id,
    type: 'transfer',
    asset: fromAsset,
    amount: numericAmount,
    status: 'completed',
    reference,
    notes: `Transfer: Received from ${sender.clientId || sender.email}${note ? `; note: ${note}` : ''}`,
  });

  await Notification.insertMany([
    {
      user: sender._id,
      type: 'wallet',
      title: `Transfer ${reference} completed`,
      body: `${numericAmount} ${fromAsset} sent to ${recipient.fullName}.`,
    },
    {
      user: recipient._id,
      type: 'wallet',
      title: `Incoming transfer ${reference}`,
      body: `${numericAmount} ${fromAsset} received from ${sender.fullName}.`,
    },
  ]);

  const io = getIO();
  if (io) {
    io.to(`user:${sender._id}`).emit('wallet:transaction', senderTx);
    io.to(`user:${sender._id}`).emit('balance:update', sender.balances);
    io.to(`user:${recipient._id}`).emit('balance:update', recipient.balances);
  }

  return res.status(201).json({
    transaction: senderTx,
    balances: sender.balances,
    recipient: {
      fullName: recipient.fullName,
      clientId: recipient.clientId,
      email: recipient.email,
    },
  });
};

const myTransactions = async (req, res) => {
  const list = await Transaction.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(list);
};

const processTransaction = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const tx = await Transaction.findById(id);
  if (!tx) return res.status(404).json({ message: 'Transaction not found.' });

  tx.status = status;
  tx.processedBy = req.user._id;
  await tx.save();

  const target = await User.findById(tx.user);
  if (status === 'approved') {
    if (tx.type === 'deposit') {
      target.balances[tx.asset] = (target.balances[tx.asset] || 0) + tx.amount;
    }

    if (tx.type === 'withdrawal') {
      target.balances[tx.asset] = (target.balances[tx.asset] || 0) - tx.amount;
    }

    await target.save();
  }

  await Notification.create({
    user: target._id,
    type: 'wallet',
    title: `Transaction ${tx.reference} ${status}`,
    body: `${tx.type} of ${tx.amount} ${tx.asset} is ${status}`,
  });

  const io = getIO();
  if (io) {
    io.to(`user:${target._id}`).emit('wallet:transaction', tx);
    io.to(`user:${target._id}`).emit('balance:update', target.balances);
  }

  res.json(tx);
};

module.exports = {
  requestDeposit,
  requestWithdraw,
  requestTransfer,
  myTransactions,
  processTransaction,
};
