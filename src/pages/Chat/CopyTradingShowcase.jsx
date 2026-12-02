import React from 'react';
import './CopyTradingShowcase.css';

const CopyTradingShowcase = ({ traders = [] }) => {
  const featuredTraders = traders.slice(0, 3);

  return (
    <section className="section-pad">
      <div className="container">
        <div className="section-heading">
          <h2 className="section-title">Top Traders To Copy</h2>
          <p>
            Explore trader profiles, recorded performance, and individual
            risk profiles before choosing a trading strategy.
          </p>
        </div>

        {featuredTraders.length > 0 ? (
          <div className="copy-grid">
            {featuredTraders.map((trader, index) => {
              const hasStatistics = Number(trader.totalTrades) > 0;

              return (
                <div
                  key={trader._id}
                  data-aos="fade-up"
                  data-aos-delay={index * 100}
                >
                  <article className="card copy-card">
                    {trader.avatarUrl && (
                      <img
                        src={trader.avatarUrl}
                        alt={trader.fullName || 'Trader'}
                        className="copy-card-avatar"
                      />
                    )}

                    <h3>{trader.fullName || 'Trader'}</h3>

                    <p>
                      ROI:{' '}
                      <strong>
                        {hasStatistics &&
                        Number.isFinite(Number(trader.roi))
                          ? `${Number(trader.roi).toFixed(2)}%`
                          : 'Insufficient history'}
                      </strong>
                    </p>

                    <p>
                      Followers: {Number(trader.followers || 0)}
                    </p>

                    <p>
                      Win Rate:{' '}
                      {hasStatistics
                        ? `${Number(trader.winRate || 0).toFixed(1)}%`
                        : 'Updating'}
                    </p>

                    <p>
                      Risk: {trader.riskLevel || 'Medium'}
                    </p>

                    {trader.verified && (
                      <span className="verified-badge">
                        Verified Trader
                      </span>
                    )}

                    <button className="btn btn-secondary">
                      Start Copy
                    </button>
                  </article>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty-state">
            Trader profiles are currently being prepared.
          </p>
        )}
      </div>
    </section>
  );
};

export default CopyTradingShowcase;