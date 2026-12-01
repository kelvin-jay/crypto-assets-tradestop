import React, { useEffect } from "react";
import "./CryptoAsset.css";
import AOS from "aos";
import "aos/dist/aos.css";
import { Link } from "react-router-dom";

const marketHighlights = [
  { value: "Crypto", label: "Digital asset pricing" },
  { value: "Multi-asset", label: "Market exploration" },
  { value: "One workspace", label: "Portfolio and account tools" }
];

const CryptoAsset = () => {
  useEffect(() => {
    AOS.init({ duration: 900, once: true });
  }, []);

  return (
    <section className="main-container-4">
      <div className="content-grade">
        <div className="icon-row">
          <span className="crypto-icon" data-aos="zoom-in" data-aos-delay="0">
            {/* Bitcoin */}
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
              <circle cx="18" cy="18" r="18" fill="#f7931a"/>
              <text x="50%" y="55%" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="bold" dy=".3em">₿</text>
            </svg>
          </span>
          <span className="crypto-icon" data-aos="zoom-in" data-aos-delay="100">
            {/* Ethereum */}
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
              <circle cx="18" cy="18" r="18" fill="#627eea"/>
              <polygon points="18,8 26,18 18,22 10,18" fill="#fff"/>
              <polygon points="18,24 26,20 18,28 10,20" fill="#fff" opacity="0.7"/>
            </svg>
          </span>
          <span className="crypto-icon" data-aos="zoom-in" data-aos-delay="200">
            {/* USDT */}
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
              <circle cx="18" cy="18" r="18" fill="#26a17b"/>
              <text x="50%" y="55%" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="bold" dy=".3em">T</text>
            </svg>
          </span>
        </div>
        <div className="stats-row">
          {marketHighlights.map((highlight, idx) => (
            <div className="stat" key={highlight.value} data-aos="fade-up" data-aos-delay={100 * idx}>
              <div className="stat-value">{highlight.value}</div>
              <div className="stat-label">{highlight.label}</div>
            </div>
          ))}
        </div>
        <div className="text-grade">
          <h2 data-aos="fade-down" data-aos-delay="0">
            Explore Markets<br />with a Clearer View
          </h2>
          <p data-aos="fade-up" data-aos-delay="100">
            Discover supported assets and use portfolio and account tools from one connected trading workspace.
          </p>
          <Link to="/signup" className="text-grade-action" data-aos="zoom-in" data-aos-delay="200">
            Create an account
          </Link>
        </div>
      </div>
    </section>
  );
};

export default CryptoAsset;