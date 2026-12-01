import React from 'react';
import { Link } from 'react-router-dom';
import { footerSections } from '../../pages/Footer/footerContentLoader';
import './Footer.css';

const Footer = () => {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-shell">
        <section className="footer-top">
          <div className="footer-brand">
            <p className="footer-eyebrow">Crypto Assets Tradestop</p>
            <h2>Market insight, without the noise.</h2>
            <p>
              Explore digital asset markets, account tools, educational resources, and support from
              one connected workspace.
            </p>
            <div className="footer-stats">
              <article>
                <strong>Market data</strong>
                <span>Explore asset prices</span>
              </article>
              <article>
                <strong>Account tools</strong>
                <span>Manage your workspace</span>
              </article>
              <article>
                <strong>Learning</strong>
                <span>Build market knowledge</span>
              </article>
            </div>
            <div className="footer-cta-row">
              <Link to="/signup" className="footer-primary-link">Create account</Link>
              <Link to="/Market" className="footer-secondary-link">Explore markets</Link>
            </div>
          </div>

          <div className="footer-link-grid">
            {footerSections.map((section) => (
              <nav key={section.title} className="footer-column" aria-label={section.title}>
                <h3>{section.title}</h3>
                <ul>
                  {section.links.map((link) => (
                    <li key={link.slug}>
                      <Link to={`/info/${link.slug}`}>{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </section>

        <section className="footer-middle" aria-label="More platform links">
          <article>
            <h4>Explore</h4>
            <Link to="/Market">Markets</Link>
            <Link to="/Trading">Trading</Link>
          </article>
          <article>
            <h4>Platform</h4>
            <Link to="/Features">Features</Link>
            <Link to="/Pricing">Pricing &amp; fees</Link>
          </article>
          <article>
            <h4>Company</h4>
            <Link to="/Company">About the platform</Link>
            <Link to="/Team">Our approach</Link>
          </article>
          <article>
            <h4>Support</h4>
            <Link to="/info/help-center">Help center</Link>
            <Link to="/info/contact">Contact support</Link>
            <a href="mailto:support@cryptoassets.app">support@cryptoassets.app</a>
          </article>
        </section>

        <section className="footer-bottom-bar">
          <p>© {year} Crypto Assets Tradestop. All rights reserved.</p>
          <p>
            Digital asset trading involves risk. Review the{' '}
            <Link to="/info/risk-disclosure">risk disclosure</Link> before trading.
          </p>
        </section>
      </div>
    </footer>
  );
};

export default Footer;
