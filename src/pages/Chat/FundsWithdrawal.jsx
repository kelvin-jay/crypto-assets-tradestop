import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './FundsWithdrawal.css';

const currencies = [
  'BTC',
  'ETH',
  'USDT',
  'LTC',
  'BNB',
  'SOL',
  'ADA',
  'TRX',
  'DOGE',
  'MATIC',
  'SHIB',
  'XRP',
];
const networks = {
  BTC: ['Bitcoin'],
  ETH: ['Ethereum'],
  USDT: ['ERC20', 'TRC20', 'BEP20'],
  LTC: ['Litecoin'],
  BNB: ['BEP20'],
  SOL: ['Solana'],
  ADA: ['Cardano'],
  TRX: ['TRON'],
  DOGE: ['Dogecoin'],
  MATIC: ['Polygon'],
  SHIB: ['ERC20'],
  XRP: ['XRP Ledger'],
};
const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const FundsWithdrawal = () => {
  const navigate = useNavigate();
  const [currency, setCurrency] = useState('BTC');
  const [network, setNetwork] = useState(networks.BTC[0]);
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [authorizationCode, setAuthorizationCode] = useState('');
  const [withdrawals, setWithdrawals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [withdrawalData, accountData] = await Promise.all([
        apiRequest('/api/funds/withdrawals', { headers: authHeaders() }),
        apiRequest('/api/funds/accounts', { headers: authHeaders() }),
      ]);
      setWithdrawals(withdrawalData.withdrawals || []);
      setAccounts(accountData.accounts || []);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load withdrawal data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    setNetwork(networks[currency][0]);
  }, [currency]);

  const account = accounts.find((item) => item.currency === currency);
  const balance = Number(account?.availableBalance || 0);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      await apiRequest('/api/funds/withdrawals', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(amount),
          currency,
          network,
          destination,
          twoFactorCode,
        }),
      });
      setAmount('');
      setDestination('');
      setTwoFactorCode('');
      setMessage('Withdrawal submitted. Funds are reserved until review is complete.');
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit withdrawal.');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyAuthorization = async (withdrawal) => {
    setVerifying(true);
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/funds/withdrawals/${withdrawal._id}/authorization/verify`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: authorizationCode }),
      });
      setAuthorizationCode('');
      setMessage('Authorization verified. Your request is awaiting administrator review.');
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Authorization could not be verified.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <main className="funds-withdrawal-page">
      <header>
        <button type="button" onClick={() => navigate('/dashboard')}>
          Back to Dashboard
        </button>
        <div>
          <p>Account funds</p>
          <h1>Withdraw crypto</h1>
        </div>
      </header>
      <section className="funds-withdrawal-form-section">
        <form onSubmit={submit}>
          <label>
            Asset
            <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {currencies.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            Network
            <select value={network} onChange={(event) => setNetwork(event.target.value)}>
              {networks[currency].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <div className="funds-withdrawal-balance">
            <span>Available balance</span>
            <strong>
              {balance} {currency}
            </strong>
          </div>
          <label>
            Amount
            <input
              type="number"
              min="0.00000001"
              step="any"
              max={balance}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </label>
          <label>
            Destination address
            <input
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              maxLength={300}
              required
            />
          </label>
          <label>
            Authenticator code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={twoFactorCode}
              onChange={(event) =>
                setTwoFactorCode(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
              required
            />
          </label>
          <p className="funds-withdrawal-security">
            The server validates 2FA, checks the Mongo balance, and reserves the requested funds
            before review.
          </p>
          {error && (
            <p className="funds-withdrawal-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="funds-withdrawal-success" role="status">
              {message}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting || Number(amount) <= 0 || Number(amount) > balance}
          >
            {submitting ? 'Submitting...' : 'Request withdrawal'}
          </button>
        </form>
      </section>

      <section className="funds-withdrawal-history">
        <div className="funds-withdrawal-section-head">
          <h2>Withdrawal activity</h2>
          <button type="button" onClick={load} disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
        {loading ? (
          <p>Loading withdrawal history...</p>
        ) : withdrawals.length === 0 ? (
          <p>No withdrawal requests.</p>
        ) : (
          withdrawals.map((withdrawal) => (
            <article className="funds-withdrawal-row" key={withdrawal._id}>
              <div className="funds-withdrawal-row-main">
                <strong>
                  {withdrawal.amount} {withdrawal.currency}
                </strong>
                <span>
                  {withdrawal.network} ·{' '}
                  {new Date(withdrawal.requestedAt || withdrawal.createdAt).toLocaleString()}
                </span>
              </div>
              <span className={`funds-withdrawal-status ${withdrawal.status}`}>
                {withdrawal.status.replaceAll('_', ' ')}
              </span>
              {withdrawal.status === 'authorization_required' &&
                withdrawal.authorizationStatus === 'pending' && (
                  <div className="funds-withdrawal-auth">
                    <strong>Authorization required</strong>
                    <p>
                      Contact Support for your 8-digit authorization code. It is never shown in this
                      dashboard.
                    </p>
                    <button type="button" onClick={() => navigate('/dashboard')}>
                      Contact Support
                    </button>
                    <label>
                      8-digit code
                      <input
                        inputMode="numeric"
                        maxLength={8}
                        value={authorizationCode}
                        onChange={(event) =>
                          setAuthorizationCode(event.target.value.replace(/\D/g, '').slice(0, 8))
                        }
                      />
                    </label>
                    <button
                      type="button"
                      disabled={verifying || authorizationCode.length !== 8}
                      onClick={() => verifyAuthorization(withdrawal)}
                    >
                      {verifying ? 'Verifying...' : 'Verify code'}
                    </button>
                  </div>
                )}
            </article>
          ))
        )}
      </section>
    </main>
  );
};

export default FundsWithdrawal;
