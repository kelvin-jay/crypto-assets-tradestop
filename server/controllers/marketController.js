const { getCurrentPrices } = require('../services/marketService');
const Competition = require('../models/Competition');
const TradingPlatformConfig = require('../models/TradingPlatformConfig');

const DEFAULT_PLATFORM_CONFIG = {
  marketSymbols: ['BTCUSD', 'ETHUSD', 'BNBUSD', 'SOLUSD', 'XRPUSD', 'USDTUSD'],
  cryptoWatchlist: ['BTCUSD', 'ETHUSD', 'BNBUSD', 'SOLUSD'],
  stockWatchlist: ['AAPL', 'MSFT', 'GOOG', 'AMZN'],
  spotlightCrypto: ['BTCUSD', 'ETHUSD', 'BNBUSD'],
  spotlightStocks: ['AAPL', 'MSFT', 'GOOG'],
};

const getPlatformConfig = async () => {
  const existing = await TradingPlatformConfig.findOne().sort({ createdAt: -1 });
  if (existing) {
    return {
      marketSymbols: existing.marketSymbols,
      cryptoWatchlist: existing.cryptoWatchlist,
      stockWatchlist: existing.stockWatchlist,
      spotlightCrypto: existing.spotlightCrypto,
      spotlightStocks: existing.spotlightStocks,
    };
  }

  const created = await TradingPlatformConfig.create(DEFAULT_PLATFORM_CONFIG);
  return {
    marketSymbols: created.marketSymbols,
    cryptoWatchlist: created.cryptoWatchlist,
    stockWatchlist: created.stockWatchlist,
    spotlightCrypto: created.spotlightCrypto,
    spotlightStocks: created.spotlightStocks,
  };
};

const getTicker = async (req, res) => {
  res.json({ timestamp: Date.now(), data: getCurrentPrices() });
};

const getTradingPlatformData = async (req, res) => {
  const prices = getCurrentPrices();
  const config = await getPlatformConfig();

  res.json({
    timestamp: Date.now(),
    ticker: prices,
    config,
  });
};

const getCompetitions = async (req, res) => {
  const competitions = await Competition.find().sort({ createdAt: -1 });
  res.json(competitions);
};

module.exports = { getTicker, getCompetitions, getTradingPlatformData };
