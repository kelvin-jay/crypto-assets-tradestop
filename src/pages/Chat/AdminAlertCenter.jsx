import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminAlertCenter.css';

const authOptions = () => ({
  headers: {
    Authorization: `Bearer ${getStoredAuthToken()}`,
    'Content-Type': 'application/json',
  },
});

const decodeVapidKey = (key) => {
  const padded = `${key}${'='.repeat((4 - (key.length % 4)) % 4)}`;
  const binary = window.atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const playAlertTone = (context) => {
  const now = context.currentTime;
  [880, 1174].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = now + index * 0.16;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.21);
  });
};

const formatAlertTime = (date) => {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? ''
    : parsed.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
};

export default function AdminAlertCenter({ theme = 'light' }) {
  const [alerts, setAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seenIds = useRef(new Set());
  const hasLoaded = useRef(false);
  const audioContext = useRef(null);

  const playTone = useCallback(() => {
    try {
      if (localStorage.getItem('admin-alert-tone-enabled') !== 'true') return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioContext.current) audioContext.current = new AudioContextClass();
      if (audioContext.current.state === 'suspended') void audioContext.current.resume();
      playAlertTone(audioContext.current);
    } catch (toneError) {
      console.error('Unable to play admin alert tone:', toneError);
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      const data = await apiRequest('/api/admin/alerts?limit=30', authOptions());
      const incoming = Array.isArray(data.alerts) ? data.alerts : [];
      if (hasLoaded.current) {
        const fresh = incoming.filter((alert) => !seenIds.current.has(String(alert._id)));
        if (fresh.length) {
          setToast(fresh[0]);
          playTone();
        }
      }
      incoming.forEach((alert) => seenIds.current.add(String(alert._id)));
      hasLoaded.current = true;
      setAlerts(incoming);
      setUnreadCount(Number(data.unreadCount) || 0);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Unable to load alerts.');
    }
  }, [playTone]);

  useEffect(() => {
    setPushSupported(
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
    loadAlerts();
    const poll = window.setInterval(loadAlerts, 12000);
    return () => {
      window.clearInterval(poll);
      if (audioContext.current) void audioContext.current.close();
    };
  }, [loadAlerts]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 6500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    const checkSubscription = async () => {
      if (!('serviceWorker' in navigator)) return;
      try {
        const registration = await navigator.serviceWorker.getRegistration('/admin-push-sw.js');
        const subscription = await registration?.pushManager.getSubscription();
        if (active) setPushEnabled(Boolean(subscription));
      } catch (subscriptionError) {
        console.error('Unable to inspect browser push subscription:', subscriptionError);
      }
    };
    checkSubscription();
    return () => {
      active = false;
    };
  }, []);

  const enableAlerts = async () => {
    setBusy(true);
    setError('');
    try {
      try {
        localStorage.setItem('admin-alert-tone-enabled', 'true');
      } catch {
        // Audio can still be enabled for this page session.
      }
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        if (!audioContext.current) audioContext.current = new AudioContextClass();
        await audioContext.current.resume();
        playAlertTone(audioContext.current);
      }

      if (pushSupported && window.Notification && Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('Allow browser notifications to receive alerts while the page is in the background.');
      } else if (pushSupported && window.Notification && Notification.permission === 'denied') {
        throw new Error('Notifications are blocked in browser settings. Allow them for this site and try again.');
      }

      const config = await apiRequest('/api/admin/alerts/push-config', authOptions());
      setPushConfigured(Boolean(config.configured && config.publicKey));
      if (!config.configured || !config.publicKey) {
        setError(
          'Sound and in-page alerts are enabled. Background Web Push (not Firebase) needs VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT on the backend (Render in production).'
        );
        return;
      }
      if (!pushSupported) {
        setError('This browser does not support web push. In-page alerts and sound remain enabled.');
        return;
      }

      const registration = await navigator.serviceWorker.register('/admin-push-sw.js');
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(config.publicKey),
      });
      await apiRequest('/api/admin/alerts/push-subscriptions', {
        ...authOptions(),
        method: 'POST',
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      setPushEnabled(true);
      setError('');
    } catch (enableError) {
      setError(enableError.message || 'Unable to enable browser alerts.');
    } finally {
      setBusy(false);
    }
  };

  const disablePush = async () => {
    setBusy(true);
    setError('');
    try {
      const registration = await navigator.serviceWorker.getRegistration('/admin-push-sw.js');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await apiRequest('/api/admin/alerts/push-subscriptions', {
          ...authOptions(),
          method: 'DELETE',
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setPushEnabled(false);
    } catch (disableError) {
      setError(disableError.message || 'Unable to disable browser push.');
    } finally {
      setBusy(false);
    }
  };

  const markRead = async (alert) => {
    try {
      await apiRequest('/api/admin/alerts/read', {
        ...authOptions(),
        method: 'PATCH',
        body: JSON.stringify({ alertIds: [alert._id] }),
      });
      setAlerts((current) => current.map((item) =>
        item._id === alert._id ? { ...item, read: true } : item
      ));
      setUnreadCount((count) => Math.max(0, count - (alert.read ? 0 : 1)));
    } catch (readError) {
      setError(readError.message || 'Unable to mark the alert as read.');
    }
  };

  return (
    <div className={`admin-alert-center ${theme}`}>
      <button
        className="admin-alert-trigger"
        type="button"
        aria-label={`Admin alerts${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">♢</span>
        {unreadCount > 0 && <b>{unreadCount > 99 ? '99+' : unreadCount}</b>}
      </button>
      {open && (
        <section className="admin-alert-popover" aria-label="Admin alerts">
          <div className="admin-alert-heading">
            <div><strong>Alerts</strong><small>{unreadCount} unread</small></div>
            <button type="button" onClick={() => void loadAlerts()} aria-label="Refresh alerts">↻</button>
          </div>
          <div className="admin-alert-settings">
            <button type="button" onClick={pushEnabled ? disablePush : enableAlerts} disabled={busy}>
              {busy ? 'Enabling…' : pushEnabled ? 'Disable push' : 'Enable sound & push'}
            </button>
            <span>{pushEnabled ? 'Background push on' : pushConfigured ? 'Push available' : 'In-page alerts on'}</span>
          </div>
          {error && <p className="admin-alert-error" role="status">{error}</p>}
          <div className="admin-alert-list">
            {alerts.length === 0 ? (
              <p className="admin-alert-empty">No alerts yet.</p>
            ) : alerts.map((alert) => (
              <article className={`admin-alert-item${alert.read ? '' : ' unread'}`} key={alert._id}>
                <div className="admin-alert-item-heading">
                  <strong>{alert.title}</strong>
                  <time>{formatAlertTime(alert.createdAt)}</time>
                </div>
                <p>{alert.message}</p>
                {!alert.read && (
                  <button type="button" onClick={() => void markRead(alert)}>Mark read</button>
                )}
              </article>
            ))}
          </div>
          <p className="admin-alert-footnote">
            Background alerts use standard browser Web Push, not Firebase. They require HTTPS,
            browser permission, and VAPID keys configured on the backend.
          </p>
        </section>
      )}
      {toast && (
        <div className="admin-alert-toast" role="status">
          <button type="button" aria-label="Dismiss alert" onClick={() => setToast(null)}>×</button>
          <strong>{toast.title}</strong>
          <p>{toast.message}</p>
        </div>
      )}
    </div>
  );
}
