import React from 'react';
import { Link } from 'react-router-dom';
import { FaCreditCard, FaExchangeAlt, FaReceipt } from 'react-icons/fa';
import Navbar from '../../components/Navbar/Navbar';
import '../MarketingPages.css';
import './Pricing.css';

const Pricing = () => {
  return (
    <div>
      <Navbar />
      <main className="public-route-page">
        <div className="public-route-content">
          <section className="public-page-hero" aria-labelledby="pricing-title">
            <p className="public-page-eyebrow">Pricing and fees</p>
            <h1 className="public-page-title" id="pricing-title">
              Understand costs <span>before you confirm.</span>
            </h1>
            <p className="public-page-lead">
              Trading costs can differ by asset, market conditions, payment method, and account
              settings. Review the fee information shown in your order flow and account before
              proceeding.
            </p>
            <div className="public-page-actions">
              <Link to="/info/fees-limits" className="public-action primary">
                Review fees &amp; limits <span aria-hidden="true">↗</span>
              </Link>
              <Link to="/Market" className="public-action secondary">Explore markets</Link>
            </div>
          </section>

          <section className="public-section" aria-labelledby="pricing-details-title">
            <div className="public-section-heading">
              <p>Cost checklist</p>
              <h2 id="pricing-details-title">Three places to check before you trade</h2>
              <span>
                We do not advertise fixed return plans or guaranteed earnings. Verify the current
                terms and displayed costs for your own transaction.
              </span>
            </div>
            <div className="public-card-grid">
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaReceipt /></span>
                <h3>Order costs</h3>
                <p>Review any displayed spread, trading fee, and estimated order total before confirming.</p>
                <Link to="/Trading" className="public-card-link">Trading workflow <span aria-hidden="true">→</span></Link>
              </article>
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaCreditCard /></span>
                <h3>Funding methods</h3>
                <p>Payment providers, supported currencies, and processing costs may vary by method.</p>
                <Link to="/info/fees-limits" className="public-card-link">Fees &amp; limits details <span aria-hidden="true">→</span></Link>
              </article>
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaExchangeAlt /></span>
                <h3>Withdrawals</h3>
                <p>Check the destination, network, minimums, and final amount shown in your account.</p>
                <Link to="/info/help-center" className="public-card-link">Funding help <span aria-hidden="true">→</span></Link>
              </article>
            </div>
          </section>

          <section className="public-section" aria-labelledby="pricing-faq-title">
            <div className="public-section-heading">
              <p>Common questions</p>
              <h2 id="pricing-faq-title">Pricing, plainly explained</h2>
            </div>
            <div className="public-faq-list">
              <details className="pricing-faq">
                <summary>Where can I see the exact fee for an order?</summary>
                <p>Review the order preview and the current fees and limits information before submitting.</p>
              </details>
              <details className="pricing-faq">
                <summary>Are investment returns or profits guaranteed?</summary>
                <p>No. Market prices can move in either direction, and trading can result in losses.</p>
              </details>
              <details className="pricing-faq">
                <summary>Can funding or withdrawal costs change?</summary>
                <p>Costs and processing times can depend on the provider, asset, network, and transaction details displayed at the time.</p>
              </details>
            </div>
          </section>

          <section className="public-section public-cta-panel">
            <div>
              <h2>Check the details. Then decide.</h2>
              <p>Review current fee information or create an account to see available account tools.</p>
            </div>
            <div className="public-page-actions">
              <Link to="/info/fees-limits" className="public-action secondary">Fees &amp; limits</Link>
              <Link to="/signup" className="public-action primary">Create account</Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Pricing;