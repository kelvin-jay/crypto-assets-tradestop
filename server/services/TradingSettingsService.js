import SystemSetting from '../models/SystemSetting.js';

export const defaultTradingSettings = Object.freeze({
  tradingEnabled: true,
  newPositionsEnabled: true,
  positionClosingEnabled: true,
  maintenanceMode: false,
  defaultLeverage: 1,
  maxLeverage: 100,
  minimumOrderUsd: 1,
  maximumOrderUsd: 10000000,
  tradingFeeRate: 0.001,
});

export const getTradingSettings = async (session) => {
  const query = SystemSetting.findOne({ key: 'trading' });
  if (session) query.session(session);
  const document = await query.lean();
  return { ...defaultTradingSettings, ...(document?.value || {}) };
};
