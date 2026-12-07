import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminSettings.css';

const booleanFields = [
  ['tradingEnabled', 'Trading enabled'],
  ['newPositionsEnabled', 'New positions enabled'],
  ['positionClosingEnabled', 'Position closing enabled'],
  ['maintenanceMode', 'Maintenance mode'],
];
const numberFields = [
  ['defaultLeverage', 'Default leverage', 1, 100, 1],
  ['maxLeverage', 'Maximum leverage', 1, 100, 1],
  ['minimumOrderUsd', 'Minimum order (USD)', 0, 10000000, 'any'],
  ['maximumOrderUsd', 'Maximum order (USD)', 0.01, 1000000000, 'any'],
  ['tradingFeeRate', 'Trading fee rate', 0, 0.05, 'any'],
];

const AdminSettings = () => {
  const [settings, setSettings] = useState(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiRequest('/api/admin/settings/trading', {
      headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
    })
      .then((data) => {
        setSettings(data.settings);
        setVersion(data.version);
      })
      .catch((requestError) => setError(requestError.message || 'Unable to load settings.'))
      .finally(() => setLoading(false));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    if (!window.confirm('Apply these trading settings to the internal simulated trading engine?')) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const data = await apiRequest('/api/admin/settings/trading', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${getStoredAuthToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(settings),
      });
      setSettings(data.settings);
      setVersion(data.version);
      setMessage('Settings saved and audit-logged.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="admin-settings">
        <p>Loading settings...</p>
      </div>
    );
  if (!settings)
    return (
      <div className="admin-settings">
        <p role="alert">{error || 'Settings unavailable.'}</p>
      </div>
    );

  return (
    <div className="admin-settings">
      <p className="admin-settings-eyebrow">Platform controls · Version {version}</p>
      <h2>Trading settings</h2>
      <p className="admin-settings-note">
        Applies to simulated trading only. Every saved change is recorded in the audit log.
      </p>
      <form onSubmit={save}>
        <section>
          <h3>Trading status</h3>
          <div className="admin-settings-toggles">
            {booleanFields.map(([key, label]) => (
              <label key={key}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, [key]: event.target.checked }))
                  }
                />
              </label>
            ))}
          </div>
        </section>
        <section>
          <h3>Limits and fees</h3>
          <div className="admin-settings-fields">
            {numberFields.map(([key, label, min, max, step]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={step}
                  value={settings[key]}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, [key]: Number(event.target.value) }))
                  }
                />
              </label>
            ))}
          </div>
        </section>
        {error && (
          <p className="admin-settings-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="admin-settings-success" role="status">
            {message}
          </p>
        )}
        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save trading settings'}
        </button>
      </form>
    </div>
  );
};

export default AdminSettings;
