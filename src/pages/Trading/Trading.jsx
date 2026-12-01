import React, { useContext } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowUpRight } from 'react-icons/fi';
import Navbar from '../../components/Navbar/Navbar';
import { CoinContext } from '../../context/CoinContext';
import '../MarketingPages.css';
import './Trading.css';

const Trading = () => {
  const { allCoin, currency } = useContext(CoinContext);

  return (
    <div className="trading-page">
      <Navbar />
      <main className="public-route-page">
        <div className="public-route-content">
          <section className="public-page-hero trading-hero" aria-labelledby="trading-title">
            <div className="trading-hero-copy">
              <p className="public-page-eyebrow">Trading workspace</p>
              <h1 className="public-page-title" id="trading-title">
                Make informed decisions with a <span>clearer market view.</span>
              </h1>
              <p className="public-page-lead">
                Research supported assets, review account context, and access trading tools from a
                single workflow. Market conditions change quickly; no strategy or outcome is
                guaranteed.
              </p>
              <div className="public-page-actions">
                <Link to="/Market" className="public-action primary">
                  Explore markets <FiArrowUpRight aria-hidden="true" />
                </Link>
                <Link to="/login" className="public-action secondary">Sign in to your account</Link>
              </div>
            </div>

            <aside className="trading-market-card" aria-label="Market price snapshot">
              <div className="trading-market-heading">
                <div>
                  <p>Market snapshot</p>
                  <h2>Popular assets</h2>
                </div>
                <span>{currency.name.toUpperCase()} market feed</span>
              </div>
              <div className="trading-market-list">
                {allCoin.slice(0, 4).map((coin) => {
                  const price = Number(coin.current_price);
                  const change = Number(coin.price_change_percentage_24h);

                  return (
                    <Link className="trading-market-row" to={`/coin/${coin.id}`} key={coin.id}>
                      <span className="trading-market-asset">
                        <img src={coin.image} alt="" />
                        <span><strong>{coin.name}</strong><small>{coin.symbol.toUpperCase()}</small></span>
                      </span>
                      <span className="trading-market-price">
                        <strong>
                          {Number.isFinite(price)
                            ? `${currency.symbol}${price.toLocaleString(undefined, { maximumSignificantDigits: 8 })}`
                            : 'Updating'}
                        </strong>
                        <small className={Number.isFinite(change) && change >= 0 ? 'positive' : 'negative'}>
                          {Number.isFinite(change) ? `${change > 0 ? '+' : ''}${change.toFixed(2)}%` : 'Updating'}
                        </small>
                      </span>
                    </Link>
                  );
                })}
                {allCoin.length === 0 && (
                  <p className="trading-market-empty">Market prices are currently unavailable.</p>
                )}
              </div>
              <Link to="/Market" className="trading-market-link">Open market overview <span aria-hidden="true">→</span></Link>
            </aside>
          </section>

          <section className="public-section" id="trading-flow" aria-labelledby="trading-flow-title">
            <div className="public-section-heading">
              <p>A deliberate workflow</p>
              <h2 id="trading-flow-title">Research, review, then act</h2>
              <span>Use the platform to organize your process—not to predict or promise results.</span>
            </div>
            <div className="public-step-grid">
              <article className="public-step">
                <h3>Research the market</h3>
                <p>Compare supported assets and review recent market movement.</p>
              </article>
              <article className="public-step">
                <h3>Review the order</h3>
                <p>Check size, fees, and account impact before submitting an order.</p>
              </article>
              <article className="public-step">
                <h3>Monitor your account</h3>
                <p>Follow open positions and review trade history from your account workspace.</p>
              </article>
            </div>
          </section>

          <section className="public-section" aria-labelledby="trading-tools-title">
            <div className="public-section-heading">
              <p>Connected tools</p>
              <h2 id="trading-tools-title">Move between research and account tools</h2>
            </div>
            <div className="trading-tool-links">
              <Link to="/Market"><strong>Market overview</strong><span>Search assets and compare price movement.</span><b>Explore markets →</b></Link>
              <Link to="/Features"><strong>Platform features</strong><span>Review trading, portfolio, and account tools.</span><b>See features →</b></Link>
              <Link to="/copy-trading"><strong>Copy trading</strong><span>Open the trader discovery workspace.</span><b>View traders →</b></Link>
            </div>
            <p className="public-note">
              Trading digital assets and leveraged products involves risk and may not be suitable
              for every investor. You can lose some or all of your invested capital. Review the{' '}
              <Link to="/info/risk-disclosure">risk disclosure</Link> before trading.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Trading;
