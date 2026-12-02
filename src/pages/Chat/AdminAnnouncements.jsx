import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminAnnouncements.css';

const headers = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const AdminAnnouncements = () => {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({
    title: '',
    message: '',
    type: 'global',
    priority: 'normal',
    targetAudience: 'all',
    startsAt: '',
    expiresAt: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/admin/announcements?page=1&limit=50', {
        headers: headers(),
      });
      setRows(data.announcements || []);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (event) => {
    event.preventDefault();
    if (!window.confirm('Publish this announcement to its selected audience?')) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await apiRequest('/api/admin/announcements', {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          startsAt: form.startsAt || undefined,
          expiresAt: form.expiresAt || undefined,
        }),
      });
      setForm({
        title: '',
        message: '',
        type: 'global',
        priority: 'normal',
        targetAudience: 'all',
        startsAt: '',
        expiresAt: '',
      });
      setMessage('Announcement created and audited.');
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Unable to create announcement.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (announcement) => {
    if (
      !window.confirm(`${announcement.active ? 'Deactivate' : 'Activate'} “${announcement.title}”?`)
    )
      return;
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/admin/announcements/${announcement._id}`, {
        method: 'PATCH',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !announcement.active }),
      });
      setMessage(`Announcement ${announcement.active ? 'deactivated' : 'activated'}.`);
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Unable to update announcement.');
    }
  };

  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="admin-announcements">
      <p className="admin-announcements-eyebrow">Communications</p>
      <h2>Announcements</h2>
      <form className="admin-announcement-form" onSubmit={create}>
        <label>
          Title
          <input
            value={form.title}
            onChange={(event) => setField('title', event.target.value)}
            maxLength={160}
            required
          />
        </label>
        <label>
          Message
          <textarea
            value={form.message}
            onChange={(event) => setField('message', event.target.value)}
            maxLength={4000}
            rows={4}
            required
          />
        </label>
        <label>
          Type
          <select value={form.type} onChange={(event) => setField('type', event.target.value)}>
            <option value="global">Global</option>
            <option value="trading">Trading</option>
            <option value="maintenance">Maintenance</option>
            <option value="account">Account</option>
            <option value="withdrawal">Withdrawal</option>
          </select>
        </label>
        <label>
          Priority
          <select
            value={form.priority}
            onChange={(event) => setField('priority', event.target.value)}
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </label>
        <label>
          Audience
          <select
            value={form.targetAudience}
            onChange={(event) => setField('targetAudience', event.target.value)}
          >
            <option value="all">All</option>
            <option value="users">Users</option>
            <option value="admins">Admins</option>
          </select>
        </label>
        <label>
          Starts
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(event) => setField('startsAt', event.target.value)}
          />
        </label>
        <label>
          Expires
          <input
            type="datetime-local"
            value={form.expiresAt}
            onChange={(event) => setField('expiresAt', event.target.value)}
          />
        </label>
        {error && (
          <p className="admin-announcement-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="admin-announcement-success" role="status">
            {message}
          </p>
        )}
        <button type="submit" disabled={saving}>
          {saving ? 'Publishing...' : 'Publish announcement'}
        </button>
      </form>
      <section className="admin-announcement-list">
        <div className="admin-announcement-list-head">
          <h3>Recent announcements</h3>
          <button type="button" onClick={load} disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
        {loading ? (
          <p>Loading announcements...</p>
        ) : !rows.length ? (
          <p>No announcements yet.</p>
        ) : (
          rows.map((row) => (
            <article key={row._id}>
              <div>
                <strong>{row.title}</strong>
                <span>
                  {row.type} · {row.priority} · audience: {row.targetAudience} · starts{' '}
                  {new Date(row.startsAt).toLocaleString()}
                </span>
                <p>{row.message}</p>
              </div>
              <button
                type="button"
                className={row.active ? 'secondary' : ''}
                onClick={() => toggleActive(row)}
              >
                {row.active ? 'Deactivate' : 'Activate'}
              </button>
            </article>
          ))
        )}
      </section>
    </div>
  );
};

export default AdminAnnouncements;
