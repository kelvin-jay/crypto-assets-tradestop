import { useEffect, useMemo, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminCopyTrading.css';

const adminRequest = async (path, options = {}) =>
  apiRequest(`/api/admin/copy-trading${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getStoredAuthToken()}`,
      ...(options.headers || {}),
    },
  });

const money = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  });

const statusClass = (status) => String(status || 'pending').toLowerCase();

export default function AdminCopyTrading() {
  const [activeView, setActiveView] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [overview, setOverview] = useState({});
  const [traders, setTraders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [trades, setTrades] = useState([]);
  const [search, setSearch] = useState('');
  const [requestFilter, setRequestFilter] = useState('all');
  const [tradeFilter, setTradeFilter] = useState('all');
  const [traderFormOpen, setTraderFormOpen] = useState(false);
  const [traderForm, setTraderForm] = useState({
    userId: '',
    displayName: '',
    bio: '',
    avatarUrl: '',
    specialties: '',
    riskLevel: 'medium',
    verified: false,
    published: true,
  });
  const [tradeFormOpen, setTradeFormOpen] = useState(false);
  const [tradeForm, setTradeForm] = useState({
    relationshipId: '',
    symbol: 'BTCUSD',
    direction: 'buy',
    entryPrice: '',
    quantity: '',
    simulatedAllocation: '',
    administrativeNote: '',
    openedAt: '',
  });
  const [closeTrade, setCloseTrade] = useState(null);
  const [closeForm, setCloseForm] = useState({
    closingPrice: '',
    closingNote: '',
    outcome: 'won',
    simulatedPnl: '',
    closedAt: '',
  });

  const reload = async () => {
    setLoading(true);
    setError('');
    try {
      const [performance, traderList, requestList, tradeList] = await Promise.all([
        adminRequest('/performance'),
        adminRequest('/traders'),
        adminRequest('/requests'),
        adminRequest('/trades'),
      ]);
      setOverview(performance.overview || {});
      setTraders(traderList.traders || []);
      setRequests(requestList.requests || []);
      setTrades(tradeList.trades || []);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load copy-trading management data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
  }, []);

  const filteredTraders = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return traders;
    return traders.filter((trader) =>
      `${trader.displayName || trader.user?.name || ''} ${trader.bio || ''} ${(trader.specialties || []).join(' ')}`
        .toLowerCase()
        .includes(needle)
    );
  }, [traders, search]);

  const filteredRequests = useMemo(() => {
    if (requestFilter === 'all') return requests;
    if (requestFilter === 'approved') {
      return requests.filter((request) => ['approved', 'active', 'paused'].includes(request.status));
    }
    return requests.filter((request) => request.status === requestFilter);
  }, [requests, requestFilter]);

  const filteredTrades = useMemo(() => {
    if (tradeFilter === 'all') return trades;
    return trades.filter((trade) => trade.status === tradeFilter);
  }, [trades, tradeFilter]);

  const submitTrader = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await adminRequest('/traders', {
        method: 'POST',
        body: JSON.stringify({
          ...traderForm,
          specialties: traderForm.specialties
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        }),
      });
      setNotice('Trader profile published successfully.');
      setTraderFormOpen(false);
      setTraderForm({
        userId: '',
        displayName: '',
        bio: '',
        avatarUrl: '',
        specialties: '',
        riskLevel: 'medium',
        verified: false,
        published: true,
      });
      await reload();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save trader profile.');
    } finally {
      setLoading(false);
    }
  };

  const updateTrader = async (profileId, updates) => {
    if (!profileId) {
      setError('This trader has no profile yet. Create a profile before publishing it.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await adminRequest(`/traders/${profileId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setNotice('Trader profile updated.');
      await reload();
    } catch (updateError) {
      setError(updateError.message || 'Unable to update trader profile.');
    } finally {
      setLoading(false);
    }
  };

  const deleteTrader = async (profileId) => {
    if (!profileId || !window.confirm('Delete this trader profile?')) return;
    setLoading(true);
    setError('');
    try {
      await adminRequest(`/traders/${profileId}`, { method: 'DELETE' });
      setNotice('Trader profile deleted.');
      await reload();
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete trader profile.');
    } finally {
      setLoading(false);
    }
  };

  const decideRequest = async (requestId, decision) => {
    if (!window.confirm(`${decision === 'approve' ? 'Approve' : 'Reject'} this copy-trading request?`)) return;
    setLoading(true);
    setError('');
    try {
      await adminRequest(`/requests/${requestId}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, adminNote: '' }),
      });
      setNotice(`Copy-trading request ${decision === 'approve' ? 'approved' : 'rejected'}.`);
      await reload();
    } catch (decisionError) {
      setError(decisionError.message || 'Unable to review copy-trading request.');
    } finally {
      setLoading(false);
    }
  };

  const stopRequest = async (requestId) => {
    if (!window.confirm('Stop this copy-trading connection?')) return;
    setLoading(true);
    setError('');
    try {
      await adminRequest(`/requests/${requestId}/stop`, {
        method: 'PATCH',
        body: JSON.stringify({ adminNote: 'Stopped by administrator.' }),
      });
      setNotice('Copy-trading connection stopped.');
      await reload();
    } catch (stopError) {
      setError(stopError.message || 'Unable to stop copy-trading connection.');
    } finally {
      setLoading(false);
    }
  };

  const submitTrade = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await adminRequest('/trades', {
        method: 'POST',
        body: JSON.stringify({
          ...tradeForm,
          entryPrice: Number(tradeForm.entryPrice),
          quantity: Number(tradeForm.quantity),
          simulatedAllocation: tradeForm.simulatedAllocation
            ? Number(tradeForm.simulatedAllocation)
            : undefined,
        }),
      });
      setNotice('Simulated copy trade created. No real position or wallet balance was changed.');
      setTradeFormOpen(false);
      await reload();
    } catch (tradeError) {
      setError(tradeError.message || 'Unable to create simulated copy trade.');
    } finally {
      setLoading(false);
    }
  };

  const closeSimulatedTrade = async (event) => {
    event.preventDefault();
    if (!closeTrade) return;
    setLoading(true);
    setError('');
    try {
      await adminRequest(`/trades/${closeTrade._id}/close`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...closeForm,
          closingPrice: Number(closeForm.closingPrice),
          simulatedPnl:
            closeForm.simulatedPnl === '' ? undefined : Number(closeForm.simulatedPnl),
        }),
      });
      setNotice('Simulated trade completed and performance statistics updated.');
      setCloseTrade(null);
      await reload();
    } catch (closeError) {
      setError(closeError.message || 'Unable to close simulated trade.');
    } finally {
      setLoading(false);
    }
  };

  const cards = [
    ['Published traders', overview.publishedTraders, 'fas fa-user-check'],
    ['Pending requests', overview.pendingRequests, 'fas fa-hourglass-half'],
    ['Approved connections', overview.approvedConnections, 'fas fa-link'],
    ['Rejected requests', overview.rejectedRequests, 'fas fa-ban'],
    ['Open simulated trades', overview.openSimulatedTrades, 'fas fa-chart-line'],
    ['Completed trades', overview.completedSimulatedTrades, 'fas fa-check-circle'],
  ];

  const activeConnections = requests.filter((request) =>
    ['approved', 'active', 'paused'].includes(request.status)
  );

  return (
    <div className="admin-copy-trading">
      <div className="admin-copy-heading">
        <div>
          <p>Simulated paper-trading control center</p>
          <h2>Copy Trading Management</h2>
        </div>
        <button type="button" className="admin-copy-primary" onClick={() => setTraderFormOpen(true)}>
          <i className="fas fa-plus" /> Create Trader
        </button>
      </div>

      {notice && <div className="admin-copy-notice" role="status">{notice}</div>}
      {error && <div className="admin-copy-error" role="alert">{error}</div>}
      {loading && <div className="admin-copy-loading">Updating copy-trading data...</div>}

      <nav className="admin-copy-tabs" aria-label="Copy trading sections">
        {[
          ['overview', 'Overview'],
          ['traders', 'Trader Management'],
          ['requests', 'Copy Requests'],
          ['connections', 'Active Connections'],
          ['trades', 'Simulated Trades'],
          ['completed', 'Completed Trades'],
          ['performance', 'Performance'],
        ].map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={activeView === key ? 'active' : ''}
            onClick={() => setActiveView(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {activeView === 'overview' && (
        <section className="admin-copy-overview">
          <div className="admin-copy-stat-grid">
            {cards.map(([label, value, icon]) => (
              <article className="admin-copy-stat" key={label}>
                <i className={icon} />
                <span>{label}</span>
                <strong>{Number.isFinite(Number(value)) ? Number(value) : 0}</strong>
              </article>
            ))}
          </div>
          <div className="admin-copy-performance-summary">
            <div>
              <span>Simulated wins</span>
              <strong className="win">{Number(overview.simulatedWins || 0)}</strong>
            </div>
            <div>
              <span>Simulated losses</span>
              <strong className="loss">{Number(overview.simulatedLosses || 0)}</strong>
            </div>
            <div>
              <span>Overall simulated performance</span>
              <strong className={Number(overview.overallSimulatedPerformance || 0) >= 0 ? 'win' : 'loss'}>
                {money(overview.overallSimulatedPerformance)}
              </strong>
            </div>
          </div>
        </section>
      )}

      {activeView === 'traders' && (
        <section className="admin-copy-panel">
          <div className="admin-copy-toolbar">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search trader name or strategy" />
          </div>
          <div className="admin-copy-table-wrap">
            <table className="admin-copy-table">
              <thead><tr><th>Trader</th><th>Specialties</th><th>Risk</th><th>Verified</th><th>Published</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredTraders.map((trader) => {
                  const profileId = trader._id ? String(trader._id) : '';
                  return (
                    <tr key={profileId || String(trader.user?._id || trader.user)}>
                      <td>
                        <strong>{trader.displayName || trader.user?.name || 'Trader'}</strong>
                        <small>{trader.user?.email || 'User profile'}</small>
                      </td>
                      <td>{(trader.specialties || []).join(', ') || 'Strategy profile available'}</td>
                      <td><span className={`admin-copy-risk ${trader.riskLevel || 'medium'}`}>{trader.riskLevel || 'medium'}</span></td>
                      <td>{trader.verified ? 'Verified' : 'Not verified'}</td>
                      <td><span className={`admin-copy-status ${trader.published ? 'active' : 'stopped'}`}>{trader.published ? 'Published' : 'Unpublished'}</span></td>
                      <td className="admin-copy-actions">
                        <button type="button" onClick={() => updateTrader(profileId, { published: !trader.published })}>{trader.published ? 'Unpublish' : 'Publish'}</button>
                        <button type="button" className="danger" onClick={() => deleteTrader(profileId)} disabled={!profileId}>Delete</button>
                      </td>
                    </tr>
                  );
                })}
                {!filteredTraders.length && <tr><td colSpan="6" className="admin-copy-empty">No trader profiles match this search.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(activeView === 'requests' || activeView === 'connections') && (
        <section className="admin-copy-panel">
          {activeView === 'requests' && (
            <div className="admin-copy-toolbar">
              <select value={requestFilter} onChange={(event) => setRequestFilter(event.target.value)}>
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved / active</option>
                <option value="rejected">Rejected</option>
                <option value="stopped">Stopped</option>
              </select>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search user or trader" />
            </div>
          )}
          <div className="admin-copy-table-wrap">
            <table className="admin-copy-table">
              <thead><tr><th>User</th><th>Trader</th><th>Allocation</th><th>Status</th><th>Requested</th><th>Actions</th></tr></thead>
              <tbody>
                {(activeView === 'connections'
                  ? activeConnections
                  : filteredRequests.filter((request) => {
                      const needle = search.trim().toLowerCase();
                      return !needle || `${request.follower?.name || ''} ${request.trader?.name || ''}`.toLowerCase().includes(needle);
                    })
                ).map((request) => (
                  <tr key={String(request._id)}>
                    <td><strong>{request.follower?.name || 'User'}</strong><small>{request.follower?.email || ''}</small></td>
                    <td>{request.trader?.name || 'Trader'}</td>
                    <td>{money(request.amountPerTrade)}</td>
                    <td><span className={`admin-copy-status ${statusClass(request.status)}`}>{request.status}</span></td>
                    <td>{request.requestedAt ? new Date(request.requestedAt).toLocaleString() : 'Recent request'}</td>
                    <td className="admin-copy-actions">
                      {request.status === 'pending' && (
                        <>
                          <button type="button" onClick={() => decideRequest(request._id, 'approve')}>Approve</button>
                          <button type="button" className="danger" onClick={() => decideRequest(request._id, 'reject')}>Reject</button>
                        </>
                      )}
                      {['approved', 'active', 'paused'].includes(request.status) && (
                        <button type="button" className="danger" onClick={() => stopRequest(request._id)}>Stop</button>
                      )}
                    </td>
                  </tr>
                ))}
                {((activeView === 'connections' ? activeConnections : filteredRequests).length === 0) && (
                  <tr><td colSpan="6" className="admin-copy-empty">No copy-trading records match this view.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(activeView === 'trades' || activeView === 'completed') && (
        <section className="admin-copy-panel">
          <div className="admin-copy-toolbar">
            {activeView === 'trades' && (
              <>
                <select value={tradeFilter} onChange={(event) => setTradeFilter(event.target.value)}>
                  <option value="all">All trade statuses</option>
                  <option value="open">Open</option>
                  <option value="completed">Completed</option>
                </select>
                <button type="button" className="admin-copy-primary" onClick={() => setTradeFormOpen(true)}>
                  <i className="fas fa-plus" /> Create Simulated Trade
                </button>
              </>
            )}
          </div>
          <div className="admin-copy-table-wrap">
            <table className="admin-copy-table">
              <thead><tr><th>Follower</th><th>Trader</th><th>Symbol</th><th>Direction</th><th>Entry</th><th>Allocation</th><th>Outcome</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {(activeView === 'completed'
                  ? trades.filter((trade) => trade.status === 'completed')
                  : filteredTrades
                ).map((trade) => (
                  <tr key={String(trade._id)}>
                    <td>{trade.follower?.name || 'Follower'}</td>
                    <td>{trade.trader?.name || 'Trader'}</td>
                    <td><strong>{trade.symbol}</strong></td>
                    <td>{trade.direction}</td>
                    <td>{money(trade.entryPrice)}</td>
                    <td>{money(trade.simulatedAllocation)}</td>
                    <td><span className={`admin-copy-status ${trade.outcome === 'won' ? 'win' : trade.outcome === 'lost' ? 'loss' : 'pending'}`}>{trade.outcome}</span></td>
                    <td><span className={`admin-copy-status ${statusClass(trade.status)}`}>{trade.status}</span></td>
                    <td className="admin-copy-actions">
                      {trade.status === 'open' && (
                        <button type="button" onClick={() => setCloseTrade(trade)}>Close</button>
                      )}
                    </td>
                  </tr>
                ))}
                {trades.filter((trade) => activeView !== 'completed' || trade.status === 'completed').length === 0 && (
                  <tr><td colSpan="9" className="admin-copy-empty">No simulated copy trades are available.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeView === 'performance' && (
        <section className="admin-copy-panel admin-copy-performance">
          <h3>Simulated performance statistics</h3>
          <p>These figures come only from manually administered SimulatedCopyTrade records.</p>
          <div className="admin-copy-performance-summary">
            <div><span>Simulated wins</span><strong className="win">{overview.simulatedWins || 0}</strong></div>
            <div><span>Simulated losses</span><strong className="loss">{overview.simulatedLosses || 0}</strong></div>
            <div><span>Overall simulated P/L</span><strong className={Number(overview.overallSimulatedPerformance || 0) >= 0 ? 'win' : 'loss'}>{money(overview.overallSimulatedPerformance)}</strong></div>
          </div>
        </section>
      )}

      {traderFormOpen && (
        <div className="admin-copy-modal-backdrop" role="presentation">
          <form className="admin-copy-modal" onSubmit={submitTrader}>
            <h3>Create Trader Profile</h3>
            <label>Trader user ID<input value={traderForm.userId} onChange={(event) => setTraderForm({ ...traderForm, userId: event.target.value })} required /></label>
            <label>Trader name<input value={traderForm.displayName} onChange={(event) => setTraderForm({ ...traderForm, displayName: event.target.value })} required /></label>
            <label>Biography<textarea value={traderForm.bio} onChange={(event) => setTraderForm({ ...traderForm, bio: event.target.value })} /></label>
            <label>Profile image URL<input value={traderForm.avatarUrl} onChange={(event) => setTraderForm({ ...traderForm, avatarUrl: event.target.value })} placeholder="https://..." /></label>
            <label>Specialties<input value={traderForm.specialties} onChange={(event) => setTraderForm({ ...traderForm, specialties: event.target.value })} placeholder="Forex, Crypto, Gold" /></label>
            <label>Risk level<select value={traderForm.riskLevel} onChange={(event) => setTraderForm({ ...traderForm, riskLevel: event.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
            <label className="admin-copy-check"><input type="checkbox" checked={traderForm.verified} onChange={(event) => setTraderForm({ ...traderForm, verified: event.target.checked })} /> Verified</label>
            <label className="admin-copy-check"><input type="checkbox" checked={traderForm.published} onChange={(event) => setTraderForm({ ...traderForm, published: event.target.checked })} /> Published</label>
            <div className="admin-copy-modal-actions"><button type="button" onClick={() => setTraderFormOpen(false)}>Cancel</button><button type="submit" className="admin-copy-primary">Save Profile</button></div>
          </form>
        </div>
      )}

      {tradeFormOpen && (
        <div className="admin-copy-modal-backdrop" role="presentation">
          <form className="admin-copy-modal" onSubmit={submitTrade}>
            <h3>Create Simulated Copy Trade</h3>
            <p className="admin-copy-modal-note">This does not execute a real order or change wallet balances.</p>
            <label>Approved connection ID<input value={tradeForm.relationshipId} onChange={(event) => setTradeForm({ ...tradeForm, relationshipId: event.target.value })} required /></label>
            <label>Trading pair<input value={tradeForm.symbol} onChange={(event) => setTradeForm({ ...tradeForm, symbol: event.target.value })} required /></label>
            <label>Direction<select value={tradeForm.direction} onChange={(event) => setTradeForm({ ...tradeForm, direction: event.target.value })}><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
            <label>Entry price<input type="number" min="0.00000001" step="any" value={tradeForm.entryPrice} onChange={(event) => setTradeForm({ ...tradeForm, entryPrice: event.target.value })} required /></label>
            <label>Quantity<input type="number" min="0.00000001" step="any" value={tradeForm.quantity} onChange={(event) => setTradeForm({ ...tradeForm, quantity: event.target.value })} required /></label>
            <label>Simulated allocation (optional)<input type="number" min="50" max="100000" step="0.01" value={tradeForm.simulatedAllocation} onChange={(event) => setTradeForm({ ...tradeForm, simulatedAllocation: event.target.value })} /></label>
            <label>Administrative note<textarea value={tradeForm.administrativeNote} onChange={(event) => setTradeForm({ ...tradeForm, administrativeNote: event.target.value })} /></label>
            <div className="admin-copy-modal-actions"><button type="button" onClick={() => setTradeFormOpen(false)}>Cancel</button><button type="submit" className="admin-copy-primary">Create Trade</button></div>
          </form>
        </div>
      )}

      {closeTrade && (
        <div className="admin-copy-modal-backdrop" role="presentation">
          <form className="admin-copy-modal" onSubmit={closeSimulatedTrade}>
            <h3>Close Simulated Trade</h3>
            <p className="admin-copy-modal-note">{closeTrade.symbol} · {closeTrade.direction} · {closeTrade.quantity} units</p>
            <label>Closing price<input type="number" min="0.00000001" step="any" value={closeForm.closingPrice} onChange={(event) => setCloseForm({ ...closeForm, closingPrice: event.target.value })} required /></label>
            <label>Outcome<select value={closeForm.outcome} onChange={(event) => setCloseForm({ ...closeForm, outcome: event.target.value })}><option value="won">Won</option><option value="lost">Lost</option></select></label>
            <label>Simulated P/L (optional)<input type="number" step="0.01" value={closeForm.simulatedPnl} onChange={(event) => setCloseForm({ ...closeForm, simulatedPnl: event.target.value })} /></label>
            <label>Closing note<textarea value={closeForm.closingNote} onChange={(event) => setCloseForm({ ...closeForm, closingNote: event.target.value })} /></label>
            <div className="admin-copy-modal-actions"><button type="button" onClick={() => setCloseTrade(null)}>Cancel</button><button type="submit" className="admin-copy-primary">Complete Trade</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
