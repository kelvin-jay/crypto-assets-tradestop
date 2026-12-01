import mongoose from 'mongoose';

const MarketAssetSchema = new mongoose.Schema(
  {
    symbol: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    name: { type: String, required: true },
    assetClass: { type: String, enum: ['crypto', 'forex', 'stock', 'index', 'commodity'], default: 'crypto' },
    quoteCurrency: { type: String, default: 'USD', uppercase: true },
    enabled: { type: Boolean, default: true },
    price: { type: Number, required: true, min: 0 },
    bid: { type: Number, required: true, min: 0 },
    ask: { type: Number, required: true, min: 0 },
    spreadBps: { type: Number, default: 0, min: 0 },
    minQuantity: { type: Number, default: 0.000001, min: 0 },
    maxQuantity: { type: Number, default: 1000000, min: 0 },
    maxLeverage: { type: Number, default: 1, min: 1, max: 100 },
    priceUpdatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.models.MarketAsset || mongoose.model('MarketAsset', MarketAssetSchema);
