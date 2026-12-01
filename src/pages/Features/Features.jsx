import React from 'react';
import { Link } from 'react-router-dom';
import { FaChartLine, FaExchangeAlt, FaHeadset, FaShieldAlt, FaSlidersH, FaUsers } from 'react-icons/fa';
import Navbar from '../../components/Navbar/Navbar';
import '../MarketingPages.css';
import './Features.css';

const features = [
  {
    icon: FaChartLine,
    title: 'Market discovery',
    description: 'Scan supported assets, compare price movement, and open a focused market view.',
    href: '/Market',
    action: 'Explore markets',
  },
  {
    icon: FaExchangeAlt,
    title: 'Trading workspace',
    description: 'Move from market research to account trading tools with a clear, connected workflow.',
    href: '/Trading',
    action: 'See trading tools',
  },
  {
    icon: FaSlidersH,
    title: 'Portfolio controls',
    description: 'Review balances and account activity from the dashboard after you sign in.',
    href: '/login',
    action: 'Open your account',
  },
  {
    icon: FaUsers,
    title: 'Copy trading',
    description: 'Browse the copy-trading workspace and review available trader profiles.',
    href: '/copy-trading',
    action: 'View copy trading',
  },
  {
    icon: FaShieldAlt,
    title: 'Account security',
    description: 'Find guidance on identity checks, sign-in protections, and account safeguards.',
    href: '/info/security-center',
    action: 'Visit security center',
  },
  {
    icon: FaHeadset,
    title: 'Support resources',
    description: 'Get help with onboarding, account access, funding, and platform workflows.',
    href: '/info/help-center',
    action: 'Open help center',
  },
];

const Features = () => {
  return (
    <div>
      <Navbar />
      <main className="public-route-page">
        <div className="public-route-content">
          <section className="public-page-hero" aria-labelledby="features-title">
            <p className="public-page-eyebrow">Platform features</p>
            <h1 className="public-page-title" id="features-title">
              Tools to read the market and manage your next move.
            </h1>
            <p className="public-page-lead">
              Explore market information, trading workflows, portfolio controls, and support in one
              connected experience. Use the tools that fit your own approach and risk tolerance.
            </p>
            <div className="public-page-actions">
              <Link to="/Market" className="public-action primary">Explore markets <span aria-hidden="true">↗</span></Link>
              <Link to="/Trading" className="public-action secondary">View trading workspace</Link>
            </div>
          </section>

          <section className="public-section" aria-labelledby="feature-grid-title">
            <div className="public-section-heading">
              <p>One connected platform</p>
              <h2 id="feature-grid-title">Built around clarity and control</h2>
              <span>Every action below leads to a working route or a relevant support page.</span>
            </div>
            <div className="public-card-grid">
              {features.map(({ icon: Icon, title, description, href, action }) => (
                <article className="public-card" key={title}>
                  <span className="public-card-icon" aria-hidden="true"><Icon /></span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <Link to={href} className="public-card-link">{action} <span aria-hidden="true">→</span></Link>
                </article>
              ))}
            </div>
          </section>

          <section className="public-section" aria-labelledby="workflow-title">
            <div className="public-section-heading">
              <p>A considered workflow</p>
              <h2 id="workflow-title">Research first. Decide with context.</h2>
            </div>
            <div className="public-step-grid">
              <article className="public-step">
                <h3>Explore</h3>
                <p>Review asset prices and market information before placing an order.</p>
              </article>
              <article className="public-step">
                <h3>Review</h3>
                <p>Check available balance, order details, and any displayed fees or account impact.</p>
              </article>
              <article className="public-step">
                <h3>Manage</h3>
                <p>Use your account dashboard to follow positions and review activity.</p>
              </article>
            </div>
            <p className="public-note">
              Digital asset and leveraged trading involve risk, including the possible loss of
              capital. Platform tools do not guarantee trading outcomes.
            </p>
          </section>

          <section className="public-section public-cta-panel">
            <div>
              <h2>Start with the markets that matter to you.</h2>
              <p>Browse current market information or create an account to access your dashboard.</p>
            </div>
            <div className="public-page-actions">
              <Link to="/Market" className="public-action secondary">Browse markets</Link>
              <Link to="/signup" className="public-action primary">Create account</Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Features;