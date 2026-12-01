import logoMark from '../assets/logo-mark.svg';
import './Loader.css';

const Loader = () => (
  <main className="broker-loader" role="status" aria-live="polite" aria-label="Preparing your trading workspace">
    <div className="broker-loader-glow broker-loader-glow-one" aria-hidden="true" />
    <div className="broker-loader-glow broker-loader-glow-two" aria-hidden="true" />

    <section className="broker-loader-content">
      <div className="broker-loader-brand">
        <div className="broker-loader-emblem">
          <span className="broker-loader-orbit broker-loader-orbit-one" />
          <span className="broker-loader-orbit broker-loader-orbit-two" />
          <img src={logoMark} alt="" />
        </div>
        <div className="broker-loader-wordmark">
          <span>CRYPTO ASSET</span>
          <strong>TRADESTOP</strong>
        </div>
      </div>

      <div className="broker-loader-copy">
        <p className="broker-loader-eyebrow">
          <span className="broker-loader-live-dot" />
          YOUR MARKET WORKSPACE
        </p>
        <h1>Make your next move <span>with clarity.</span></h1>
        <p className="broker-loader-subtitle">
          Preparing your trading workspace
          <span className="broker-loader-ellipsis" aria-hidden="true">...</span>
        </p>
      </div>

      <div className="broker-loader-progress" aria-hidden="true">
        <span />
      </div>
      <p className="broker-loader-footnote">A sharper view of every opportunity.</p>
    </section>

    <div className="broker-loader-marketline" aria-hidden="true">
      <span>BTC</span><i /><span>ETH</span><i /><span>FX</span><i /><span>MARKETS</span>
    </div>
  </main>
);

export default Loader;
