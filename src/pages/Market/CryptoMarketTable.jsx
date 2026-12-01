import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

const API_BASE = (import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "");

const sortableColumns = [
  { key: "name", label: "Asset" },
  { key: "current_price", label: "Price" },
  { key: "price_change_percentage_24h", label: "24h" },
  { key: "market_cap", label: "Market Cap" },
  { key: "total_volume", label: "24h Volume" },
];

const formatCurrency = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount < 1 ? 6 : 2,
  }).format(amount);
};

const formatCompactCurrency = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(amount);
};

function CryptoMarketTable() {
  const [coins, setCoins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("market_cap");
  const [sortDirection, setSortDirection] = useState("desc");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadCoins = useCallback(async (signal) => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/api/markets`, { signal });
      if (!response.ok) {
        throw new Error(`Market data request failed (${response.status}).`);
      }

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Market data response was not in the expected format.");
      }

      setCoins(data);
    } catch (requestError) {
      if (requestError.name === "AbortError") return;
      console.error("Unable to load market data:", requestError);
      setError(requestError.message || "Market data is temporarily unavailable.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadCoins(controller.signal);
    return () => controller.abort();
  }, [loadCoins, refreshKey]);

  const visibleCoins = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return [...coins]
      .filter((coin) => {
        if (!normalizedQuery) return true;
        return [coin.name, coin.symbol, coin.id].some((value) =>
          String(value || "").toLowerCase().includes(normalizedQuery),
        );
      })
      .sort((left, right) => {
        const leftValue = left[sortBy];
        const rightValue = right[sortBy];
        const comparison =
          sortBy === "name"
            ? String(leftValue || "").localeCompare(String(rightValue || ""))
            : Number(leftValue || 0) - Number(rightValue || 0);
        return sortDirection === "asc" ? comparison : -comparison;
      });
  }, [coins, query, sortBy, sortDirection]);

  const handleSort = (column) => {
    if (column === sortBy) {
      setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(column);
    setSortDirection(column === "name" ? "asc" : "desc");
  };

  return (
    <section className="market-table-section" aria-labelledby="market-table-title">
      <div className="market-table-heading">
        <div>
          <p className="market-eyebrow">Market overview</p>
          <h2 id="market-table-title">Explore digital assets</h2>
          <p>Compare live prices, daily movement, and market activity.</p>
        </div>
        <button
          className="market-refresh-button"
          type="button"
          onClick={() => setRefreshKey((key) => key + 1)}
          disabled={loading}
        >
          <span aria-hidden="true">{loading ? "…" : "↻"}</span>
          {loading ? "Updating" : "Refresh"}
        </button>
      </div>

      <label className="market-search">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search assets by name or symbol"
          aria-label="Search market assets"
        />
      </label>

      <div className="market-table-scroll">
        <table className="market-table">
          <thead>
            <tr>
              {sortableColumns.map(({ key, label }) => (
                <th
                  key={key}
                  scope="col"
                  aria-sort={
                    sortBy === key
                      ? sortDirection === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button type="button" onClick={() => handleSort(key)}>
                    {label}
                    <span aria-hidden="true">
                      {sortBy === key ? (sortDirection === "asc" ? " ↑" : " ↓") : ""}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {error ? (
              <tr>
                <td className="market-table-message" colSpan={sortableColumns.length}>
                  <p>{error}</p>
                  <button type="button" onClick={() => setRefreshKey((key) => key + 1)}>
                    Try again
                  </button>
                </td>
              </tr>
            ) : loading && coins.length === 0 ? (
              <tr>
                <td className="market-table-message" colSpan={sortableColumns.length}>
                  Loading market data…
                </td>
              </tr>
            ) : visibleCoins.length === 0 ? (
              <tr>
                <td className="market-table-message" colSpan={sortableColumns.length}>
                  {query ? "No assets match your search." : "Market data is not available yet."}
                </td>
              </tr>
            ) : (
              visibleCoins.map((coin) => {
                const change = Number(coin.price_change_percentage_24h);
                const changeClass = change >= 0 ? "market-positive" : "market-negative";
                return (
                  <tr key={coin.id}>
                    <td>
                      <Link className="market-asset-cell" to={`/coin/${coin.id}`}>
                        <img src={coin.image} alt="" loading="lazy" />
                        <span>
                          <strong>{coin.name}</strong>
                          <small>{String(coin.symbol || "").toUpperCase()}</small>
                        </span>
                      </Link>
                    </td>
                    <td>{formatCurrency(coin.current_price)}</td>
                    <td className={changeClass}>
                      {Number.isFinite(change) ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}%` : "—"}
                    </td>
                    <td>{formatCompactCurrency(coin.market_cap)}</td>
                    <td>{formatCompactCurrency(coin.total_volume)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default CryptoMarketTable;
