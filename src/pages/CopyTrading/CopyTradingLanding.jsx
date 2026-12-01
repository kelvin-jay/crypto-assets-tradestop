import { Link } from "react-router-dom";
import { FiArrowUpRight, FiBarChart2, FiShield, FiUsers } from "react-icons/fi";
import Navbar from "../../components/Navbar/Navbar";
import "./CopyTradingLanding.css";
import "../MarketingPages.css";

const CopyTradingLanding = () => (
  <div className="copy-trading-public">
    <Navbar />
    <main className="public-route-page">
      <div className="public-route-content">
        <section className="public-page-hero copy-trading-hero" aria-labelledby="copy-trading-title">
          <div className="copy-trading-hero-copy">
            <p className="public-page-eyebrow">Copy trading</p>
            <h1 className="public-page-title" id="copy-trading-title">
              Follow strategies with <span>more context.</span>
            </h1>
            <p className="public-page-lead">
              Review trader profiles, available performance history, and risk information before
              deciding whether copy trading is right for you.
            </p>
            <div className="public-page-actions">
              <Link to="/login" className="public-action primary">
                Sign in to explore traders <FiArrowUpRight aria-hidden="true" />
              </Link>
              <Link to="/signup" className="public-action secondary">Create an account</Link>
            </div>
          </div>
          <div className="copy-trading-hero-mark" aria-hidden="true">
            <span className="copy-trading-orbit copy-trading-orbit-one" />
            <span className="copy-trading-orbit copy-trading-orbit-two" />
            <div className="copy-trading-mark-core">
              <FiUsers />
            </div>
            <span className="copy-trading-mark-tag">Trader insights</span>
          </div>
        </section>

        <section className="public-section" aria-labelledby="copy-trading-process-title">
          <div className="public-section-heading">
            <p>Take a considered approach</p>
            <h2 id="copy-trading-process-title">Understand the strategy before you follow</h2>
            <span>Explore the available profile information and account controls at your own pace.</span>
          </div>
          <div className="public-card-grid copy-trading-benefits">
            <article className="public-card">
              <span className="public-card-icon"><FiUsers aria-hidden="true" /></span>
              <h3>Review trader profiles</h3>
              <p>Compare the details and history available for each trader before making a choice.</p>
            </article>
            <article className="public-card">
              <span className="public-card-icon"><FiBarChart2 aria-hidden="true" /></span>
              <h3>Check performance context</h3>
              <p>Look at recorded activity and its timeframe; past results do not predict future returns.</p>
            </article>
            <article className="public-card">
              <span className="public-card-icon"><FiShield aria-hidden="true" /></span>
              <h3>Stay in control</h3>
              <p>Review your allocation and connection settings, and only commit funds you can afford to risk.</p>
            </article>
          </div>
        </section>

        <section className="copy-trading-risk-note" aria-label="Copy trading risk information">
          <FiShield aria-hidden="true" />
          <p>
            Copy trading involves risk. Results vary with market conditions, and copied trades can
            lose value. Review the{' '}
            <Link to="/info/risk-disclosure">risk disclosure</Link> before participating.
          </p>
        </section>
      </div>
    </main>
  </div>
);

export default CopyTradingLanding;
