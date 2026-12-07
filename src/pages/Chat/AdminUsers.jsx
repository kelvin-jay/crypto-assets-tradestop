import { useDeferredValue, useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import { tradingAccountLabel } from '../../lib/tradingLabels';
import './AdminUsers.css';
import UserBalanceEditor from './UserBalanceEditor';

const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });
const formatCurrency = (value, currency = 'USD') => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Unavailable';
  const maximumFractionDigits = currency === 'USD' ? 2 : 8;
  return `${currency} ${amount.toLocaleString(undefined, { maximumFractionDigits })}`;
};
const formatDashboardMetric = (metrics, prefix) =>
  formatCurrency(metrics?.[`${prefix}USD`] ?? 0, 'USD');
const formatTransactionTotals = (totals) => {
  const values = Object.entries(totals || {});
  if (!values.length) return 'No approved records';
  return values
    .map(([currency, summary]) => {
      const count = Number(summary.count || 0);
      return `${formatCurrency(summary.total, currency)} · ${count} approved`;
    })
    .join(' · ');
};

const AdminUsers = () => {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [traderProfileForm, setTraderProfileForm] = useState({
    displayName: '',
    bio: '',
    avatarUrl: '',
    specialties: '',
    riskLevel: 'medium',
    verified: false,
  });
  const [transactions, setTransactions] = useState([]);
  const [adminNote, setAdminNote] = useState('');
  const [notification, setNotification] = useState({ title: '', message: '', type: 'account' });
  const [editingBalanceUser, setEditingBalanceUser] = useState(null);
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({
      page: String(page),
      limit: '25',
      search: deferredSearch,
    });
    if (status !== 'all') params.set('status', status);

    apiRequest(`/api/admin/users?${params}`, { headers: authHeaders() })
      .then((data) => {
        if (!active) return;
        setUsers(data.users || []);
        setPages(data.pages || 1);
        setTotal(data.total || 0);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Could not load users.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [deferredSearch, page, refreshKey, status]);

  const openUser = async (userId) => {
    setSelectedUserId(userId);
    setDetail(null);
    setDetailLoading(true);
    setDetailError('');
    setTransactions([]);
    setAdminNote('');
    try {
      const data = await apiRequest(`/api/admin/users/${userId}`, { headers: authHeaders() });
      setDetail(data);
      setProfile({ name: data.user.name || '', phone: data.user.phone || '' });
      setTraderProfileForm({
        displayName: data.traderProfile?.displayName || data.user.name || '',
        bio: data.traderProfile?.bio || '',
        avatarUrl: data.traderProfile?.avatarUrl || '',
        specialties: (data.traderProfile?.specialties || []).join(', '),
        riskLevel: data.traderProfile?.riskLevel || 'medium',
        verified: Boolean(data.traderProfile?.verified),
      });
      const [txData, noteData] = await Promise.all([
        apiRequest(`/api/admin/users/${userId}/transactions`, { headers: authHeaders() }),
        apiRequest(`/api/admin/users/${userId}/note`, { headers: authHeaders() }),
      ]);
      setTransactions(txData.transactions || []);
      setAdminNote(noteData.note || '');
    } catch (requestError) {
      setDetailError(requestError.message || 'Could not load user details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const updateControl = async (field, value, confirmation) => {
    if (!window.confirm(confirmation)) return;
    setSaving(true);
    setMessage('');
    try {
      const data = await apiRequest(`/api/admin/users/${selectedUserId}/control`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      setDetail((current) => ({
        ...current,
        user: { ...current.user, ...data.user },
      }));
      setMessage('Account controls updated and recorded.');
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Could not update account controls.');
    } finally {
      setSaving(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const data = await apiRequest(`/api/admin/users/${selectedUserId}/profile`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      setDetail((current) => ({ ...current, user: { ...current.user, ...data.user } }));
      setMessage('Profile updated and recorded.');
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const saveTraderProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const data = await apiRequest(`/api/admin/users/${selectedUserId}/trader-profile`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...traderProfileForm,
          specialties: traderProfileForm.specialties
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        }),
      });
      setDetail((current) => ({ ...current, traderProfile: data.traderProfile }));
      setMessage('Trader profile saved.');
    } catch (requestError) {
      setMessage(requestError.message || 'Could not save trader profile.');
    } finally {
      setSaving(false);
    }
  };

  const saveNote = async () => {
    setSaving(true);
    try {
      await apiRequest(`/api/admin/users/${selectedUserId}/note`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: adminNote }),
      });
      setMessage('Admin note saved.');
    } catch (requestError) {
      setMessage(requestError.message || 'Could not save admin note.');
    } finally {
      setSaving(false);
    }
  };

  const sendNotification = async () => {
    if (!notification.title.trim() || !notification.message.trim()) {
      setMessage('Enter a notification title and message.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/admin/users/${selectedUserId}/notification`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(notification),
      });
      setNotification({ title: '', message: '', type: 'account' });
      setMessage('Notification sent to the user.');
    } catch (requestError) {
      setMessage(requestError.message || 'Could not send notification.');
    } finally {
      setSaving(false);
    }
  };

  const deleteUser = async () => {
    if (!window.confirm(`Permanently delete ${accountUser.email}? This removes the account and its support/funds records.`)) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/users/${selectedUserId}`, { method: 'DELETE', headers: authHeaders() });
      setSelectedUserId('');
      setDetail(null);
      setMessage('User deleted.');
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setMessage(requestError.message || 'Could not delete user.');
    } finally {
      setSaving(false);
    }
  };

  const changeRole = (nextRole) => {
    const roleLabel =
      nextRole === 'admin' ? 'grant administrator access' : `set role to ${nextRole}`;
    updateControl('role', nextRole, `Confirm: ${roleLabel} for ${detail.user.email}?`);
  };

  const account = detail?.account;
  const accountUser = detail?.user;
  const pageActiveCount = users.filter((user) => user.status === 'active').length;
  const pageRestrictedCount = users.filter((user) =>
    ['suspended', 'locked'].includes(user.status)
  ).length;
  const financialSummary = detail?.financialSummary;
  const dashboardMetrics = accountUser?.adminMetrics || {};

  return (
    <div className="admin-users">
      <div className="admin-users-heading">
        <div>
          <p className="admin-users-eyebrow">Account operations</p>
          <h2>Users</h2>
          <p>Review account activity, financial performance, and access controls.</p>
        </div>
        <button
          className="admin-users-refresh"
          type="button"
          onClick={() => setRefreshKey((current) => current + 1)}
          disabled={loading}
        >
          <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-rotate'}`} aria-hidden="true" />
          {loading ? 'Refreshing' : 'Refresh'}
        </button>
      </div>

      <div className="admin-users-summary" aria-label="User list summary">
        <article>
          <span>Matching accounts</span>
          <strong>{total.toLocaleString()}</strong>
          <small>Based on the current search and filter</small>
        </article>
        <article>
          <span>Active on this page</span>
          <strong>{pageActiveCount.toLocaleString()}</strong>
          <small>Accounts currently enabled</small>
        </article>
        <article>
          <span>Restricted on this page</span>
          <strong>{pageRestrictedCount.toLocaleString()}</strong>
          <small>Suspended or locked accounts</small>
        </article>
        <article>
          <span>Current page</span>
          <strong>{page} <small>of {pages}</small></strong>
          <small>25 accounts per page</small>
        </article>
      </div>

      <div className="admin-users-toolbar">
        <label className="admin-users-search">
          <i className="fas fa-search" aria-hidden="true" />
          <input
            aria-label="Search users"
            placeholder="Search name, email, or user ID"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <select
          aria-label="Filter by account status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="locked">Locked</option>
        </select>
      </div>

      {error && (
        <div className="admin-users-error" role="alert">
          {error}
        </div>
      )}

      <div className="admin-users-table-wrap">
        <table className="admin-users-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Status</th>
              <th>Trading</th>
              <th>Withdrawals</th>
              <th>Account balance</th>
              <th>Registered</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {!loading && users.length === 0 && (
              <tr>
                <td className="admin-users-empty" colSpan={8}>
                  No matching users.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td className="admin-users-empty" colSpan={8}>
                  Loading users...
                </td>
              </tr>
            )}
            {users.map((user) => (
              <tr key={user.uid}>
                <td data-label="User">
                  <strong>{user.name || 'Unnamed account'}</strong>
                  <span>{user.email}</span>
                  <small title={user.uid}>{user.uid}</small>
                </td>
                <td data-label="Role">{user.role}</td>
                <td data-label="Status">
                  <span className={`admin-user-status ${user.status}`}>{user.status}</span>
                </td>
                <td data-label="Trading">{user.tradingDisabled ? 'Disabled' : 'Enabled'}</td>
                <td data-label="Withdrawals">{user.withdrawalsDisabled ? 'Disabled' : 'Enabled'}</td>
                <td data-label="Trading account">
                  {user.account
                    ? `${user.account.currency} ${Number(user.account.balance).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                    : 'No account'}
                </td>
                <td data-label="Registered">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '-'}</td>
                <td data-label="Actions">
                  <button
                    type="button"
                    className="admin-user-detail-button"
                    onClick={() => openUser(user.uid)}
                  >
                    Details
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="admin-users-pagination">
        <span>
          Showing {users.length} of {total.toLocaleString()} matching accounts
        </span>
        <div>
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1 || loading}
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(pages, current + 1))}
            disabled={page >= pages || loading}
          >
            Next
          </button>
        </div>
      </div>

      {selectedUserId && (
        <div
          className="admin-user-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedUserId('');
          }}
        >
          <section
            className="admin-user-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-user-modal-title"
          >
            <div className="admin-user-modal-header">
              <h2 id="admin-user-modal-title">User details</h2>
              <button
                type="button"
                aria-label="Close user details"
                onClick={() => setSelectedUserId('')}
              >
                Close
              </button>
            </div>
            {detailLoading && <p>Loading account details...</p>}
            {detailError && (
              <div className="admin-users-error" role="alert">
                {detailError}
              </div>
            )}
            {accountUser && (
              <>
                <div className="admin-user-identity">
                  <div className="admin-user-identity-avatar" aria-hidden="true">
                    {(accountUser.name || accountUser.email || 'U').trim().charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <span>Account overview</span>
                    <strong>{accountUser.name || 'Unnamed account'}</strong>
                    <small>{accountUser.email} · {accountUser.role}</small>
                  </div>
                  <span className={`admin-user-status ${accountUser.status}`}>{accountUser.status}</span>
                </div>

                <div className="admin-user-detail-grid">
                  <div>
                    <span>Name</span>
                    <strong>{accountUser.name || '-'}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{accountUser.email}</strong>
                  </div>
                  <div>
                    <span>User ID</span>
                    <strong>{accountUser.uid}</strong>
                  </div>
                  <div>
                    <span>Registered</span>
                    <strong>
                      {accountUser.createdAt
                        ? new Date(accountUser.createdAt).toLocaleString()
                        : '-'}
                    </strong>
                  </div>
                  <div>
                    <span>Last login</span>
                    <strong>
                      {accountUser.lastLoginAt
                        ? new Date(accountUser.lastLoginAt).toLocaleString()
                        : 'Not recorded'}
                    </strong>
                  </div>
                  <div>
                    <span>KYC</span>
                    <strong>{detail.kyc?.status || 'Not submitted'}</strong>
                  </div>
                </div>

                <section className="admin-user-financial-section">
                  <div className="admin-user-section-heading">
                    <div>
                      <h3>Dashboard figures</h3>
                      <p>Admin-managed values currently reflected in the user's dashboard.</p>
                    </div>
                    <button
                      type="button"
                      className="admin-user-edit-metrics"
                      onClick={() => setEditingBalanceUser(accountUser)}
                      disabled={saving}
                    >
                      Edit dashboard figures
                    </button>
                  </div>
                  <div className="admin-user-financial-grid">
                    <article>
                      <span>Total deposits</span>
                      <strong>{formatDashboardMetric(dashboardMetrics, 'totalDeposit')}</strong>
                      <small>Approved records: {formatTransactionTotals(financialSummary?.deposits)}</small>
                    </article>
                    <article>
                      <span>Total withdrawals</span>
                      <strong>{formatDashboardMetric(dashboardMetrics, 'totalWithdrawal')}</strong>
                      <small>Approved records: {formatTransactionTotals(financialSummary?.withdrawals)}</small>
                    </article>
                    <article>
                      <span>Profit return</span>
                      <strong>{formatDashboardMetric(dashboardMetrics, 'profit')}</strong>
                      <small>Admin-managed dashboard figure</small>
                    </article>
                    <article>
                      <span>Bonus</span>
                      <strong>{formatDashboardMetric(dashboardMetrics, 'bonus')}</strong>
                      <small>Admin-managed dashboard figure</small>
                    </article>
                  </div>
                </section>

                <section className="admin-user-financial-section">
                  <div className="admin-user-section-heading">
                    <div>
                      <h3>Trading performance</h3>
                      <p>
                        Position-based P/L in {financialSummary?.tradingCurrency || account?.currency || 'USD'} ·
                        {' '}calculated from stored market quotes
                        {financialSummary?.asOf
                          ? ` · Summary generated ${new Date(financialSummary.asOf).toLocaleString()}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="admin-user-financial-grid admin-user-trading-metrics">
                    <article className={Number(financialSummary?.netPnl) >= 0 ? 'is-positive' : 'is-negative'}>
                      <span>Net trading P/L</span>
                      <strong>{formatCurrency(financialSummary?.netPnl, financialSummary?.tradingCurrency)}</strong>
                      <small>
                        {financialSummary?.unpricedOpenPositions
                          ? `Partial; ${financialSummary.unpricedOpenPositions} open position(s) have no current quote`
                          : 'Realized plus current open-position P/L'}
                      </small>
                    </article>
                    <article className={Number(financialSummary?.realizedPnl) >= 0 ? 'is-positive' : 'is-negative'}>
                      <span>Realized P/L</span>
                      <strong>{formatCurrency(financialSummary?.realizedPnl, financialSummary?.tradingCurrency)}</strong>
                      <small>Closed positions, net of recorded close fees</small>
                    </article>
                    <article className={Number(financialSummary?.unrealizedPnl) >= 0 ? 'is-positive' : 'is-negative'}>
                      <span>Open-position P/L</span>
                      <strong>{formatCurrency(financialSummary?.unrealizedPnl, financialSummary?.tradingCurrency)}</strong>
                      <small>
                        {financialSummary?.openPositions || 0} open positions
                        {financialSummary?.unpricedOpenPositions
                          ? ` · ${financialSummary.unpricedOpenPositions} quote(s) unavailable`
                          : ''}
                      </small>
                    </article>
                    <article>
                      <span>Closed positions</span>
                      <strong>{Number(financialSummary?.closedPositions || 0).toLocaleString()}</strong>
                      <small>
                        {financialSummary?.winningClosedPositions || 0} profitable ·{' '}
                        {financialSummary?.losingClosedPositions || 0} loss-making
                      </small>
                    </article>
                  </div>
                </section>

                <section className="admin-user-account-section">
                  <h3>Trading account</h3>
                  {account ? (
                    <div className="admin-user-detail-grid">
                      <div>
                        <span>Balance</span>
                        <strong>
                          {account.currency}{' '}
                          {Number(account.balance).toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}
                        </strong>
                      </div>
                      <div>
                        <span>Reserved margin</span>
                        <strong>
                          {account.currency}{' '}
                          {Number(account.reservedMargin || 0).toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}
                        </strong>
                      </div>
                      <div>
                        <span>Trading account P/L</span>
                        <strong>
                          {account.currency}{' '}
                          {Number(account.realizedPnl || 0).toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}
                        </strong>
                        <small>Account-level P/L before recorded close fees</small>
                      </div>
                      <div>
                        <span>Type / status</span>
                        <strong>
                          {tradingAccountLabel(account.accountType)} / {account.status}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <p>No trading account created.</p>
                  )}
                </section>

                <section className="admin-user-account-section">
                  <h3>Funds balances</h3>
                  <div className="admin-user-detail-grid">
                    {(detail.fundsAccounts || []).map((fund) => (
                      <div key={fund._id}>
                        <span>{fund.currency}</span>
                        <strong>{Number(fund.availableBalance || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong>
                      </div>
                    ))}
                    {!detail.fundsAccounts?.length && <p>No crypto funds accounts yet.</p>}
                  </div>
                  <button type="button" onClick={() => setEditingBalanceUser(accountUser)}>Manage balances</button>
                </section>

                <section className="admin-user-account-actions">
                  <button type="button" onClick={() => setEditingBalanceUser(accountUser)} disabled={saving}>
                    Edit balances & account metrics
                  </button>
                  <button type="button" onClick={deleteUser} disabled={saving}>
                    Delete user
                  </button>
                </section>

                <form className="admin-user-profile-form" onSubmit={saveProfile}>
                  <h3>Profile</h3>
                  <label>
                    Name
                    <input
                      value={profile.name}
                      onChange={(event) =>
                        setProfile((current) => ({ ...current, name: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      value={profile.phone}
                      onChange={(event) =>
                        setProfile((current) => ({ ...current, phone: event.target.value }))
                      }
                    />
                  </label>
                  <button type="submit" disabled={saving}>
                    Save profile
                  </button>
                </form>

                {accountUser.role === 'trader' && (
                  <form className="admin-user-profile-form admin-trader-profile-form" onSubmit={saveTraderProfile}>
                    <h3>Public trader profile</h3>
                    <p>These details appear on the copy-trading directory and profile page.</p>
                    <label>
                      Trader display name
                      <input
                        value={traderProfileForm.displayName}
                        maxLength={80}
                        onChange={(event) => setTraderProfileForm((current) => ({ ...current, displayName: event.target.value }))}
                        required
                      />
                    </label>
                    <label>
                      Profile photo URL (HTTPS)
                      <input
                        type="url"
                        value={traderProfileForm.avatarUrl}
                        maxLength={500}
                        onChange={(event) => setTraderProfileForm((current) => ({ ...current, avatarUrl: event.target.value }))}
                        placeholder="https://example.com/trader-photo.jpg"
                      />
                    </label>
                    {traderProfileForm.avatarUrl && (
                      <img
                        className="admin-trader-avatar-preview"
                        src={traderProfileForm.avatarUrl}
                        alt="Trader profile preview"
                      />
                    )}
                    <label>
                      Bio
                      <textarea
                        value={traderProfileForm.bio}
                        maxLength={1000}
                        rows={3}
                        onChange={(event) => setTraderProfileForm((current) => ({ ...current, bio: event.target.value }))}
                      />
                    </label>
                    <label>
                      Specialties (comma-separated)
                      <input
                        value={traderProfileForm.specialties}
                        maxLength={500}
                        onChange={(event) => setTraderProfileForm((current) => ({ ...current, specialties: event.target.value }))}
                        placeholder="Swing Trading, Risk Control"
                      />
                    </label>
                    <label>
                      Risk level
                      <select
                        value={traderProfileForm.riskLevel}
                        onChange={(event) => setTraderProfileForm((current) => ({ ...current, riskLevel: event.target.value }))}
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </label>
                    <label className="admin-trader-verified-control">
                      <input
                        type="checkbox"
                        checked={traderProfileForm.verified}
                        onChange={(event) => setTraderProfileForm((current) => ({ ...current, verified: event.target.checked }))}
                      />
                      Mark profile as verified
                    </label>
                    <button type="submit" disabled={saving}>
                      {saving ? 'Saving…' : 'Save trader profile'}
                    </button>
                  </form>
                )}

                <section className="admin-user-controls">
                  <h3>Account controls</h3>
                  <label>
                    Status
                    <select
                      value={accountUser.status}
                      disabled={saving}
                      onChange={(event) =>
                        updateControl(
                          'status',
                          event.target.value,
                          `Change ${accountUser.email} status to ${event.target.value}?`
                        )
                      }
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="locked">Locked</option>
                    </select>
                  </label>
                  <label>
                    Role
                    <select
                      value={accountUser.role}
                      disabled={saving}
                      onChange={(event) => changeRole(event.target.value)}
                    >
                      <option value="user">User</option>
                      <option value="support">Support</option>
                      <option value="trader">Trader</option>
                      <option value="admin">Admin</option>
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(accountUser.tradingDisabled)}
                      disabled={saving}
                      onChange={(event) =>
                        updateControl(
                          'tradingDisabled',
                          event.target.checked,
                          `${event.target.checked ? 'Disable' : 'Enable'} trading for ${accountUser.email}?`
                        )
                      }
                    />{' '}
                    Trading disabled
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(accountUser.withdrawalsDisabled)}
                      disabled={saving}
                      onChange={(event) =>
                        updateControl(
                          'withdrawalsDisabled',
                          event.target.checked,
                          `${event.target.checked ? 'Disable' : 'Enable'} withdrawals for ${accountUser.email}?`
                        )
                      }
                    />{' '}
                    Withdrawals disabled
                  </label>
                </section>

                <section className="admin-user-tools">
                  <div>
                    <h3>Admin note</h3>
                    <textarea value={adminNote} onChange={(event) => setAdminNote(event.target.value)} maxLength={5000} rows={4} placeholder="Internal note about this user" />
                    <button type="button" onClick={saveNote} disabled={saving}>Save note</button>
                  </div>
                  <div>
                    <h3>Send notification</h3>
                    <input value={notification.title} onChange={(event) => setNotification((v) => ({ ...v, title: event.target.value }))} placeholder="Notification title" maxLength={120} />
                    <textarea value={notification.message} onChange={(event) => setNotification((v) => ({ ...v, message: event.target.value }))} rows={3} placeholder="Message shown to the user" maxLength={2000} />
                    <select value={notification.type} onChange={(event) => setNotification((v) => ({ ...v, type: event.target.value }))}>
                      <option value="account">Account</option><option value="trading">Trading</option><option value="deposit">Deposit</option><option value="withdrawal">Withdrawal</option><option value="kyc">KYC</option><option value="support">Support</option><option value="system">System</option>
                    </select>
                    <button type="button" onClick={sendNotification} disabled={saving}>Send notification</button>
                  </div>
                </section>

                <section className="admin-user-transactions">
                  <h3>Recent ledger activity</h3>
                  {transactions.length ? transactions.slice(0, 20).map((tx) => (
                    <div key={tx._id}>
                      <strong>{tx.type}</strong> · {tx.currency} {Number(tx.amount || 0).toLocaleString()} · {tx.description || tx.referenceType}
                      <small>{tx.createdAt ? new Date(tx.createdAt).toLocaleString() : ''}</small>
                    </div>
                  )) : <p>No ledger activity recorded.</p>}
                </section>

                <section className="admin-user-activity">
                  <h3>Recent positions and orders</h3>
                  <div className="admin-user-activity-columns">
                    <div>
                      <h4>Positions</h4>
                      {detail.positions?.length ? (
                        detail.positions.map((position) => (
                          <p key={position._id}>
                            {position.symbol} {position.side} · {position.status} ·{' '}
                            {Number(position.quantity).toLocaleString()}
                          </p>
                        ))
                      ) : (
                        <p>No positions recorded.</p>
                      )}
                    </div>
                    <div>
                      <h4>Orders</h4>
                      {detail.orders?.length ? (
                        detail.orders.map((order) => (
                          <p key={order._id}>
                            {order.symbol} {order.side} · {order.status} ·{' '}
                            {Number(order.quantity).toLocaleString()}
                          </p>
                        ))
                      ) : (
                        <p>No orders recorded.</p>
                      )}
                    </div>
                  </div>
                </section>
                {message && (
                  <p className="admin-user-feedback" role="status">
                    {message}
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {editingBalanceUser && (
        <UserBalanceEditor
          user={editingBalanceUser}
          onClose={() => setEditingBalanceUser(null)}
          onSaved={() => {
            setEditingBalanceUser(null);
            openUser(editingBalanceUser.uid);
            setRefreshKey((current) => current + 1);
          }}
        />
      )}
    </div>
  );
};

export default AdminUsers;
