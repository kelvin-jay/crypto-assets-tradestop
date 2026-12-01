import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './FundsDepositRequest.css';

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
const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const FundsDepositRequest = () => {
  const [currency, setCurrency] = useState('BTC');
  const [network, setNetwork] = useState('Bitcoin');
  const [amount, setAmount] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [deposits, setDeposits] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/api/funds/deposits', { headers: authHeaders() }),
      apiRequest('/api/funds/accounts', { headers: authHeaders() }),
    ])
      .then(([depositData, accountData]) => {
        if (!active) return;
        setDeposits(depositData.deposits || []);
        setAccounts(accountData.accounts || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load deposits.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      const { deposit } = await apiRequest('/api/funds/deposits', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(amount), currency, network, transactionReference }),
      });
      setDeposits((current) => [deposit, ...current]);
      setAmount('');
      setTransactionReference('');
      setMessage('Deposit submitted for verification. Funds are not credited until approved.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit deposit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="funds-deposit-request">
      <div className="funds-deposit-heading">
        <div>
          <span>Account funding</span>
          <h2>Record an on-chain deposit</h2>
        </div>
      </div>
      <p className="funds-deposit-notice">
        Submit the transaction reference for review. The platform does not credit funds based on
        this form; an administrator must verify the transfer.
      </p>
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
          <input
            value={network}
            onChange={(event) => setNetwork(event.target.value)}
            required
            maxLength={40}
          />
        </label>
        <label>
          Amount
          <input
            type="number"
            min="0.00000001"
            step="any"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </label>
        <label>
          Transaction reference
          <input
            value={transactionReference}
            onChange={(event) => setTransactionReference(event.target.value)}
            required
            maxLength={200}
          />
        </label>
        {error && (
          <p className="funds-deposit-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="funds-deposit-success" role="status">
            {message}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Submitting...' : 'Submit for review'}
        </button>
      </form>
      <div className="funds-deposit-history">
        <h3>Deposit requests</h3>
        {loading ? (
          <p>Loading deposit history...</p>
        ) : deposits.length === 0 ? (
          <p>No deposit requests yet.</p>
        ) : (
          <div className="funds-deposit-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Network</th>
                  <th>Reference</th>
                  <th>Status</th>
                  <th>Review note</th>
                </tr>
              </thead>
              <tbody>
                {deposits.map((deposit) => (
                  <tr key={deposit._id}>
                    <td>{new Date(deposit.createdAt).toLocaleString()}</td>
                    <td>
                      {deposit.amount} {deposit.currency}
                    </td>
                    <td>{deposit.network}</td>
                    <td>{deposit.transactionReference}</td>
                    <td>{deposit.status}</td>
                    <td>{deposit.reviewNote || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="funds-deposit-balances">
        <h3>Available crypto balances</h3>
        {accounts.length ? (
          accounts.map((account) => (
            <span key={account._id}>
              {account.currency}: {account.availableBalance} available
            </span>
          ))
        ) : (
          <p>Balances are created after an approved deposit.</p>
        )}
      </div>
    </section>
  );
};

export default FundsDepositRequest;
