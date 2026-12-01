import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  FaBook,
  FaBalanceScale,
  FaBriefcase,
  FaBullseye,
  FaChartLine,
  FaCode,
  FaCookieBite,
  FaFileAlt,
  FaFileContract,
  FaGlobe,
  FaHandshake,
  FaHeadset,
  FaInfoCircle,
  FaNewspaper,
  FaSearch,
  FaShieldAlt,
  FaSignal,
  FaTag,
  FaUniversity,
  FaUserShield,
} from 'react-icons/fa';
import Navbar from '../../components/Navbar/Navbar';
import {
  footerLinks,
  footerSections,
  getFooterLinkBySlug,
  getFooterPageBySlug,
  searchFooterContent,
} from './footerContentLoader';
import './FooterPage.css';

const iconBySlug = {
  'platform-overview': FaGlobe,
  'advanced-trading': FaChartLine,
  'staking-rewards': FaBullseye,
  'api-integrations': FaCode,
  'security-center': FaShieldAlt,
  markets: FaSignal,
  academy: FaBook,
  'fees-limits': FaTag,
  'system-status': FaInfoCircle,
  'help-center': FaHeadset,
  'about-us': FaUniversity,
  careers: FaBriefcase,
  'press-kit': FaNewspaper,
  partners: FaHandshake,
  contact: FaHeadset,
  'terms-of-service': FaFileContract,
  'privacy-policy': FaUserShield,
  'risk-disclosure': FaBalanceScale,
  'aml-kyc-policy': FaShieldAlt,
  'cookie-policy': FaCookieBite,
};

const FooterPage = () => {
  const { slug } = useParams();
  const [query, setQuery] = useState('');

  const page = getFooterPageBySlug(slug);
  const activeLink = getFooterLinkBySlug(slug);
  const HeroIcon = iconBySlug[slug] || FaFileAlt;
  const searchResults = useMemo(() => searchFooterContent(query).slice(0, 10), [query]);

  if (!page) {
    return (
      <div className="footer-page-shell">
        <Navbar />
        <main className="footer-page-main">
          <section className="footer-hero">
            <p className="footer-kicker">Footer Navigation</p>
            <h1>Page Not Found</h1>
            <p>The footer link you requested is unavailable right now.</p>
            <Link to="/" className="footer-cta">
              Return Home
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const relatedLinks = footerLinks.filter((link) => link.slug !== slug).slice(0, 6);

  return (
    <div className="footer-page-shell">
      <Navbar />
      <main className="footer-page-main">
        <section className="footer-hero">
          <nav className="footer-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <span>{activeLink?.section || 'Info'}</span>
            <span>/</span>
            <strong>{page.title}</strong>
          </nav>

          <div className="footer-hero-head">
            <div className="footer-hero-icon" aria-hidden="true">
              <HeroIcon />
            </div>
            <div>
              <p className="footer-kicker">Crypto Assets Knowledge Hub</p>
              <h1>{page.title}</h1>
            </div>
          </div>

          <div className="footer-search-wrap">
            <label htmlFor="footer-search">Find another info page</label>
            <div className="footer-search-box">
              <FaSearch />
              <input
                id="footer-search"
                type="text"
                placeholder="Search platform, legal, support, company..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {query.trim() && (
              <div className="footer-search-results" role="listbox" aria-label="Footer pages">
                {searchResults.length ? (
                  searchResults.map((result) => (
                    <Link
                      key={result.slug}
                      to={`/info/${result.slug}`}
                      className="footer-search-link"
                    >
                      <span>{result.label}</span>
                      <small>{result.section}</small>
                    </Link>
                  ))
                ) : (
                  <p className="footer-search-empty">No matching pages found.</p>
                )}
              </div>
            )}
          </div>

          <p>{page.subtitle}</p>
          <div className="footer-meta-grid">
            <article>
              <h3>Why This Matters</h3>
              <p>{page.intro}</p>
            </article>
            <article>
              <h3>Updated Framework</h3>
              <p>
                This page is part of the upgraded footer experience and is designed to provide
                practical detail, clearer navigation, and stronger decision support for users.
              </p>
            </article>
          </div>
        </section>

        <section className="footer-content-grid">
          {page.sections.map((section) => (
            <article key={section.heading} className="footer-content-card">
              <h2>{section.heading}</h2>
              <p>{section.body}</p>
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <section className="footer-related">
          <div className="footer-related-header">
            <h2>Explore More</h2>
            <p>
              Continue through other advanced footer pages to learn how the platform works across
              trading, security, support, and policy.
            </p>
          </div>
          <div className="footer-related-grid">
            {relatedLinks.map((link) => (
              <Link key={link.slug} to={`/info/${link.slug}`} className="footer-related-link">
                <span>{link.label}</span>
                <small>{link.section}</small>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default FooterPage;
