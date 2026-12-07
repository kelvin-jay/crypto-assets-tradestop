export const tradingAccountLabel = (accountType) => {
  switch (String(accountType || '').toLowerCase()) {
    case 'live':
      return 'Live';
    case 'demo':
    case 'paper':
      return 'Paper';
    default:
      return 'Trading';
  }
};
