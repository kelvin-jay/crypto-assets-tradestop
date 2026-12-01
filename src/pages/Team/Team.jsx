import React from 'react';
import { Link } from 'react-router-dom';
import { FaBookOpen, FaChartLine, FaShieldAlt } from 'react-icons/fa';
import Navbar from '../../components/Navbar/Navbar';
import '../MarketingPages.css';


const Team = () => {
  return (
    <div>
      <Navbar />
      <main className="public-route-page">
        <div className="public-route-content">
          <section className="public-page-hero" aria-labelledby="team-title">
            <p className="public-page-eyebrow">Our approach</p>
            <h1 className="public-page-title" id="team-title">
              Product decisions should put <span>users in control.</span>
            </h1>
            <p className="public-page-lead">
              Rather than publish unverified biographies or performance claims, this page explains
              the principles that shape the platform: useful market context, understandable account
              workflows, and clear risk information.
            </p>
            <div className="public-page-actions">
              <Link to="/Company" className="public-action secondary">About the platform</Link>
              <Link to="/info/contact" className="public-action primary">Contact support</Link>
            </div>
          </section>

          <section className="public-section" aria-labelledby="team-principles-title">
            <div className="public-section-heading">
              <p>How we work</p>
              <h2 id="team-principles-title">Three principles behind the experience</h2>
            </div>
            <div className="public-card-grid">
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaChartLine /></span>
                <h3>Useful context</h3>
                <p>Make it easier to find market information before taking action.</p>
                <Link to="/Market" className="public-card-link">Explore markets <span aria-hidden="true">→</span></Link>
              </article>
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaShieldAlt /></span>
                <h3>Account control</h3>
                <p>Keep account settings, verification steps, and security guidance discoverable.</p>
                <Link to="/info/security-center" className="public-card-link">Security center <span aria-hidden="true">→</span></Link>
              </article>
              <article className="public-card">
                <span className="public-card-icon" aria-hidden="true"><FaBookOpen /></span>
                <h3>Clear learning</h3>
                <p>Encourage users to understand products and risks in their own time.</p>
                <Link to="/info/academy" className="public-card-link">Visit the academy <span aria-hidden="true">→</span></Link>
              </article>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Team