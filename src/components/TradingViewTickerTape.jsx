const marketLinks = {
  BTCUSD: 'https://www.tradingview.com/symbols/COINBASE-BTCUSD/',
  ETHUSD: 'https://www.tradingview.com/symbols/COINBASE-ETHUSD/',
  SPX500: 'https://www.tradingview.com/symbols/FOREXCOM-SPXUSD/',
  EURUSD: 'https://www.tradingview.com/symbols/FX-EURUSD/',
  XAUUSD: 'https://www.tradingview.com/symbols/OANDA-XAUUSD/',
};

const formatQuote = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: Number(value) < 1 ? 6 : 2,
  }).format(Number(value));

function TradingViewTickerTape({ assets = [], updatedAt }) {
  const quotes = assets
    .filter((asset) => Number.isFinite(Number(asset.price)) && Number(asset.price) > 0)
    .slice(0, 12);
  const tickerItems = quotes.length ? [...quotes, ...quotes] : [];

  return (
    <div
      role="region"
      aria-label="Platform market quotes"
      style={{
        width: '100%',
        height: 50,
        overflow: 'hidden',
        color: '#dce8f6',
        background: '#081421',
        borderBottom: '1px solid rgba(144, 170, 205, 0.16)',
      }}
    >
      <style>
        {`@keyframes ticker-slide { from { transform: translateX(0); } to { transform: translateX(-50%); } }
          .market-ticker-track { display:flex; width:max-content; min-width:200%; animation:ticker-slide 34s linear infinite; align-items:center; height:100%; gap:28px; padding:0 18px; }
          .market-ticker-track:hover { animation-play-state:paused; }
          @media (prefers-reduced-motion: reduce) { .market-ticker-track { animation:none; } }`}
      </style>
      {tickerItems.length ? (
        <div className="market-ticker-track" aria-live="off">
          {tickerItems.map((asset, index) => {
            const change = Number(asset.change24h ?? asset.changePercent24h);
            const changeColor = Number.isFinite(change)
              ? change >= 0
                ? '#48d6a0'
                : '#ff7887'
              : '#91a7c0';
            const content = (
              <>
                <strong style={{ color: '#e7f2fe' }}>{asset.symbol}</strong>
                <span style={{ color: '#b5c7da' }}>{formatQuote(asset.price)}</span>
                <span style={{ color: changeColor }}>
                  {Number.isFinite(change) ? `${change >= 0 ? '+' : ''}${change.toFixed(2)}%` : 'Change n/a'}
                </span>
              </>
            );
            const href = marketLinks[asset.symbol];

            return href ? (
              <a
                key={`${asset.symbol}-${index}`}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'inherit', textDecoration: 'none', whiteSpace: 'nowrap', fontSize: 12 }}
              >
                {content}
              </a>
            ) : (
              <span
                key={`${asset.symbol}-${index}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', fontSize: 12 }}
              >
                {content}
              </span>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '100%', padding: '0 18px', color: '#91a7c0', fontSize: 12 }}>
          <span>Platform market quotes unavailable</span>
          <span>Updated {updatedAt ? updatedAt.toLocaleTimeString() : '—'}</span>
        </div>
      )}
    </div>
  );
}

export default TradingViewTickerTape;
