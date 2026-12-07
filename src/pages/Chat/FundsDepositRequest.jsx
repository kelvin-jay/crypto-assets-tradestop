import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './FundsDepositRequest.css';

const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const FundsDepositRequest = ({ refreshKey = 0 }) => {
  const [deposits, setDeposits] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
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
  }, [refreshKey]);

  return (
    <section className="funds-deposit-request">
      <div className="funds-deposit-heading">
        <div>
          <span>Account funding</span>
          <h2>Record an on-chain deposit</h2>
        </div>
      </div>
      <div className="funds-deposit-history">
        <h3>Deposit requests</h3>
        {error && (
          <p className="funds-deposit-error" role="alert">
            {error}
          </p>
        )}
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

FundsDepositRequest.propTypes = {
  refreshKey: PropTypes.number,
};

export default FundsDepositRequest;
