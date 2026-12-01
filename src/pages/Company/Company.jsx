import React from 'react';
import { Link } from 'react-router-dom';
import { FaBalanceScale, FaCompass, FaLock, FaUsers } from 'react-icons/fa';
import Navbar from '../../components/Navbar/Navbar';
import '../MarketingPages.css';
import './Company.css';

const Company = () => {
  return (
    <div>
      <Navbar />
      <main className="public-route-page">
        <div className="public-route-content">
          <section className="public-page-hero" aria-labelledby="company-title">
            <p className="public-page-eyebrow">About Crypto Assets Tradestop</p>
            <h1 className="public-page-title" id="company-title">
              A clearer place to explore <span>digital markets.</span>
            </h1>
            <p className="public-page-lead">
              We bring market information, trading workflows, and account tools together in a
              responsive experience. Our focus is on clear product information and user control—not
              promises about market outcomes.
            </p>
            <div className="public-page-actions">
              <Link to="/Features" className="public-action primary">Explore platform features</Link>
              <Link to="/Team" className="public-action secondary">Our approach</Link>
            </div>
          </section>

          <section className="public-section" aria-labelledby="company-values-title">
            <div className="public-section-heading">
              <p>Our principles</p>
              <h2 id="company-values-title">Designed around informed decisions</h2>
            </div>
            <div className="public-card-grid">
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaCompass /></span>
                <h3>Clarity</h3>
                <p>Present market and account information in a way that is easier to review.</p>
                <Link to="/Market" className="public-card-link">View markets <span aria-hidden="true">→</span></Link>
              </article>
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaLock /></span>
                <h3>User control</h3>
                <p>Keep important account settings and security guidance easy to find.</p>
                <Link to="/info/security-center" className="public-card-link">Security information <span aria-hidden="true">→</span></Link>
              </article>
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaBalanceScale /></span>
                <h3>Risk awareness</h3>
                <p>Trading carries risk. We encourage users to review terms and understand each action.</p>
                <Link to="/info/risk-disclosure" className="public-card-link">Read risk disclosure <span aria-hidden="true">→</span></Link>
              </article>
            </div>
          </section>

          <section className="public-section public-cta-panel">
            <div>
              <h2>Need help or want to learn more?</h2>
              <p>Find platform guidance or contact support using the existing help channels.</p>
            </div>
            <div className="public-page-actions">
              <Link to="/info/help-center" className="public-action secondary"><FaUsers aria-hidden="true" /> Help center</Link>
              <Link to="/info/contact" className="public-action primary">Contact support</Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Company;