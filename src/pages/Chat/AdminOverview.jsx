import React, { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminOverview.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const metricCards = [
  ['totalUsers', 'All users'],
  ['activeUsers', 'Active users'],
  ['suspendedUsers', 'Suspended users'],
  ['newUsersLast30Days', 'New users · 30d'],
  ['verifiedUsers', 'Email verified'],
  ['pendingKyc', 'KYC pending'],
  ['activeTradersLast30Days', 'Active traders · 30d'],
  ['openPositions', 'Open positions'],
  ['pendingOrders', 'Pending orders'],
  ['winningOpenPositions', 'Winning positions'],
  ['losingOpenPositions', 'Losing positions'],
  ['totalUnrealizedPnl', 'Unrealized P/L'],
  ['pendingDeposits', 'Pending deposits'],
  ['pendingWithdrawals', 'Pending withdrawals'],
  ['approvedWithdrawals', 'Approved withdrawals'],
  ['declinedWithdrawals', 'Declined withdrawals'],
  ['activeMarkets', 'Active markets'],
  ['disabledMarkets', 'Disabled markets'],
];

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
  scales: {
    x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 5 } },
    y: { beginAtZero: true, grid: { color: '#e9eeee' } },
  },
};

const labelsFor = (series = []) =>
  series.map((item) =>
    new Date(`${item.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short' })
  );

const chartData = (series, label, color, formatter = (value) => value) => ({
  labels: labelsFor(series),
  datasets: [
    {
      label,
      data: (series || []).map((item) => formatter(item.value)),
      backgroundColor: color,
      borderRadius: 3,
      maxBarThickness: 30,
    },
  ],
});

const AdminOverview = () => {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    apiRequest('/api/admin/overview', {
      headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
    })
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const metrics = overview?.metrics || {};
  const charts = overview?.charts || {};
  const financeData = {
    labels: labelsFor(charts.deposits || []),
    datasets: [
      {
        label: 'Approved deposits',
        data: (charts.deposits || []).map((item) => item.value),
        backgroundColor: '#26856f',
        borderRadius: 3,
      },
      {
        label: 'Approved withdrawals',
        data: (charts.withdrawals || []).map((item) => item.value),
        backgroundColor: '#bd7629',
        borderRadius: 3,
      },
    ],
  };

  return (
    <div className="admin-overview">
      <div className="admin-overview-heading">
        <div>
          <p className="admin-overview-eyebrow">Crypto Assets Tradestop</p>
          <h2>Control Center</h2>
          <p className="admin-overview-subtitle">
            Operational data from MongoDB. Trading metrics and prices use internal simulations.
          </p>
        </div>
        <button
          className="admin-overview-refresh"
          type="button"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="admin-overview-error" role="alert">
          {error}
        </div>
      )}

      <div className="admin-overview-grid">
        {metricCards.map(([key, label]) => (
          <article className="admin-overview-metric" key={key}>
            <span>{label}</span>
            <strong>
              {loading
                ? '--'
                : key.toLowerCase().includes('pnl')
                  ? `$${Number(metrics[key] || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                  : Number(metrics[key] || 0).toLocaleString()}
            </strong>
          </article>
        ))}
        <article className="admin-overview-metric volume">
          <span>Approved deposits</span>
          <strong>
            {loading
              ? '--'
              : `$${Number(metrics.totalDeposits || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          </strong>
        </article>
        <article className="admin-overview-metric volume">
          <span>Approved withdrawals</span>
          <strong>
            {loading
              ? '--'
              : `$${Number(metrics.totalWithdrawals || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          </strong>
        </article>
        <article className="admin-overview-metric">
          <span>Platform trading</span>
          <strong
            className={
              metrics.tradingEnabled && !metrics.maintenanceMode
                ? 'admin-overview-on'
                : 'admin-overview-off'
            }
          >
            {loading
              ? '--'
              : metrics.maintenanceMode
                ? 'Maintenance'
                : metrics.tradingEnabled
                  ? 'Enabled'
                  : 'Paused'}
          </strong>
        </article>
        <article className="admin-overview-metric">
          <span>Trading mode</span>
          <strong>Simulated / paper</strong>
        </article>
      </div>

      <section className="admin-overview-charts">
        <article className="admin-overview-chart">
          <h3>User growth · 7 days</h3>
          <div>
            <Bar
              data={chartData(charts.userGrowth, 'New users', '#26856f')}
              options={chartOptions}
            />
          </div>
        </article>
        <article className="admin-overview-chart">
          <h3>Simulated volume · 7 days</h3>
          <div>
            <Bar
              data={chartData(charts.demoTradingVolume, 'Simulated volume', '#456f91', (value) =>
                Number(value || 0).toFixed(2)
              )}
              options={chartOptions}
            />
          </div>
        </article>
        <article className="admin-overview-chart wide">
          <h3>Approved deposits and withdrawals · 7 days</h3>
          <div>
            <Bar
              data={financeData}
              options={{
                ...chartOptions,
                plugins: { ...chartOptions.plugins, legend: { display: true, position: 'bottom' } },
              }}
            />
          </div>
        </article>
      </section>

      <section className="admin-overview-orders">
        <div className="admin-overview-section-heading">
          <h3>Recent orders</h3>
          <span>Latest 8</span>
        </div>
        <div className="admin-overview-table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Market</th>
                <th>Side</th>
                <th>Quantity</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {!loading &&
                (overview?.recentOrders || []).map((order) => (
                  <tr key={order._id}>
                    <td>{order.user?.name || order.user?.email || 'Unknown user'}</td>
                    <td>{order.symbol}</td>
                    <td className={`order-side ${order.side}`}>{order.side}</td>
                    <td>{Number(order.quantity).toLocaleString()}</td>
                    <td>
                      <span className={`order-status ${order.status}`}>{order.status}</span>
                    </td>
                    <td>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '-'}</td>
                  </tr>
                ))}
              {!loading && !(overview?.recentOrders || []).length && (
                <tr>
                  <td colSpan={6} className="admin-overview-empty">
                    No orders yet.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={6} className="admin-overview-empty">
                    Loading orders...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-overview-activity-grid">
        <article className="admin-overview-orders">
          <div className="admin-overview-section-heading">
            <h3>Recent positions</h3>
            <span>Latest 8</span>
          </div>
          {(overview?.recentPositions || []).length ? (
            overview.recentPositions.map((position) => (
              <div className="admin-overview-activity-row" key={position._id}>
                <strong>{position.user?.name || position.user?.email || 'User'}</strong>
                <span>
                  {position.symbol} · {position.side} · {position.status}
                </span>
                <span>{Number(position.quantity).toLocaleString()}</span>
              </div>
            ))
          ) : (
            <p className="admin-overview-empty">No positions recorded.</p>
          )}
        </article>
        <article className="admin-overview-orders">
          <div className="admin-overview-section-heading">
            <h3>Recent money movement</h3>
            <span>Latest 8</span>
          </div>
          {(overview?.recentTransactions || []).length ? (
            overview.recentTransactions.map((transaction) => (
              <div
                className="admin-overview-activity-row"
                key={`${transaction.kind}-${transaction.id}`}
              >
                <strong>{transaction.user?.name || transaction.user?.email || 'User'}</strong>
                <span>
                  {transaction.kind} · {transaction.status}
                </span>
                <span>
                  {transaction.amount} {transaction.currency}
                </span>
              </div>
            ))
          ) : (
            <p className="admin-overview-empty">No deposit or withdrawal records.</p>
          )}
        </article>
        <article className="admin-overview-orders wide">
          <div className="admin-overview-section-heading">
            <h3>Recent admin actions</h3>
            <span>Latest 8</span>
          </div>
          {(overview?.recentAdminActions || []).length ? (
            overview.recentAdminActions.map((entry) => (
              <div className="admin-overview-activity-row" key={entry._id}>
                <strong>{entry.actor?.name || entry.admin?.name || 'Admin'}</strong>
                <span>
                  {entry.action} · {entry.resourceType} {entry.resourceId}
                </span>
                <span>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : '-'}</span>
              </div>
            ))
          ) : (
            <p className="admin-overview-empty">No audited admin actions yet.</p>
          )}
        </article>
      </section>
    </div>
  );
};

export default AdminOverview;
