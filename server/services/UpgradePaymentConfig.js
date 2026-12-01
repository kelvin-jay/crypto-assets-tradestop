export const defaultBitcoinWallet = '12Y6m4r1zFMe7rTqn1heLm7yJ9Wi1hqLEC';

export const upgradePlans = {
  core: { name: 'Core', amountUsd: 100, rank: 1 },
  active: { name: 'Active Trader', amountUsd: 250, rank: 2 },
  pro: { name: 'Pro', amountUsd: 500, rank: 3 },
  elite: { name: 'Elite', amountUsd: 1000, rank: 4 },
};

export const networksByCurrency = {
  BTC: ['Bitcoin'],
  ETH: ['Ethereum'],
  USDT: ['Ethereum', 'TRON', 'Polygon'],
  USDC: ['Ethereum', 'Solana'],
  SOL: ['Solana'],
};
