import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import test from 'node:test';
import Position from '../models/Position.js';
import TradeOrder from '../models/TradeOrder.js';
import TradingAccount from '../models/TradingAccount.js';
import TransactionLedger from '../models/TransactionLedger.js';
import { ensureTradingAccount } from './TradingService.js';

test('new trading accounts start as live with no seeded balance', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  let update;
  t.mock.method(TradingAccount, 'findOneAndUpdate', async (...args) => {
    update = args;
    return new TradingAccount({ user: userId, accountType: 'live', balance: 0 });
  });

  const account = await ensureTradingAccount(userId);

  assert.deepEqual(update[1].$setOnInsert, {
    user: userId,
    accountType: 'live',
    balance: 0,
  });
  assert.equal(account.accountType, 'live');
  assert.equal(account.balance, 0);
  await assert.doesNotReject(account.validate());
});

test('unused default accounts are converted without retaining seeded equity', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const account = new TradingAccount({ user: userId, accountType: 'demo', balance: 10000 });
  t.mock.method(TradingAccount, 'findOneAndUpdate', async () => account);
  t.mock.method(TradeOrder, 'exists', async () => null);
  t.mock.method(Position, 'exists', async () => null);
  t.mock.method(TransactionLedger, 'exists', async () => null);
  const save = t.mock.method(account, 'save', async () => account);

  const result = await ensureTradingAccount(userId);

  assert.equal(result.accountType, 'live');
  assert.equal(result.balance, 0);
  assert.equal(save.mock.callCount(), 1);
});

test('accounts with trading activity keep their existing balance and mode', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const account = new TradingAccount({ user: userId, accountType: 'demo', balance: 10000 });
  t.mock.method(TradingAccount, 'findOneAndUpdate', async () => account);
  t.mock.method(TradeOrder, 'exists', async () => ({ _id: new mongoose.Types.ObjectId() }));
  t.mock.method(Position, 'exists', async () => null);
  t.mock.method(TransactionLedger, 'exists', async () => null);
  const save = t.mock.method(account, 'save', async () => account);

  const result = await ensureTradingAccount(userId);

  assert.equal(result.accountType, 'demo');
  assert.equal(result.balance, 10000);
  assert.equal(save.mock.callCount(), 0);
});
