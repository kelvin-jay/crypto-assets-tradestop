import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './UserManagement.css';
import './UserBalanceEditor.css';

const currencies = ['USD', 'BTC', 'ETH', 'USDT', 'BNB', 'SOL', 'DOGE', 'LTC', 'ADA', 'TRX', 'MATIC', 'SHIB', 'XRP'];
const metricGroups = [
  {
    key: 'profit',
    label: 'Profit return',
    description: 'Admin-managed profit values shown in the account dashboard.',
    icon: 'fa-chart-line',
  },
  {
    key: 'bonus',
    label: 'Bonus',
    description: 'Account bonus values by supported currency.',
    icon: 'fa-gift',
  },
  {
    key: 'totalDeposit',
    label: 'Total deposits',
    description: 'Dashboard deposit figures. Approved deposit records remain separately reported.',
    icon: 'fa-circle-arrow-down',
  },
  {
    key: 'totalWithdrawal',
    label: 'Total withdrawals',
    description: 'Dashboard withdrawal figures. Approved withdrawal records remain separately reported.',
    icon: 'fa-circle-arrow-up',
  },
];
const headers = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

export default function UserBalanceEditor({ user, onClose, onSaved }) {
  const [balances, setBalances] = useState({});
  const [metrics, setMetrics] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    setLoading(true);
    apiRequest(`/api/admin/users/${user.uid}/balances`, { headers: headers() })
      .then((data) => {
        if (!active) return;
        setBalances(data.balances || {});
        setMetrics(data.metrics || {});
      })
      .catch((err) => active && setError(err.message || 'Unable to load balances.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [user?.uid]);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/api/admin/users/${user.uid}/balances`, {
        method: 'PATCH',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ balances, metrics }),
      });
      setMessage('Balances updated and recorded in the admin ledger.');
      onSaved?.();
      window.setTimeout(() => onClose?.(), 900);
    } catch (err) {
      setError(err.message || 'Unable to save balances.');
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;
  return (
    <div
      className="user-balance-editor-modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose?.();
      }}
    >
      <section
        className="user-balance-editor-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-balance-editor-title"
        aria-busy={loading || saving}
      >
        <header className="balance-editor-header">
          <div className="balance-editor-heading-icon" aria-hidden="true">
            <i className="fas fa-wallet" />
          </div>
          <div className="balance-editor-heading-copy">
            <span className="balance-editor-eyebrow">Account controls</span>
            <h2 id="user-balance-editor-title">Edit dashboard figures</h2>
            <p>{user.name || user.email || user.uid}</p>
          </div>
          <button
            type="button"
            className="balance-editor-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close balance editor"
          >
            <i className="fas fa-xmark" aria-hidden="true" />
          </button>
        </header>

        <div className="balance-editor-summary">
          <span><i className="fas fa-coins" aria-hidden="true" /> {currencies.length} supported assets</span>
          <span><i className="fas fa-sliders" aria-hidden="true" /> {metricGroups.length} dashboard metrics</span>
          <span><i className="fas fa-shield-halved" aria-hidden="true" /> Admin-controlled</span>
        </div>

        {loading ? (
          <div className="balance-editor-loading" role="status">
            <i className="fas fa-spinner fa-spin" aria-hidden="true" />
            <span>Loading account figures…</span>
          </div>
        ) : (
          <form className="balance-editor-form" onSubmit={save}>
            <section className="balance-editor-group">
              <div className="balance-editor-group-heading">
                <span className="balance-editor-group-icon"><i className="fas fa-wallet" aria-hidden="true" /></span>
                <div>
                  <h3>Wallet balances</h3>
                  <p>Set available balances by asset. Balance changes are recorded in the admin ledger.</p>
                </div>
              </div>
              <div className="balance-section">
                {currencies.map((currency) => {
                  const id = `balance-${currency}`;
                  return (
                    <label className="balance-row" htmlFor={id} key={currency}>
                      <span className="balance-label">{currency}</span>
                      <input
                        id={id}
                        type="number"
                        step="any"
                        min="0"
                        inputMode="decimal"
                        placeholder="0"
                        value={balances[currency] ?? ''}
                        onChange={(event) =>
                          setBalances((current) => ({ ...current, [currency]: event.target.value }))
                        }
                      />
                    </label>
                  );
                })}
              </div>
            </section>

            {metricGroups.map((group) => (
              <section key={group.key} className="balance-editor-group">
                <div className="balance-editor-group-heading">
                  <span className="balance-editor-group-icon">
                    <i className={`fas ${group.icon}`} aria-hidden="true" />
                  </span>
                  <div>
                    <h3>{group.label}</h3>
                    <p>{group.description}</p>
                  </div>
                </div>
                <div className="balance-section">
                  {currencies.map((currency) => {
                    const key = `${group.key}${currency}`;
                    return (
                      <label className="balance-row" htmlFor={key} key={key}>
                        <span className="balance-label">{currency}</span>
                        <input
                          id={key}
                          type="number"
                          step="any"
                          min="0"
                          inputMode="decimal"
                          placeholder="0"
                          value={metrics[key] ?? ''}
                          onChange={(event) =>
                            setMetrics((current) => ({ ...current, [key]: event.target.value }))
                          }
                        />
                      </label>
                    );
                  })}
                </div>
              </section>
            ))}

            {error && <div className="balance-editor-alert error" role="alert">{error}</div>}
            {message && <div className="balance-editor-alert success" role="status">{message}</div>}

            <footer className="balance-actions">
              <p>Changes apply to this account and are saved through the existing admin balance service.</p>
              <div>
                <button type="button" className="cancel" onClick={onClose} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="save" disabled={saving}>
                  {saving ? (
                    <><i className="fas fa-spinner fa-spin" aria-hidden="true" /> Saving…</>
                  ) : (
                    <><i className="fas fa-check" aria-hidden="true" /> Save changes</>
                  )}
                </button>
              </div>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}
