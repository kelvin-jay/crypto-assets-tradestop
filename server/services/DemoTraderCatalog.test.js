import assert from 'node:assert/strict';
import test from 'node:test';
import process from 'node:process';
import {
  getDemoTraderById,
  getDemoTraders,
  isDemoTraderCatalogEnabled,
} from './DemoTraderCatalog.js';

test('demo catalog contains preview-only profiles without verified claims or reviews', () => {
  const traders = getDemoTraders();

  assert.equal(traders.length, 12);
  assert.equal(new Set(traders.map((trader) => String(trader._id))).size, traders.length);
  for (const trader of traders) {
    assert.equal(trader.isDemo, true);
    assert.equal(trader.verified, false);
    assert.equal(trader.rating, 0);
    assert.equal(trader.reviewCount, 0);
    assert.match(trader.avatarUrl, /^https:\/\/images\.unsplash\.com\/photo-/);
    assert.equal('reviews' in trader, false);
    assert.equal(trader.performance.length, 6);
  }
});

test('demo profile lookup only returns catalog entries', () => {
  const [firstTrader] = getDemoTraders();

  assert.equal(getDemoTraderById(firstTrader._id), firstTrader);
  assert.equal(getDemoTraderById('not-a-demo-trader'), undefined);
});

test('demo catalog is disabled in production', () => {
  const originalEnvironment = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'test';
    assert.equal(isDemoTraderCatalogEnabled(), true);
    process.env.NODE_ENV = 'production';
    assert.equal(isDemoTraderCatalogEnabled(), false);
  } finally {
    if (originalEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnvironment;
  }
});
