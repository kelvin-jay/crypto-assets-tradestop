import MarketAsset from '../models/MarketAsset.js';

const DEFAULT_MARKETS = [
  { symbol: 'BTCUSD', name: 'Bitcoin / US Dollar', assetClass: 'crypto', price: 60000, bid: 59970, ask: 60030, maxLeverage: 5 },
  { symbol: 'ETHUSD', name: 'Ethereum / US Dollar', assetClass: 'crypto', price: 2500, bid: 2498, ask: 2502, maxLeverage: 5 },
  { symbol: 'EURUSD', name: 'Euro / US Dollar', assetClass: 'forex', price: 1.08, bid: 1.0799, ask: 1.0801, maxLeverage: 10 },
  { symbol: 'XAUUSD', name: 'Gold / US Dollar', assetClass: 'commodity', price: 2700, bid: 2699.5, ask: 2700.5, maxLeverage: 5 },
  { symbol: 'SPX500', name: 'S&P 500 Index', assetClass: 'index', price: 5500, bid: 5499, ask: 5501, maxLeverage: 5 },
];

export const ensureDefaultMarkets = async () => {
  for (const market of DEFAULT_MARKETS) {
    await MarketAsset.findOneAndUpdate(
      { symbol: market.symbol },
      { $setOnInsert: market },
      { upsert: true, new: true }
    );
  }
};
