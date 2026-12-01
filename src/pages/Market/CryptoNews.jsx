import { useCallback, useEffect, useState } from "react";

const API_BASE = (import.meta.env.VITE_BACKEND_URL || "http://localhost:5000").replace(/\/$/, "");

function timeAgo(date) {
  const timestamp = new Date(date).getTime();
  if (!Number.isFinite(timestamp)) return "Date unavailable";

  const diff = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (diff < 1) return "Just now";
  if (diff < 60) return `${diff} min ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
}

const CryptoNews = () => {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadNews = useCallback(async (signal) => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/api/cryptonews`, { signal });
      if (!response.ok) {
        throw new Error(`News request failed (${response.status}).`);
      }

      const data = await response.json();
      if (!Array.isArray(data.status_updates)) {
        throw new Error("News response was not in the expected format.");
      }

      setNews(data.status_updates);
    } catch (requestError) {
      if (requestError.name === "AbortError") return;
      console.error("Unable to load crypto news:", requestError);
      setError(requestError.message || "Project updates are temporarily unavailable.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadNews(controller.signal);
    return () => controller.abort();
  }, [loadNews, refreshKey]);

  if (loading && news.length === 0) {
    return <div className="news-state" role="status">Loading project updates…</div>;
  }

  if (error) {
    return (
      <div className="news-state" role="alert">
        <p>{error}</p>
        <button
          className="market-news-retry"
          type="button"
          onClick={() => setRefreshKey((key) => key + 1)}
        >
          Try again
        </button>
      </div>
    );
  }

  if (news.length === 0) {
    return <div className="news-state">No recent project updates are available.</div>;
  }

  return (
    <div className="news-list" aria-live="polite">
      {news.map((item, index) => {
        const title = item.description || "Project update details are unavailable.";
        const projectName = item.project?.name || "Digital asset project";
        const image = item.project?.image?.small;
        const key = item.id || `${item.created_at || "update"}-${index}`;

        return (
          <article className="news-item-adv" key={key}>
            {image ? (
              <img src={image} alt="" className="news-thumb-adv" loading="lazy" />
            ) : (
              <span className="news-thumb-adv" aria-hidden="true" />
            )}
            <div className="news-item-content">
              <p className="news-title-adv">{title}</p>
              <div className="news-meta-adv">
                <span>{projectName}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};

export default CryptoNews;
