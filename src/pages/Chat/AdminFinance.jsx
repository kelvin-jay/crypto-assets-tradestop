import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminFinance.css';

const views = {
  deposits: { title: 'Deposits', endpoint: '/api/admin/deposits', key: 'deposits' },
  withdrawals: { title: 'Withdrawals', endpoint: '/api/admin/withdrawals', key: 'withdrawals' },
  ledger: { title: 'Transaction Ledger', endpoint: '/api/admin/ledger', key: 'entries' },
};
const headers = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });
const date = (value) => (value ? new Date(value).toLocaleString() : '-');
const amount = (value, currency) =>
  `${currency || ''} ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })}`.trim();

const AdminFinance = ({ mode }) => {
  const view = views[mode] || views.deposits;
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '25' });
    if (mode !== 'ledger' && status !== 'all') params.set('status', status);
    apiRequest(`${view.endpoint}?${params}`, { headers: headers() })
      .then((data) => {
        if (!active) return;
        setRows(data[view.key] || []);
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

  const reviewDeposit = async (deposit, nextStatus) => {
    const verb = nextStatus === 'approved' ? 'approve' : 'reject';
    if (
      !window.confirm(
        `Confirm ${verb} of ${amount(deposit.amount, deposit.currency)} for ${deposit.user?.email || 'this user'}?`
      )
    )
      return;
    const reviewNote =
      nextStatus === 'rejected' ? window.prompt('Reason for rejecting this deposit:') : '';
    if (nextStatus === 'rejected' && reviewNote === null) return;
    setBusyId(String(deposit._id));
    setMessage('');
    try {
      await apiRequest(`/api/admin/deposits/${deposit._id}/review`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, reviewNote }),
      });
      setMessage(`Deposit ${nextStatus}.`);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Deposit review failed.');
    } finally {
      setBusyId('');
    }
  };

  const reviewWithdrawal = async (withdrawal, nextStatus) => {
    const reference =
      nextStatus === 'approved'
        ? window.prompt('Enter the external payout transaction reference:')
        : '';
    if (nextStatus === 'approved' && !reference?.trim()) return;
    const note =
      nextStatus !== 'approved' ? window.prompt(`Reason for ${nextStatus} this withdrawal:`) : '';
    if (nextStatus !== 'approved' && note === null) return;
    if (
      !window.confirm(
        `Confirm ${nextStatus} of ${amount(withdrawal.amount, withdrawal.currency)} for ${withdrawal.user?.email || 'this user'}?`
      )
    )
      return;
    setBusyId(String(withdrawal._id));
    setMessage('');
    try {
      await apiRequest(`/api/admin/withdrawals/${withdrawal._id}/review`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          reviewNote: note,
          externalTransactionReference: reference,
        }),
      });
      setMessage(`Withdrawal ${nextStatus}.`);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Withdrawal review failed.');
    } finally {
      setBusyId('');
    }
  };

  const setAuthorization = async (withdrawal, required) => {
    const prompt = required
      ? `Require an authorization code for ${amount(withdrawal.amount, withdrawal.currency)}? A one-time code will be delivered by server-side email.`
      : 'Remove this pending authorization requirement?';
    if (!window.confirm(prompt)) return;
    setBusyId(String(withdrawal._id));
    setMessage('');
    try {
      const result = await apiRequest(`/api/admin/withdrawals/${withdrawal._id}/authorization`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ required }),
      });
      setMessage(
        required
          ? `Authorization required; code delivered through configured email (${result.expiresInMinutes} min expiry).`
          : 'Authorization requirement removed.'
      );
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Could not change authorization requirement.');
    } finally {
      setBusyId('');
    }
  };

  const columnNames =
    mode === 'deposits'
      ? ['User', 'Amount', 'Method / Network', 'Reference', 'Status', 'Requested', 'Action']
      : mode === 'withdrawals'
        ? ['User', 'Amount', 'Destination', 'Status', 'Authorization', 'Requested', 'Action']
        : ['Created', 'User', 'Type', 'Amount', 'Previous', 'Result', 'Reference', 'Description'];

  const renderRow = (row) => {
    if (mode === 'deposits')
      return (
        <tr key={row._id}>
          <td>
            <strong>{row.user?.name || 'User'}</strong>
            <span>{row.user?.email || '-'}</span>
          </td>
          <td>{amount(row.amount, row.currency)}</td>
          <td>
            {row.method} / {row.network}
          </td>
          <td title={row.transactionReference}>{row.transactionReference}</td>
          <td>
            <span className={`finance-status ${row.status}`}>{row.status}</span>
          </td>
          <td>{date(row.createdAt)}</td>
          <td>
            {row.status === 'pending' ? (
              <div className="finance-row-actions">
                <button
                  type="button"
                  disabled={busyId === String(row._id)}
                  onClick={() => reviewDeposit(row, 'approved')}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={busyId === String(row._id)}
                  onClick={() => reviewDeposit(row, 'rejected')}
                >
                  Reject
                </button>
              </div>
            ) : (
              '-'
            )}
          </td>
        </tr>
      );

    if (mode === 'withdrawals')
      return (
        <tr key={row._id}>
          <td>
            <strong>{row.user?.name || 'User'}</strong>
            <span>{row.user?.email || '-'}</span>
          </td>
          <td>{amount(row.amount, row.currency)}</td>
          <td title={row.destination}>{row.destination}</td>
          <td>
            <span className={`finance-status ${row.status}`}>
              {row.status.replaceAll('_', ' ')}
            </span>
          </td>
          <td>
            {row.authorizationRequired ? (
              <>
                <strong>Required</strong>
                <span>{row.authorizationStatus}</span>
              </>
            ) : (
              'Not required'
            )}
          </td>
          <td>{date(row.requestedAt || row.createdAt)}</td>
          <td>
            <div className="finance-row-actions">
              {row.status === 'pending' && !row.authorizationRequired && (
                <button
                  type="button"
                  disabled={busyId === String(row._id)}
                  onClick={() => setAuthorization(row, true)}
                >
                  Require code
                </button>
              )}
              {row.status === 'authorization_required' && row.authorizationStatus === 'pending' && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busyId === String(row._id)}
                  onClick={() => setAuthorization(row, false)}
                >
                  Remove code
                </button>
              )}
              {['pending', 'processing'].includes(row.status) &&
                (!row.authorizationRequired || row.authorizationStatus === 'verified') && (
                  <button
                    type="button"
                    disabled={busyId === String(row._id)}
                    onClick={() => reviewWithdrawal(row, 'approved')}
                  >
                    Approve
                  </button>
                )}
              {['pending', 'authorization_required', 'processing'].includes(row.status) && (
                <button
                  type="button"
                  className="danger"
                  disabled={busyId === String(row._id)}
                  onClick={() => reviewWithdrawal(row, 'declined')}
                >
                  Decline
                </button>
              )}
            </div>
          </td>
        </tr>
      );

    return (
      <tr key={row._id}>
        <td>{date(row.createdAt)}</td>
        <td>{row.user?.name || row.user?.email || '-'}</td>
        <td>{row.type.replaceAll('_', ' ')}</td>
        <td>{amount(row.amount, row.currency)}</td>
        <td>{amount(row.previousBalance, row.currency)}</td>
        <td>{amount(row.resultingBalance, row.currency)}</td>
        <td>
          {row.referenceType}: {row.referenceId}
        </td>
        <td>{String(row.description || '').replace(/\bdemo\b/gi, '').replace(/\s{2,}/g, ' ').trim() || '—'}</td>
      </tr>
    );
  };

  return (
    <div className="admin-finance">
      <div className="admin-finance-heading">
        <div>
          <p className="admin-finance-eyebrow">Finance operations</p>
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
      {mode !== 'ledger' && (
        <select
          className="admin-finance-filter"
          aria-label="Filter by status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All statuses</option>
          {mode === 'deposits' && (
            <>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </>
          )}
          {mode === 'withdrawals' && (
            <>
              <option value="pending">Pending</option>
              <option value="authorization_required">Authorization required</option>
              <option value="processing">Processing</option>
              <option value="approved">Approved</option>
              <option value="declined">Declined</option>
              <option value="cancelled">Cancelled</option>
            </>
          )}
        </select>
      )}
      {message && (
        <p className="admin-finance-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <div className="admin-finance-error" role="alert">
          {error}
        </div>
      )}
      <div className="admin-finance-table-wrap">
        <table>
          <thead>
            <tr>
              {columnNames.map((column, index) => (
                <th key={`${column}-${index}`}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="admin-finance-empty" colSpan={columnNames.length}>
                  Loading records...
                </td>
              </tr>
            ) : rows.length ? (
              rows.map(renderRow)
            ) : (
              <tr>
                <td className="admin-finance-empty" colSpan={columnNames.length}>
                  No records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="admin-finance-pagination">
        <span>
          Page {page} of {pages}
        </span>
        <div>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= pages || loading}
            onClick={() => setPage((value) => Math.min(pages, value + 1))}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminFinance;
