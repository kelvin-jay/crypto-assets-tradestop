import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaArrowRight, FaCheckCircle, FaClock, FaWallet } from 'react-icons/fa';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminUpgradePayments.css';

const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const currencyNetworks = {
  BTC: ['Bitcoin'],
  ETH: ['Ethereum'],
  USDT: ['Ethereum', 'TRON', 'Polygon'],
  USDC: ['Ethereum', 'Solana'],
  SOL: ['Solana'],
};

const statusLabels = {
  awaiting_instructions: 'Needs instructions',
  awaiting_payment: 'Awaiting payment',
  payment_reported: 'Payment reported',
  confirmed: 'Confirmed',
  rejected: 'Needs attention',
};

const formatUsd = (amount) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);

const AdminUpgradePayments = () => {
  const [requests, setRequests] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadRequests = useCallback(async () => {
    const data = await apiRequest('/api/admin/upgrade-payments', { headers: authHeaders() });
    const nextRequests = data.requests || [];
    setRequests(nextRequests);
    setDrafts(
      Object.fromEntries(
        nextRequests.map((request) => {
          const currency = request.paymentCurrency || request.requestedCurrency || 'BTC';
          return [
            request._id,
            {
              currency,
              network: request.paymentNetwork || currencyNetworks[currency]?.[0] || '',
              walletAddress: request.walletAddress || '',
            },
          ];
        })
      )
    );
    setError('');
  }, []);

  useEffect(() => {
    loadRequests()
      .catch((requestError) => setError(requestError.message || 'Unable to load upgrade payments.'))
      .finally(() => setLoading(false));
  }, [loadRequests]);

  const refresh = async () => {
    setLoading(true);
    try {
      await loadRequests();
    } catch (requestError) {
      setError(requestError.message || 'Unable to refresh upgrade payments.');
    } finally {
      setLoading(false);
    }
  };

  const updateDraft = (id, field, value) => {
    setDrafts((current) => ({
      ...current,
      [id]: {
        ...current[id],
        [field]: value,
        ...(field === 'currency'
          ? { network: currencyNetworks[value]?.[0] || '', walletAddress: '' }
          : field === 'network'
            ? { walletAddress: '' }
            : {}),
      },
    }));
  };

  const saveInstructions = async (request) => {
    const draft = drafts[request._id];
    if (!draft?.currency || !draft.network || draft.walletAddress.trim().length < 16) {
      setError('Choose a currency and network, then enter a valid wallet address.');
      return;
    }
    setSavingId(request._id);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/upgrade-payments/${request._id}/instructions`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: draft.currency,
          network: draft.network,
          walletAddress: draft.walletAddress.trim(),
        }),
      });
      setNotice(`Payment instructions saved for ${request.userEmail}.`);
      await loadRequests();
    } catch (requestError) {
      setError(requestError.message || 'Unable to save payment instructions.');
    } finally {
      setSavingId('');
    }
  };

  const decideRequest = async (request, status) => {
    const message =
      status === 'rejected'
        ? window.prompt('Enter the reason the reported payment needs attention:')
        : 'Payment verified by Support.';
    if (message === null) return;
    if (status === 'rejected' && !message.trim()) {
      setError('Enter a reason before returning a payment for attention.');
      return;
    }
    const confirmation =
      status === 'confirmed'
        ? `Confirm that the on-chain payment for ${request.userEmail} was independently verified?`
        : `Return the reported payment for ${request.userEmail} for further attention?`;
    if (!window.confirm(confirmation)) return;

    setSavingId(request._id);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/upgrade-payments/${request._id}/decision`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, message }),
      });
      setNotice(
        status === 'confirmed'
          ? `${request.planName} upgrade confirmed for ${request.userEmail}.`
          : `Payment for ${request.userEmail} was returned for attention.`
      );
      await loadRequests();
    } catch (requestError) {
      setError(requestError.message || 'Unable to update the upgrade request.');
    } finally {
      setSavingId('');
    }
  };

  const counts = useMemo(
    () => ({
      all: requests.length,
      inProgress: requests.filter((request) =>
        ['awaiting_instructions', 'awaiting_payment'].includes(request.status)
      ).length,
      reported: requests.filter((request) => request.status === 'payment_reported').length,
      confirmed: requests.filter((request) => request.status === 'confirmed').length,
    }),
    [requests]
  );
  const filteredRequests = requests.filter(
    (request) => filter === 'all' || request.status === filter
  );

  return (
    <div className="admin-upgrade-payments">
      <header className="admin-upgrade-header">
        <div>
          <span>ACCOUNT SERVICES</span>
          <h2>Upgrade payments</h2>
          <p>Assign verified payment instructions and review user-reported transfers.</p>
        </div>
        <button type="button" onClick={refresh} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <div className="admin-upgrade-summary">
        <article><span>Total requests</span><strong>{counts.all}</strong></article>
        <article><span>Payment setup</span><strong>{counts.inProgress}</strong></article>
        <article><span>Reported for review</span><strong>{counts.reported}</strong></article>
        <article><span>Confirmed</span><strong>{counts.confirmed}</strong></article>
      </div>

      {error && <div className="admin-upgrade-alert error" role="alert">{error}</div>}
      {notice && <div className="admin-upgrade-alert success" role="status">{notice}</div>}

      <div className="admin-upgrade-filter">
        <label htmlFor="upgrade-payment-filter">Filter requests</label>
        <select
          id="upgrade-payment-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All requests</option>
          <option value="awaiting_instructions">Needs instructions</option>
          <option value="awaiting_payment">Awaiting payment</option>
          <option value="payment_reported">Payment reported</option>
          <option value="confirmed">Confirmed</option>
          <option value="rejected">Needs attention</option>
        </select>
      </div>

      {loading ? (
        <div className="admin-upgrade-empty" role="status">Loading upgrade requests…</div>
      ) : filteredRequests.length === 0 ? (
        <div className="admin-upgrade-empty">
          <FaWallet aria-hidden="true" />
          <strong>No upgrade payment requests</strong>
          <span>New account upgrade requests will appear here.</span>
        </div>
      ) : (
        <div className="admin-upgrade-list">
          {filteredRequests.map((request) => {
            const draft = drafts[request._id] || {
              currency: request.requestedCurrency || 'BTC',
              network: currencyNetworks[request.requestedCurrency]?.[0] || '',
              walletAddress: '',
            };
            const networks = currencyNetworks[draft.currency] || [];
            return (
              <article className="admin-upgrade-card" key={request._id}>
                <header className="admin-upgrade-card-header">
                  <div>
                    <span className="admin-upgrade-card-kicker">
                      REQUEST {String(request._id).slice(-8).toUpperCase()}
                    </span>
                    <h3>{request.userName || request.userEmail}</h3>
                    <p>{request.userEmail} · {request.planName} · {formatUsd(request.amountUsd)}</p>
                  </div>
                  <span className={`admin-upgrade-status ${request.status}`}>
                    {statusLabels[request.status] || request.status}
                  </span>
                </header>

                <div className="admin-upgrade-request-meta">
                  <span><small>Requested currency</small><strong>{request.requestedCurrency}</strong></span>
                  <span><small>Assigned currency</small><strong>{request.paymentCurrency || 'Not assigned'}</strong></span>
                  <span><small>Account tier</small><strong>{request.accountPlan || 'Starter'}</strong></span>
                  <span><small>Submitted</small><strong>{new Date(request.createdAt).toLocaleString()}</strong></span>
                </div>

                {['awaiting_instructions', 'awaiting_payment'].includes(request.status) && (
                  <div className="admin-upgrade-instructions">
                    <p className="admin-upgrade-instructions-note">
                      Confirm the asset, network, and receiving address from a trusted source before saving. Changing the asset or network clears the draft address.
                    </p>
                    <div className="admin-upgrade-form-row">
                      <label>
                        Payment currency
                        <select
                          value={draft.currency}
                          onChange={(event) => updateDraft(request._id, 'currency', event.target.value)}
                        >
                          {Object.keys(currencyNetworks).map((currency) => (
                            <option value={currency} key={currency}>{currency}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Network
                        <select
                          value={draft.network}
                          onChange={(event) => updateDraft(request._id, 'network', event.target.value)}
                        >
                          {networks.map((network) => (
                            <option value={network} key={network}>{network}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="admin-upgrade-wallet-field">
                      Receiving wallet address
                      <textarea
                        rows={2}
                        maxLength={200}
                        value={draft.walletAddress}
                        onChange={(event) => updateDraft(request._id, 'walletAddress', event.target.value)}
                        placeholder="Paste the verified receiving address"
                      />
                    </label>
                    <button
                      type="button"
                      className="admin-upgrade-save"
                      disabled={savingId === request._id}
                      onClick={() => saveInstructions(request)}
                    >
                      {savingId === request._id ? 'Saving…' : 'Save payment instructions'}
                      {savingId !== request._id && <FaArrowRight aria-hidden="true" />}
                    </button>
                  </div>
                )}

                {request.status === 'payment_reported' && (
                  <div className="admin-upgrade-review">
                    <div className="admin-upgrade-reported-note">
                      <FaClock aria-hidden="true" />
                      <span>
                        <strong>User reports payment sent</strong>
                        <small>
                          {request.paymentCurrency} · {request.paymentNetwork} · {request.walletAddress}
                        </small>
                        {request.paymentReportedAt && (
                          <small>Reported {new Date(request.paymentReportedAt).toLocaleString()}</small>
                        )}
                      </span>
                    </div>
                    <p>Verify the transaction independently before confirming. Confirming activates the selected account tier.</p>
                    <div className="admin-upgrade-review-actions">
                      <button
                        type="button"
                        className="confirm"
                        disabled={savingId === request._id}
                        onClick={() => decideRequest(request, 'confirmed')}
                      >
                        {savingId === request._id ? 'Reviewing…' : 'Confirm verified payment'}
                      </button>
                      <button
                        type="button"
                        className="reject"
                        disabled={savingId === request._id}
                        onClick={() => decideRequest(request, 'rejected')}
                      >
                        Return for attention
                      </button>
                    </div>
                  </div>
                )}

                {request.status === 'rejected' && request.adminMessage && (
                  <p className="admin-upgrade-admin-message">{request.adminMessage}</p>
                )}
                {request.status === 'confirmed' && (
                  <div className="admin-upgrade-confirmed"><FaCheckCircle aria-hidden="true" /> Upgrade confirmed</div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminUpgradePayments;
