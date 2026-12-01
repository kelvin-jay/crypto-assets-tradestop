import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FiArrowLeft, FiArrowUpRight } from "react-icons/fi";
import Navbar from "../../components/Navbar/Navbar";
import "./Coin.css";

const API_BASE = (import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "");

const formatCurrency = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount < 1 ? 6 : 2,
  }).format(amount);
};

const formatQuantity = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount);
};

function Coin() {
  const { coinId } = useParams();
  const [coin, setCoin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadCoin = useCallback(async (signal) => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/api/markets`, { signal });
      if (!response.ok) {
        throw new Error(`Market data request failed (${response.status}).`);
      }

      const assets = await response.json();
      if (!Array.isArray(assets)) {
        throw new Error("Market data response was not in the expected format.");
      }

      const selectedCoin = assets.find((asset) => asset.id === coinId);
      if (!selectedCoin) {
        setCoin(null);
        setError("This asset is not available in the current market list.");
        return;
      }

      setCoin(selectedCoin);
    } catch (requestError) {
      if (requestError.name === "AbortError") return;
      console.error("Unable to load asset details:", requestError);
      setError(requestError.message || "Asset details are temporarily unavailable.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [coinId]);

  useEffect(() => {
    const controller = new AbortController();
    loadCoin(controller.signal);
    return () => controller.abort();
  }, [loadCoin, refreshKey]);

  const sparkline = useMemo(() => {
    const values = coin?.sparkline_in_7d?.price;
    if (!Array.isArray(values) || values.length < 2) return "";
    const numericValues = values.map(Number).filter(Number.isFinite);
    if (numericValues.length < 2) return "";
    const min = Math.min(...numericValues);
    const max = Math.max(...numericValues);
    const range = max - min || 1;
    return numericValues
      .map((value, index) => {
        const x = (index / (numericValues.length - 1)) * 100;
        const y = 40 - ((value - min) / range) * 36;
        return `${x},${y}`;
      })
      .join(" ");
  }, [coin]);

  const change = Number(coin?.price_change_percentage_24h);

  return (
    <div className="coin-detail-page">
      <Navbar />
      <main className="coin-detail-content">
        <Link className="coin-back-link" to="/Market">
          <FiArrowLeft aria-hidden="true" />
          Back to markets
        </Link>

        {loading ? (
          <div className="coin-state" role="status">Loading asset details…</div>
        ) : error ? (
          <div className="coin-state coin-state-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setRefreshKey((key) => key + 1)}>
              Try again
            </button>
          </div>
        ) : coin ? (
          <>
            <section className="coin-summary">
              <div className="coin-identity">
                <img src={coin.image} alt="" />
                <div>
                  <p className="coin-eyebrow">Digital asset</p>
                  <h1>{coin.name}</h1>
                  <span>{String(coin.symbol || "").toUpperCase()} · Rank #{coin.market_cap_rank || "—"}</span>
                </div>
              </div>
              <div className="coin-price">
                <p>Current price</p>
                <strong>{formatCurrency(coin.current_price)}</strong>
                <span className={Number.isFinite(change) && change >= 0 ? "coin-positive" : "coin-negative"}>
                  {Number.isFinite(change) ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}% today` : "Daily change unavailable"}
                </span>
              </div>
            </section>

            <section className="coin-chart-card" aria-labelledby="coin-chart-title">
              <div className="coin-chart-heading">
                <div>
                  <p className="coin-eyebrow">Price history</p>
                  <h2 id="coin-chart-title">7-day price trend</h2>
                </div>
                <span>USD · Indicative market data</span>
              </div>
              {sparkline ? (
                <svg className="coin-sparkline" viewBox="0 0 100 44" preserveAspectRatio="none" role="img" aria-label={`${coin.name} 7-day price trend`}>
                  <polyline points={sparkline} />
                </svg>
              ) : (
                <p className="coin-chart-empty">Seven-day price history is not available.</p>
              )}
            </section>

            <section className="coin-stats-grid" aria-label="Market statistics">
              <article><span>Market capitalization</span><strong>{formatCurrency(coin.market_cap)}</strong></article>
              <article><span>24-hour volume</span><strong>{formatCurrency(coin.total_volume)}</strong></article>
              <article><span>Circulating supply</span><strong>{formatQuantity(coin.circulating_supply)} {String(coin.symbol || "").toUpperCase()}</strong></article>
              <article><span>Total supply</span><strong>{formatQuantity(coin.total_supply)} {String(coin.symbol || "").toUpperCase()}</strong></article>
            </section>

            <div className="coin-detail-actions">
              <Link to="/Trading">Explore trading tools <FiArrowUpRight aria-hidden="true" /></Link>
              <p>Prices and market statistics can change rapidly. Verify details before making a decision.</p>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}

export default Coin;
