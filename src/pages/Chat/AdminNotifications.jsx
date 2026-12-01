import React, { useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminNotifications.css';

const notificationTypes = [
  'account',
  'trading',
  'deposit',
  'withdrawal',
  'kyc',
  'support',
  'system',
];

const AdminNotifications = () => {
  const [audience, setAudience] = useState('selected');
  const [userIds, setUserIds] = useState('');
  const [type, setType] = useState('system');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (
      !window.confirm(
        audience === 'all'
          ? 'Send this notification to every active account?'
          : 'Send this notification to the selected user IDs?'
      )
    )
      return;
    setSending(true);
    setFeedback('');
    setError('');
    const ids = userIds
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter(Boolean);
    try {
      const result = await apiRequest('/api/admin/notifications', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getStoredAuthToken()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ audience, userIds: ids, type, title, message }),
      });
      setFeedback(`Notification saved for ${result.sent} account${result.sent === 1 ? '' : 's'}.`);
      setTitle('');
      setMessage('');
      setUserIds('');
    } catch (requestError) {
      setError(requestError.message || 'Notification could not be sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="admin-notifications">
      <p className="admin-notifications-eyebrow">Communications</p>
      <h2>Notifications</h2>
      <form onSubmit={submit}>
        <label>
          Recipients
          <select value={audience} onChange={(event) => setAudience(event.target.value)}>
            <option value="selected">Selected users</option>
            <option value="all">All active accounts</option>
          </select>
        </label>
        {audience === 'selected' && (
          <label>
            User IDs
            <textarea
              value={userIds}
              onChange={(event) => setUserIds(event.target.value)}
              placeholder="Paste one or more user IDs, separated by spaces or commas"
              required
              rows={3}
            />
          </label>
        )}
        <label>
          Type
          <select value={type} onChange={(event) => setType(event.target.value)}>
            {notificationTypes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            required
          />
        </label>
        <label>
          Message
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={2000}
            required
            rows={5}
          />
        </label>
        {feedback && (
          <p className="admin-notifications-success" role="status">
            {feedback}
          </p>
        )}
        {error && (
          <p className="admin-notifications-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={sending}>
          {sending ? 'Sending...' : 'Send notification'}
        </button>
      </form>
    </div>
  );
};

export default AdminNotifications;
