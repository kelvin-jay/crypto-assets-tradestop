import React from "react";
import { Link } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";
import CryptoMarketTable from "./CryptoMarketTable";
import CryptoNews from "./CryptoNews";
import "./Market.css";
import Navbar from "../../components/Navbar/Navbar";

const Market = () => (
  <div className="market-page">
    <Navbar />
    <main className="market-content">
      <header className="market-hero">
        <div>
          <p className="market-eyebrow">Digital asset markets</p>
          <h1>Market overview</h1>
          <p>
            Follow prices and market activity, search supported assets, and explore recent
            project updates.
          </p>
        </div>
        <Link className="market-hero-link" to="/Trading">
          Trading workspace <FiArrowUpRight aria-hidden="true" />
        </Link>
      </header>

      <div className="market-layout">
        <CryptoMarketTable />
        <aside className="market-news-panel" aria-labelledby="market-news-title">
          <div className="market-panel-heading">
            <p className="market-eyebrow">Project updates</p>
            <h2 id="market-news-title">Latest crypto news</h2>
            <p>Recent announcements from digital asset projects.</p>
          </div>
          <CryptoNews />
        </aside>
      </div>

      <p className="market-disclaimer">
        Market data is provided for general information and can be delayed. Prices may change
        quickly; verify details before making financial decisions.
      </p>
    </main>
  </div>
);

export default Market;
