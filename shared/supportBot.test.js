import assert from 'node:assert/strict';
import test from 'node:test';
import { getSupportBotReply } from './supportBot.js';

test('specific deposit and withdrawal problems take priority over generic help', () => {
  const missingDeposit = getSupportBotReply('My deposit is not showing');
  const rejectedWithdrawal = getSupportBotReply('Why was my withdrawal rejected?');

  assert.match(missingDeposit, /deposit status/i);
  assert.match(missingDeposit, /transaction reference/i);
  assert.match(rejectedWithdrawal, /declined request/i);
  assert.match(rejectedWithdrawal, /authorization code/i);
});

test('KYC rejection guidance includes the reviewer note and resubmission path', () => {
  const reply = getSupportBotReply('My KYC was rejected, how do I submit again?');

  assert.match(reply, /reviewer note/i);
  assert.match(reply, /submit the corrected documents again/i);
  assert.match(reply, /secure form/i);
});

test('broker product questions point to their real dashboard features', () => {
  assert.match(getSupportBotReply('How do I buy crypto?'), /Purchase Trade/i);
  assert.match(getSupportBotReply('How do I start copy trading?'), /Copy Trading/i);
  assert.match(getSupportBotReply('Where is my trade history?'), /Trade History/i);
  assert.match(getSupportBotReply('How do I upgrade my account?'), /Upgrade Account/i);
});

test('security, market, and trading-fee questions use focused guidance', () => {
  assert.match(getSupportBotReply('How do I keep my account safe?'), /unique password/i);
  assert.match(getSupportBotReply('Where can I see the latest crypto news?'), /Markets page/i);
  assert.match(getSupportBotReply('What is the exact trading fee?'), /can’t verify account-specific charges/i);
  assert.match(getSupportBotReply('Why did my cashout fail?'), /declined request/i);
});

test('bot avoids inventing account-specific results and unsupported product features', () => {
  assert.match(getSupportBotReply('What are my referral earnings?'), /can’t confirm that feature/i);
  assert.match(getSupportBotReply('What is my current balance?'), /dashboard shows your account equity/i);
  assert.match(getSupportBotReply('What is the exact trading fee?'), /can’t verify account-specific charges/i);
});

test('matching tolerates punctuation, capitalization, and missing names', () => {
  assert.match(getSupportBotReply('  HELLO!!!  '), /Hello there/i);
  assert.match(getSupportBotReply('I have a question about a deposit.'), /available payment methods/i);
  assert.match(getSupportBotReply(''), /share a little more detail/i);
});
