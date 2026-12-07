import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaArrowRight,
  FaBitcoin,
  FaChartLine,
  FaEthereum,
  FaExternalLinkAlt,
  FaShieldAlt,
  FaSyncAlt,
} from 'react-icons/fa';
import { SiTether } from 'react-icons/si';
import { API_BASE } from '../../lib/mongoCompat/shared';
import './PurchaseTrade.css';

const coins = [
  { symbol: 'BTC', name: 'Bitcoin', id: 'bitcoin', Icon: FaBitcoin, color: '#f7931a' },
  { symbol: 'ETH', name: 'Ethereum', id: 'ethereum', Icon: FaEthereum, color: '#627eea' },
  { symbol: 'USDT', name: 'Tether', id: 'tether', Icon: SiTether, color: '#26a17b' },
];

const quickAmounts = [50, 100, 250, 500];
const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

export default function PurchaseTrade() {
  const navigate = useNavigate();
  const [coin, setCoin] = useState('BTC');
  const [amount, setAmount] = useState('');
  const [quotes, setQuotes] = useState({});
  const [quotesLoading, setQuotesLoading] = useState(true);
  const [quotesError, setQuotesError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const quoteRequestStartedRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadQuotes = async () => {
      if (!quoteRequestStartedRef.current) setQuotesLoading(true);
      setQuotesError('');

      try {
        const response = await fetch(`${API_BASE}/api/markets`, { signal: controller.signal });
        const marketData = await response.json();
        if (!response.ok) {
          throw new Error(marketData.error || 'Live market quotes are unavailable.');
        }
        if (!Array.isArray(marketData)) {
          throw new Error('The market service returned an unexpected response.');
        }

        const nextQuotes = {};
        for (const asset of marketData) {
          const symbol = String(asset.symbol || '').toUpperCase();
          const currentPrice = Number(asset.current_price);
          if (coins.some((supportedCoin) => supportedCoin.symbol === symbol) && Number.isFinite(currentPrice) && currentPrice > 0) {
            nextQuotes[symbol] = {
              price: currentPrice,
              change: Number(asset.price_change_percentage_24h) || 0,
            };
          }
        }
        if (active) {
          setQuotes(nextQuotes);
          setLastUpdated(new Date());
          setQuotesError(Object.keys(nextQuotes).length ? '' : 'No supported market quotes were returned.');
        }
      } catch (error) {
        if (error.name !== 'AbortError' && active) {
          setQuotesError(error.message || 'Unable to refresh live market quotes.');
        }
      } finally {
        if (active) {
          quoteRequestStartedRef.current = true;
          setQuotesLoading(false);
        }
      }
    };

    loadQuotes();
    const intervalId = window.setInterval(loadQuotes, 60_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [refreshKey]);

  const refreshQuotes = () => {
    setQuotesLoading(true);
    setRefreshKey((key) => key + 1);
  };

  const selectedCoin = coins.find((asset) => asset.symbol === coin) || coins[0];
  const quote = quotes[coin];
  const numericAmount = Number(amount);
  const amountIsValid = Number.isFinite(numericAmount) && numericAmount > 0;
  const estimatedCrypto = quote && amountIsValid ? numericAmount / quote.price : 0;

  const estimatedCryptoLabel = useMemo(() => {
    if (!estimatedCrypto) return `— ${coin}`;
    return `${estimatedCrypto.toLocaleString('en-US', { maximumFractionDigits: 8 })} ${coin}`;
  }, [estimatedCrypto, coin]);

  const handleCheckout = async (event) => {
    event.preventDefault();
    setCheckoutError('');
    if (!amountIsValid || !quote) {
      setCheckoutError('Enter an amount and wait for a live market quote before continuing.');
      return;
    }

    setProcessing(true);
    try {
      const response = await fetch(`${API_BASE}/api/buy-crypto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coin, amount: numericAmount }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || 'Could not create a secure checkout invoice.');
      }
      if (!payload.invoice_url) {
        throw new Error('The payment provider did not return a checkout link. Please try again.');
      }

      window.location.assign(payload.invoice_url);
    } catch (error) {
      setCheckoutError(error.message || 'Unable to start checkout. Please try again.');
      setProcessing(false);
    }
  };

  return (
    <main className="purchase-page">
      <div className="purchase-shell">
        <button className="purchase-back-btn" type="button" onClick={() => navigate('/dashboard')}>
          <FaArrowLeft aria-hidden="true" /> Back to dashboard
        </button>

        <header className="purchase-heading">
          <div>
            <span className="purchase-eyebrow">MARKETPLACE</span>
            <h1>Buy crypto with clarity.</h1>
            <p>Review a live market estimate, then continue to secure checkout.</p>
          </div>
          <div className="purchase-market-status">
            <span className={`purchase-live-dot${quotesLoading ? ' is-loading' : ''}`} />
            {quotesLoading ? 'Updating markets' : 'Live market data'}
          </div>
        </header>

        <section className="purchase-market-strip" aria-label="Market quote">
          <div className="purchase-market-symbol">
            <span className="purchase-coin-mark" style={{ color: selectedCoin.color }}>
              <selectedCoin.Icon aria-hidden="true" />
            </span>
            <span><strong>{selectedCoin.name}</strong><small>{selectedCoin.symbol} / USD</small></span>
          </div>
          <div className="purchase-market-price">
            <small>Current market price</small>
            <strong>{quote ? money.format(quote.price) : quotesLoading ? 'Loading quote…' : 'Quote unavailable'}</strong>
          </div>
          <div className="purchase-market-change">
            <small>24h change</small>
            <strong className={quote?.change >= 0 ? 'is-positive' : 'is-negative'}>
              {quote ? `${quote.change >= 0 ? '+' : ''}${quote.change.toFixed(2)}%` : '—'}
            </strong>
          </div>
          <button
            className="purchase-refresh-btn"
            type="button"
            onClick={refreshQuotes}
            aria-label="Refresh market quote"
            title={lastUpdated ? `Last refreshed ${lastUpdated.toLocaleTimeString()}` : 'Refresh quote'}
          >
            <FaSyncAlt className={quotesLoading ? 'is-spinning' : ''} aria-hidden="true" />
          </button>
        </section>

        {quotesError && (
          <div className="purchase-market-alert" role="status">
            <span>{quotesError}{Object.keys(quotes).length ? ' Showing the last available quote.' : ''}</span>
            <button type="button" onClick={refreshQuotes}>Retry</button>
          </div>
        )}

        <div className="purchase-layout">
          <form className="purchase-panel purchase-form" onSubmit={handleCheckout}>
            <div className="purchase-panel-heading">
              <div><span className="purchase-eyebrow">SET UP YOUR ORDER</span><h2>Choose your asset</h2></div>
              <span className="purchase-step-badge">01</span>
            </div>

            <label className="purchase-field">
              <span>Crypto asset</span>
              <span className="purchase-select-wrap">
                <select value={coin} onChange={(event) => setCoin(event.target.value)}>
                  {coins.map((asset) => <option key={asset.symbol} value={asset.symbol}>{asset.name} ({asset.symbol})</option>)}
                </select>
                <selectedCoin.Icon className="purchase-select-icon" style={{ color: selectedCoin.color }} aria-hidden="true" />
              </span>
            </label>

            <label className="purchase-field">
              <span>Purchase amount <small>USD</small></span>
              <span className="purchase-amount-input">
                <span>$</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  value={amount}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    setCheckoutError('');
                  }}
                  placeholder="0.00"
                  aria-label="Purchase amount in US dollars"
                  required
                />
                <span className="purchase-amount-currency">USD</span>
              </span>
            </label>

            <div className="purchase-quick-amounts" aria-label="Quick amount selection">
              {quickAmounts.map((quickAmount) => (
                <button
                  type="button"
                  key={quickAmount}
                  className={Number(amount) === quickAmount ? 'selected' : ''}
                  onClick={() => {
                    setAmount(String(quickAmount));
                    setCheckoutError('');
                  }}
                >
                  ${quickAmount}
                </button>
              ))}
            </div>

            <div className="purchase-estimate">
              <div><span>Estimated crypto</span><strong>{estimatedCryptoLabel}</strong></div>
              <small>Indicative only. The final conversion rate and fees are confirmed by the payment provider.</small>
            </div>

            {checkoutError && <p className="purchase-error" role="alert">{checkoutError}</p>}

            <button className="purchase-checkout-btn" type="submit" disabled={!amountIsValid || !quote || processing}>
              {processing ? 'Preparing secure checkout…' : 'Continue to secure checkout'}
              {!processing && <FaArrowRight aria-hidden="true" />}
            </button>

            <p className="purchase-checkout-disclaimer">
              You’ll review the final payment details before confirming with the payment provider.
            </p>
          </form>

          <aside className="purchase-side-column">
            <section className="purchase-panel purchase-order-card">
              <div className="purchase-panel-heading">
                <div><span className="purchase-eyebrow">ORDER PREVIEW</span><h2>Review estimate</h2></div>
                <FaChartLine className="purchase-order-icon" aria-hidden="true" />
              </div>
              <div className="purchase-order-line"><span>You pay</span><strong>{amountIsValid ? money.format(numericAmount) : '—'}</strong></div>
              <div className="purchase-order-line"><span>Market price</span><strong>{quote ? money.format(quote.price) : '—'}</strong></div>
              <div className="purchase-order-line"><span>Estimated receive</span><strong>{estimatedCryptoLabel}</strong></div>
              <div className="purchase-order-total">
                <span>Payment method</span><strong>Secure crypto checkout</strong>
              </div>
              <p>Provider fees and network costs are displayed during checkout, before you approve payment.</p>
            </section>

            <section className="purchase-security-card">
              <div className="purchase-security-icon"><FaShieldAlt aria-hidden="true" /></div>
              <div>
                <strong>Protected checkout</strong>
                <p>Payment is handed off to the configured provider. Your purchase is not marked complete until payment is confirmed.</p>
                <button type="button" onClick={() => navigate('/trade-history')}>
                  View trading activity <FaExternalLinkAlt aria-hidden="true" />
                </button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
