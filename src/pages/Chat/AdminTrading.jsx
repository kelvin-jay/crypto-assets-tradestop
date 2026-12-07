import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import { tradingAccountLabel } from '../../lib/tradingLabels';
import './AdminTrading.css';

const views = {
  markets: { title: 'Markets', endpoint: '/api/admin/markets', key: 'assets' },
  positions: { title: 'Positions', endpoint: '/api/admin/positions', key: 'positions' },
  orders: { title: 'Orders', endpoint: '/api/admin/orders', key: 'orders' },
  accounts: { title: 'Accounts', endpoint: '/api/admin/accounts', key: 'accounts' },
};

const headers = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });
const formatMoney = (value) =>
  `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const formatQuantity = (value) =>
  Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 8 });

const AdminTrading = ({ mode }) => {
  const view = views[mode] || views.markets;
  const [records, setRecords] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingAsset, setEditingAsset] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '25' });
    if (status !== 'all' && (mode === 'positions' || mode === 'orders'))
      params.set('status', status);

    apiRequest(`${view.endpoint}?${params}`, { headers: headers() })
      .then((data) => {
        if (!active) return;
        setRecords(data[view.key] || []);
        setPages(data.pages || 1);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || `Could not load ${view.title.toLowerCase()}.`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, page, refreshKey, status, view.endpoint, view.key, view.title]);

  const closePosition = async (position) => {
    if (
      !window.confirm(
        `Close ${position.side} ${formatQuantity(position.quantity)} ${position.symbol} at the current simulated market price?`
      )
    )
      return;
    setMessage('');
    try {
      const result = await apiRequest(`/api/admin/positions/${position._id}/close`, {
        method: 'POST',
        headers: headers(),
      });
      setMessage(result.message || 'Position close settled.');
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Unable to close position.');
    }
  };

  const saveMarket = async (event) => {
    event.preventDefault();
    if (!editingAsset) return;
    setSaving(true);
    setMessage('');
    const payload = {
      name: editingAsset.name,
      price: Number(editingAsset.price),
      bid: Number(editingAsset.bid),
      ask: Number(editingAsset.ask),
      spreadBps: Number(editingAsset.spreadBps),
      minQuantity: Number(editingAsset.minQuantity),
      maxQuantity: Number(editingAsset.maxQuantity),
      maxLeverage: Number(editingAsset.maxLeverage),
      enabled: Boolean(editingAsset.enabled),
    };
    try {
      await apiRequest(`/api/admin/markets/${encodeURIComponent(editingAsset.symbol)}`, {
        method: 'PATCH',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setEditingAsset(null);
      setMessage(`${editingAsset.symbol} updated and audited.`);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Unable to update market.');
    } finally {
      setSaving(false);
    }
  };

  const renderRows = () => {
    if (mode === 'markets')
      return records.map((asset) => (
        <tr key={asset._id}>
          <td>
            <strong>{asset.symbol}</strong>
            <span>{asset.name}</span>
          </td>
          <td>{formatMoney(asset.price)}</td>
          <td>{formatMoney(asset.bid)}</td>
          <td>{formatMoney(asset.ask)}</td>
          <td>{Number(asset.spreadBps || 0).toLocaleString()} bps</td>
          <td>{asset.maxLeverage}x</td>
          <td>
            {formatQuantity(asset.minQuantity)} - {formatQuantity(asset.maxQuantity)}
          </td>
          <td>
            <span className={`admin-trading-badge ${asset.enabled ? 'enabled' : 'disabled'}`}>
              {asset.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </td>
          <td>
            <button type="button" onClick={() => setEditingAsset({ ...asset })}>
              Configure
            </button>
          </td>
        </tr>
      ));

    if (mode === 'positions')
      return records.map((position) => (
        <tr key={position._id}>
          <td>
            <strong>{position.user?.name || 'Unnamed user'}</strong>
            <span>{position.user?.email || '-'}</span>
          </td>
          <td>{position.symbol}</td>
          <td className={`admin-trading-side ${position.side}`}>{position.side}</td>
          <td>{formatQuantity(position.quantity)}</td>
          <td>{formatMoney(position.averageEntryPrice)}</td>
          <td>{position.currentPrice ? formatMoney(position.currentPrice) : '-'}</td>
          <td>{position.leverage}x</td>
          <td>{formatMoney(position.reservedMargin)}</td>
          <td className={Number(position.unrealizedPnl) >= 0 ? 'positive' : 'negative'}>
            {formatMoney(position.unrealizedPnl)}
          </td>
          <td>{position.openedAt ? new Date(position.openedAt).toLocaleString() : '-'}</td>
          <td>
            <span className={`admin-trading-badge ${position.status}`}>{position.status}</span>
          </td>
          <td>
            {position.status === 'open' ? (
              <button type="button" className="danger" onClick={() => closePosition(position)}>
                Close
              </button>
            ) : (
              '-'
            )}
          </td>
        </tr>
      ));

    if (mode === 'orders')
      return records.map((order) => (
        <tr key={order._id}>
          <td title={order._id}>{String(order._id).slice(-8)}</td>
          <td>
            <strong>{order.user?.name || 'Unnamed user'}</strong>
            <span>{order.user?.email || '-'}</span>
          </td>
          <td>{order.symbol}</td>
          <td className={`admin-trading-side ${order.side}`}>{order.side}</td>
          <td>{formatQuantity(order.quantity)}</td>
          <td>{order.type}</td>
          <td>{order.leverage}x</td>
          <td>{order.filledPrice ? formatMoney(order.filledPrice) : '-'}</td>
          <td>
            <span className={`admin-trading-badge ${order.status}`}>{order.status}</span>
          </td>
          <td>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '-'}</td>
        </tr>
      ));

    return records.map((account) => (
      <tr key={account._id}>
        <td>
          <strong>{account.user?.name || 'Unnamed user'}</strong>
          <span>{account.user?.email || '-'}</span>
        </td>
        <td>{tradingAccountLabel(account.accountType)}</td>
        <td>
          {account.currency} {formatQuantity(account.balance)}
        </td>
        <td>
          {account.currency} {formatQuantity(account.reservedMargin)}
        </td>
        <td>
          {account.currency} {formatQuantity(account.realizedPnl)}
        </td>
        <td>
          <span className={`admin-trading-badge ${account.status}`}>{account.status}</span>
        </td>
        <td>{account.user?.status || 'active'}</td>
        <td>{account.user?.tradingDisabled ? 'Disabled' : 'Enabled'}</td>
        <td>{account.user?.withdrawalsDisabled ? 'Disabled' : 'Enabled'}</td>
      </tr>
    ));
  };

  const columns = {
    markets: [
      'Asset',
      'Price',
      'Bid',
      'Ask',
      'Spread',
      'Leverage',
      'Quantity limits',
      'Status',
      '',
    ],
    positions: [
      'User',
      'Asset',
      'Direction',
      'Quantity',
      'Entry',
      'Current',
      'Leverage',
      'Margin',
      'Unrealized P/L',
      'Open time',
      'Status',
      'Action',
    ],
    orders: [
      'Order ID',
      'User',
      'Asset',
      'Side',
      'Quantity',
      'Type',
      'Leverage',
      'Fill price',
      'Status',
      'Created',
    ],
    accounts: [
      'User',
      'Type',
      'Balance',
      'Reserved funds',
      'Realized P/L',
      'Account status',
      'User status',
      'Trading',
      'Withdrawals',
    ],
  }[mode];

  return (
    <div className="admin-trading">
      <div className="admin-trading-heading">
        <div>
          <p className="admin-trading-eyebrow">Trading operations</p>
          <h2>{view.title}</h2>
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {mode !== 'markets' && (
        <div className="admin-trading-toolbar">
          <select
            aria-label="Filter status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            {mode === 'positions' && (
              <>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </>
            )}
            {mode === 'orders' && (
              <>
                <option value="pending">Pending</option>
                <option value="filled">Filled</option>
                <option value="cancelled">Cancelled</option>
                <option value="rejected">Rejected</option>
              </>
            )}
          </select>
        </div>
      )}

      {mode === 'markets' && (
        <p className="admin-trading-notice">
          Prices are simulated and admin-controlled; orders do not execute on an external exchange.
        </p>
      )}
      {message && (
        <p className="admin-trading-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <div className="admin-trading-error" role="alert">
          {error}
        </div>
      )}

      <div className="admin-trading-table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th key={`${column}-${index}`}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!loading && records.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="admin-trading-empty">
                  No {view.title.toLowerCase()} found.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={columns.length} className="admin-trading-empty">
                  Loading {view.title.toLowerCase()}...
                </td>
              </tr>
            )}
            {!loading && renderRows()}
          </tbody>
        </table>
      </div>

      {mode !== 'markets' && (
        <div className="admin-trading-pagination">
          <span>
            Page {page} of {pages}
          </span>
          <div>
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pages || loading}
              onClick={() => setPage((current) => Math.min(pages, current + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {editingAsset && (
        <div
          className="admin-market-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditingAsset(null);
          }}
        >
          <form className="admin-market-modal" onSubmit={saveMarket}>
            <div className="admin-trading-heading">
              <h3>Configure {editingAsset.symbol}</h3>
              <button type="button" className="secondary" onClick={() => setEditingAsset(null)}>
                Cancel
              </button>
            </div>
            <p className="admin-trading-notice">
              Price controls affect simulated trades only.
            </p>
            <label>
              Name
              <input
                value={editingAsset.name}
                onChange={(event) =>
                  setEditingAsset((asset) => ({ ...asset, name: event.target.value }))
                }
              />
            </label>
            {['price', 'bid', 'ask', 'spreadBps', 'minQuantity', 'maxQuantity', 'maxLeverage'].map(
              (field) => (
                <label key={field}>
                  {field}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editingAsset[field] ?? 0}
                    onChange={(event) =>
                      setEditingAsset((asset) => ({ ...asset, [field]: event.target.value }))
                    }
                  />
                </label>
              )
            )}
            <label className="market-enabled">
              <input
                type="checkbox"
                checked={Boolean(editingAsset.enabled)}
                onChange={(event) =>
                  setEditingAsset((asset) => ({ ...asset, enabled: event.target.checked }))
                }
              />{' '}
              Trading enabled
            </label>
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminTrading;
