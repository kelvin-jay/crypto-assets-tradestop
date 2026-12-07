import assert from 'node:assert/strict';
import test from 'node:test';
import { tradingAccountLabel } from './tradingLabels.js';

test('trading account labels use customer-facing names', () => {
  assert.equal(tradingAccountLabel('live'), 'Live');
  assert.equal(tradingAccountLabel('paper'), 'Paper');
  assert.equal(tradingAccountLabel('demo'), 'Paper');
  assert.equal(tradingAccountLabel(undefined), 'Trading');
});
