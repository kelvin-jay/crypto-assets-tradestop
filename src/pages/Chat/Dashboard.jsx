import { useEffect, useMemo, useRef, useState } from 'react';
import mongoCompat from '../../lib/mongoCompat/compatApp.js';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import { tradingAccountLabel } from '../../lib/tradingLabels';
import { NavLink, useNavigate } from 'react-router-dom';
import './Dashboard.css';
import TradingViewWidget from '../Chat/TradingViewWidget';
import TradingViewTickerTape from '../../components/TradingViewTickerTape';
import Preloader from '../Home/Preloader';

const menuGroups = [
  {
    title: 'Workspace',
    items: [
      { icon: 'fa-solid fa-house', label: 'Dashboard', path: '/Dashboard' },
    ],
  },
  {
    title: 'Trading',
    items: [
      { icon: 'fas fa-shopping-cart', label: 'Purchase Trade', path: '/purchase' },
      // Keep the existing Live Trade destination and behavior unchanged.
      { icon: 'fas fa-chart-line', label: 'Live Trade', path: '/live-trade' },
      { icon: 'fas fa-history', label: 'Trade History', path: '/trade-history' },
      { icon: 'fas fa-copy', label: 'Copy Trading', path: '/copy-trading' },
    ],
  },
  {
    title: 'Funds',
    items: [
      { icon: 'fas fa-wallet', label: 'Deposit', path: '/deposit' },
      { icon: 'fas fa-arrow-right-from-bracket', label: 'Withdraw', path: '/withdraw' },
    ],
  },
  {
    title: 'Account',
    items: [
      { icon: 'fas fa-arrow-trend-up', label: 'Upgrade Account', path: '/upgrade' },
      { icon: 'fas fa-user-circle', label: 'Account', path: '/account' },
      { icon: 'fas fa-id-card', label: 'Profile', path: '/profile' },
      { icon: 'fas fa-shield-alt', label: 'KYC & Verification', path: '/kyc' },
    ],
  },
];

const supportedCoins = [
  { symbol: 'BTC', name: 'Bitcoin' },
  { symbol: 'ETH', name: 'Ethereum' },
  { symbol: 'USDT', name: 'Tether (USDT)' },
];

const PORTFOLIO_CRYPTO_ASSETS = [
  { symbol: 'BTC', name: 'Bitcoin', color: '#f7931a' },
  { symbol: 'ETH', name: 'Ethereum', color: '#8b9cff' },
  { symbol: 'USDT', name: 'Tether', color: '#26a17b' },
  { symbol: 'BNB', name: 'BNB', color: '#f0b90b' },
  { symbol: 'SOL', name: 'Solana', color: '#9945ff' },
  { symbol: 'DOGE', name: 'Dogecoin', color: '#c2a633' },
  { symbol: 'LTC', name: 'Litecoin', color: '#8d99a6' },
  { symbol: 'ADA', name: 'Cardano', color: '#3468d4' },
  { symbol: 'TRX', name: 'TRON', color: '#e84142' },
  { symbol: 'MATIC', name: 'Polygon', color: '#8247e5' },
  { symbol: 'SHIB', name: 'Shiba Inu', color: '#f05a28' },
  { symbol: 'XRP', name: 'XRP', color: '#5d6670' },
];

const ANNOUNCEMENT_EXPIRY_MS = 24 * 60 * 60 * 1000;
const ANNOUNCEMENT_PRIORITY = { low: 1, normal: 2, high: 3, urgent: 4 };
const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');

const moneyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 8,
});

const parseTimestamp = (value) => {
  if (!value && value !== 0) {
    return 0;
  }

  if (typeof value === 'number') {
    return value;
  }

  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
};

const formatMoney = (value) => moneyFormatter.format(Number(value || 0));
const formatNumber = (value) => numberFormatter.format(Number(value || 0));

const sparklinePath = (values, width = 168, height = 46) => {
  const series = values.map(Number).filter(Number.isFinite);
  if (series.length < 2) return '';
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min;
  return series
    .map((value, index) => {
      const x = (index / (series.length - 1)) * width;
      const y = range
        ? height - ((value - min) / range) * (height - 6) - 3
        : height / 2;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
};

const MiniSparkline = ({ values, label }) => {
  const path = sparklinePath(values || []);
  if (!path) return <span className="trend-history-note">Trend updates with account history</span>;
  const series = values.map(Number).filter(Number.isFinite);
  const positive = series[series.length - 1] >= series[0];
  return (
    <svg
      className={`metric-sparkline ${positive ? 'positive' : 'negative'}`}
      viewBox="0 0 168 46"
      role="img"
      aria-label={label}
    >
      <path d={path} />
    </svg>
  );
};

const AnimatedMetricValue = ({ value }) => {
  const isNumeric = typeof value === 'number' && Number.isFinite(value);
  const [displayValue, setDisplayValue] = useState(
    isNumeric ? formatMoney(value) : String(value)
  );
  const previousValue = useRef(isNumeric ? value : null);

  useEffect(() => {
    if (!isNumeric) {
      setDisplayValue(String(value));
      previousValue.current = null;
      return undefined;
    }

    const startValue = previousValue.current ?? value;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayValue(formatMoney(value));
      previousValue.current = value;
      return undefined;
    }

    const startedAt = performance.now();
    const duration = 420;
    let frameId;
    previousValue.current = value;

    const animate = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const easedProgress = 1 - (1 - progress) ** 3;
      setDisplayValue(formatMoney(startValue + (value - startValue) * easedProgress));
      if (progress < 1) frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [isNumeric, value]);

  return <strong className="terminal-metric-value">{displayValue}</strong>;
};

const normalizeTransactions = (raw) => {
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  return Object.entries(raw)
    .map(([id, tx]) => ({
      id,
      type: String(tx?.type || 'activity').toLowerCase(),
      amount: Number(tx?.amount || 0),
      symbol: tx?.symbol || 'USD',
      status: tx?.status || 'completed',
      date: tx?.date || tx?.createdAt || tx?.timestamp || null,
      createdAt: parseTimestamp(tx?.date || tx?.createdAt || tx?.timestamp),
    }))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 12);
};

const normalizeActivityStatus = (status) => {
  const normalized = String(status || '').toLowerCase();
  if (['complete', 'completed', 'filled', 'success', 'succeeded'].includes(normalized)) {
    return { className: 'completed', label: 'Completed' };
  }
  if (['failed', 'failure', 'rejected'].includes(normalized)) {
    return { className: 'failed', label: 'Failed' };
  }
  if (['reviewing', 'in_review', 'under_review'].includes(normalized)) {
    return { className: 'pending', label: 'In review' };
  }
  if (['pending', 'processing', 'created', 'queued'].includes(normalized)) {
    return { className: 'pending', label: 'Pending' };
  }
  return { className: 'pending', label: 'In progress' };
};

const formatActivityDate = (value) => {
  const timestamp = parseTimestamp(value);
  return timestamp ? new Date(timestamp).toLocaleString() : 'Date pending';
};

const normalizeAnnouncement = (raw) => {
  if (!raw) {
    return null;
  }

  if (typeof raw === 'string') {
    return {
      id: `announcement-${raw}`,
      title: 'Platform Announcement',
      message: raw,
      createdAt: Date.now(),
      priority: 'normal',
      source: 'announcement',
    };
  }

  const message = String(raw.text || raw.message || '');
  if (!message) {
    return null;
  }

  const createdAt = parseTimestamp(raw.timestamp || raw.date || raw.createdAt || Date.now());
  if (Date.now() - createdAt > ANNOUNCEMENT_EXPIRY_MS) {
    return null;
  }

  return {
    id: raw.id || `announcement-${createdAt}`,
    title: raw.title || 'Platform Announcement',
    message,
    createdAt,
    priority: raw.priority || 'normal',
    source: 'announcement',
  };
};

const normalizeUserNotifications = (raw) => {
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  return Object.entries(raw)
    .map(([id, payload]) => {
      if (typeof payload === 'string') {
        return {
          id,
          title: 'Account Update',
          message: payload,
          createdAt: Date.now(),
          type: 'account',
          source: 'legacy',
        };
      }

      return {
        id,
        title: payload?.title || payload?.from || 'Account Update',
        message: String(payload?.message || payload?.text || 'New account update available.'),
        createdAt: parseTimestamp(
          payload?.date || payload?.createdAt || payload?.timestamp || Date.now()
        ),
        type: payload?.type || 'account',
        source: 'legacy',
      };
    })
    .filter((item) => item.message)
    .sort((a, b) => b.createdAt - a.createdAt);
};

const normalizeApiAnnouncement = (raw) => ({
  id: `announcement-${raw._id}`,
  title: raw.title || 'Platform Announcement',
  message: String(raw.message || ''),
  createdAt: parseTimestamp(raw.createdAt),
  priority: raw.priority || 'normal',
  source: 'announcement',
});

const normalizeApiNotification = (raw) => ({
  id: `notification-${raw._id}`,
  backendId: String(raw._id),
  title: raw.title || 'Account Update',
  message: String(raw.message || ''),
  createdAt: parseTimestamp(raw.createdAt),
  type: raw.type || 'system',
  source: 'api',
  read: Boolean(raw.readAt),
});

const getNotificationStorageKey = (uid) => `dashboard_read_notifications_${uid}`;

const notificationTabs = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'account', label: 'Account' },
  { key: 'trading', label: 'Trading' },
  { key: 'deposit', label: 'Deposits' },
  { key: 'withdrawal', label: 'Withdrawals' },
  { key: 'kyc', label: 'KYC' },
  { key: 'support', label: 'Support' },
  { key: 'system', label: 'System' },
  { key: 'announcement', label: 'Announcements' },
];

const Dashboard = () => {
  const [user, setUser] = useState({
    name: '',
    email: '',
    kycStatus: 'not_submitted',
    kycMessage: '',
  });
  const [kycStatusError, setKycStatusError] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [announcement, setAnnouncement] = useState(null);
  const [activeAnnouncements, setActiveAnnouncements] = useState([]);
  const [balances, setBalances] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [uid, setUid] = useState('');
  const [userNotifications, setUserNotifications] = useState([]);
  const [apiNotifications, setApiNotifications] = useState([]);
  const [communicationError, setCommunicationError] = useState('');
  const [notificationError, setNotificationError] = useState('');
  const [readNotificationIds, setReadNotificationIds] = useState([]);
  const [readStateLoadedUid, setReadStateLoadedUid] = useState('');
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState('all');
  const [buyForm, setBuyForm] = useState({ coin: 'BTC', amount: '', address: '' });
  const [buyStatus, setBuyStatus] = useState({ type: '', text: '' });
  const [buying, setBuying] = useState(false);
  const [copySummary, setCopySummary] = useState({
    activeConnections: 0,
    allocation: 0,
    copiedTrades: 0,
    failedCopies: 0,
  });
  const [copySummaryError, setCopySummaryError] = useState('');
  const [tradingAccount, setTradingAccount] = useState(null);
  const [marketAssets, setMarketAssets] = useState([]);
  const [openPositions, setOpenPositions] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [performanceAnalytics, setPerformanceAnalytics] = useState(null);
  const [featuredTraders, setFeaturedTraders] = useState([]);
  const [selectedMarketSymbol, setSelectedMarketSymbol] = useState('BTCUSD');
  const [tradingDataError, setTradingDataError] = useState('');
  const [selectedAllocation, setSelectedAllocation] = useState('');
  const [marketUpdatedAt, setMarketUpdatedAt] = useState(null);

  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = mongoCompat.auth().onAuthStateChanged((currentUser) => {
      if (!currentUser) {
        navigate('/login');
        return;
      }

      setUid(currentUser.uid || '');
      setUser((prev) => ({
        ...prev,
        name: currentUser.displayName || currentUser.email?.split('@')[0] || 'Trader',
        email: currentUser.email || '',
        emailVerified: Boolean(currentUser.emailVerified),
        phoneNumber: currentUser.phoneNumber || '',
      }));
    });

    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (!uid) {
      return undefined;
    }

    const db = mongoCompat.database();

    const transactionsRef = db.ref(`users/${uid}/transactions`).limitToLast(20);
    const profileRef = db.ref(`users/${uid}`);
    const announcementRef = db.ref('announcements/latest');
    const legacyAnnouncementRef = db.ref('global_announcement');
    const userNotificationsRef = db.ref(`users/${uid}/notifications`).limitToLast(40);

    transactionsRef.on('value', (snapshot) => {
      setTransactions(normalizeTransactions(snapshot.val()));
    });

    profileRef.on('value', (snapshot) => {
      const profile = snapshot.val() || {};
      setUser((prev) => ({
        ...prev,
        name: profile.name || prev.name || 'Trader',
        email: profile.email || prev.email,
        accountPlan: profile.accountPlan || prev.accountPlan || 'starter',
        phoneNumber: profile.phoneNumber || profile.phone || prev.phoneNumber || '',
      }));
    });

    announcementRef.on('value', (snapshot) => {
      const normalized = normalizeAnnouncement(snapshot.val());
      if (normalized) {
        setAnnouncement(normalized);
      }
    });

    legacyAnnouncementRef.on('value', (snapshot) => {
      setAnnouncement((current) => {
        if (current) {
          return current;
        }

        return normalizeAnnouncement(snapshot.val());
      });
    });

    userNotificationsRef.on('value', (snapshot) => {
      setUserNotifications(normalizeUserNotifications(snapshot.val()));
    });

    return () => {
      transactionsRef.off();
      profileRef.off();
      announcementRef.off();
      legacyAnnouncementRef.off();
      userNotificationsRef.off();
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return undefined;

    let active = true;
    let inFlight = false;
    const refreshCommunications = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const headers = { Authorization: `Bearer ${getStoredAuthToken()}` };
        const [announcementsResult, notificationsResult] = await Promise.allSettled([
          apiRequest('/api/announcements/active', { headers }),
          apiRequest('/api/notifications?limit=100', { headers }),
        ]);
        if (!active) return;

        const failures = [];
        if (
          announcementsResult.status === 'fulfilled' &&
          Array.isArray(announcementsResult.value.announcements)
        ) {
          setActiveAnnouncements(
            announcementsResult.value.announcements
              .map(normalizeApiAnnouncement)
              .filter((item) => item.message)
          );
        } else {
          failures.push('announcements');
        }
        if (
          notificationsResult.status === 'fulfilled' &&
          Array.isArray(notificationsResult.value.notifications)
        ) {
          setApiNotifications(
            notificationsResult.value.notifications
              .map(normalizeApiNotification)
              .filter((item) => item.message)
          );
        } else {
          failures.push('notifications');
        }
        setCommunicationError(
          failures.length
            ? `Unable to refresh ${failures.join(' and ')}. Please try again shortly.`
            : ''
        );
      } finally {
        inFlight = false;
      }
    };

    refreshCommunications();
    const intervalId = window.setInterval(refreshCommunications, 30000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshCommunications();
    };
    window.addEventListener('focus', refreshCommunications);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshCommunications);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    let inFlight = false;

    const refreshTradingData = async () => {
      if (inFlight) return;
      inFlight = true;
      const results = await Promise.allSettled([
        apiRequest('/api/funds/accounts', {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        }),
        apiRequest('/api/trading/account', {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        }),
        apiRequest('/api/trading/assets', {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        }),
        apiRequest('/api/trading/positions', {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        }),
        apiRequest('/api/trading/orders?limit=8', {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        }),
        apiRequest('/api/trading/analytics', {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        }),
      ]);
      if (active) {
        const [
          fundsResult,
          accountResult,
          assetsResult,
          positionsResult,
          ordersResult,
          analyticsResult,
        ] = results;
        const failures = [];
        if (fundsResult.status === 'fulfilled') {
          const funds = fundsResult.value;
          const balances = funds.balances || Object.fromEntries(
            (funds.accounts || []).map((account) => [
              account.currency,
              Number(account.availableBalance || 0),
            ])
          );
          setBalances({ ...balances, ...(funds.metrics || {}) });
        } else {
          failures.push('wallet balances');
        }
        if (accountResult.status === 'fulfilled') {
          setTradingAccount(accountResult.value.account || null);
        } else {
          failures.push('account');
        }
        if (assetsResult.status === 'fulfilled') {
          setMarketAssets(assetsResult.value.assets || []);
        } else {
          failures.push('market quotes');
        }
        if (positionsResult.status === 'fulfilled') {
          setOpenPositions(positionsResult.value.positions || []);
        } else {
          failures.push('open positions');
        }
        if (ordersResult.status === 'fulfilled') {
          setRecentOrders(ordersResult.value.orders || []);
        } else {
          failures.push('recent orders');
        }
        if (analyticsResult.status === 'fulfilled') {
          setPerformanceAnalytics(analyticsResult.value);
        } else {
          failures.push('performance analytics');
        }
        setTradingDataError(
          failures.length
            ? 'Some account information is taking longer to update. Please try again shortly.'
            : ''
        );
        if (assetsResult.status === 'fulfilled') setMarketUpdatedAt(new Date());
      }
      inFlight = false;
    };

    refreshTradingData();
    const intervalId = window.setInterval(refreshTradingData, 15000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshTradingData();
    };
    window.addEventListener('focus', refreshTradingData);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshTradingData);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [uid]);

  useEffect(() => {
    if (!user.email) return undefined;

    let active = true;
    let inFlight = false;
    const refreshKycStatus = async (allowHidden = false) => {
      if ((!allowHidden && document.visibilityState === 'hidden') || inFlight) return;
      inFlight = true;
      try {
        const response = await fetch(
          `${API_BASE}/kyc/status/${encodeURIComponent(user.email)}`,
          { headers: { Authorization: `Bearer ${getStoredAuthToken()}` } }
        );
        if (response.status === 404) {
          if (active) {
            setUser((prev) => ({
              ...prev,
              kycStatus: 'not_submitted',
              kycMessage: '',
            }));
            setKycStatusError('');
          }
          return;
        }

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to refresh KYC status.');
        const status = String(data.kycStatus || '').toLowerCase();
        if (!['not_submitted', 'pending', 'verified', 'rejected'].includes(status)) {
          throw new Error('The server returned an unknown KYC status.');
        }
        if (active) {
          setUser((prev) => ({
            ...prev,
            kycStatus: status,
            kycMessage: String(data.kycMessage || ''),
          }));
          setKycStatusError('');
        }
      } catch {
        if (active) {
          setKycStatusError('Unable to refresh verification status. Retrying automatically.');
        }
      } finally {
        inFlight = false;
      }
    };

    const refreshOnFocus = () => refreshKycStatus(true);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshKycStatus();
    };

    refreshKycStatus();
    const intervalId = window.setInterval(refreshKycStatus, 15000);
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [user.email]);

  useEffect(() => {
    if (!uid) return undefined;
    let mounted = true;

    const refreshCopySummary = async () => {
      try {
        const headers = { Authorization: `Bearer ${getStoredAuthToken()}` };
        const [relations, traderPayload] = await Promise.all([
          apiRequest('/api/copy-trading/my', { headers }),
          apiRequest('/api/copy-trading/top-traders?limit=3', { headers }),
        ]);
        if (!mounted) return;
        const connections = Array.isArray(relations)
          ? relations
          : Array.isArray(relations.connections)
            ? relations.connections
            : [];
        const activeRelations = connections.filter((relation) => relation.status === 'active');
        setCopySummary({
          activeConnections: activeRelations.length,
          allocation: activeRelations.reduce(
            (total, relation) => total + Number(relation.amountPerTrade || 0),
            0
          ),
          copiedTrades: connections.reduce(
            (total, relation) => total + Number(relation.copiedTrades || 0),
            0
          ),
          failedCopies: connections.reduce(
            (total, relation) => total + Number(relation.failedCopies || 0),
            0
          ),
        });
        setFeaturedTraders(Array.isArray(traderPayload.traders) ? traderPayload.traders : []);
        setCopySummaryError('');
      } catch {
        if (mounted) {
          setCopySummaryError('refreshing');
        }
      }
    };

    refreshCopySummary();
    const intervalId = window.setInterval(refreshCopySummary, 30000);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      setReadStateLoadedUid('');
      return;
    }

    try {
      const stored = localStorage.getItem(getNotificationStorageKey(uid));
      const parsed = stored ? JSON.parse(stored) : [];
      setReadNotificationIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setReadNotificationIds([]);
    } finally {
      setReadStateLoadedUid(uid);
    }
  }, [uid]);

  useEffect(() => {
    if (!uid || readStateLoadedUid !== uid) {
      return;
    }

    try {
      localStorage.setItem(getNotificationStorageKey(uid), JSON.stringify(readNotificationIds));
    } catch {
      setNotificationError('Read preferences could not be saved in this browser.');
    }
  }, [readNotificationIds, readStateLoadedUid, uid]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) {
      return 'Good morning';
    }

    if (hour < 18) {
      return 'Good afternoon';
    }

    return 'Good evening';
  }, []);

  const announcements = useMemo(() => {
    const uniqueAnnouncements = new Map();
    [...activeAnnouncements, ...(announcement ? [announcement] : [])].forEach((item) => {
      if (item?.message && !uniqueAnnouncements.has(item.id)) {
        uniqueAnnouncements.set(item.id, item);
      }
    });
    return [...uniqueAnnouncements.values()].sort(
      (a, b) =>
        (ANNOUNCEMENT_PRIORITY[b.priority] || 2) -
          (ANNOUNCEMENT_PRIORITY[a.priority] || 2) ||
        b.createdAt - a.createdAt
    );
  }, [activeAnnouncements, announcement]);

  const notifications = useMemo(() => {
    const list = [];

    announcements.forEach((item) => {
      list.push({
        id: item.id,
        title: item.title,
        message: item.message,
        createdAt: item.createdAt,
        type: 'announcement',
        source: item.source,
      });
    });

    if (user.kycStatus === 'rejected' && user.kycMessage) {
      const hasMatchingReview = [...apiNotifications, ...userNotifications].some(
        (item) =>
          item.type === 'kyc' && String(item.message || '').includes(user.kycMessage)
      );
      if (!hasMatchingReview) {
        list.push({
          id: 'kyc-status-rejected',
          title: 'KYC action required',
          message: user.kycMessage,
          createdAt: Date.now(),
          type: 'kyc',
          source: 'derived',
        });
      }
    } else if (user.kycStatus !== 'verified' && user.kycStatus !== 'rejected') {
      list.push({
        id: 'kyc-reminder',
        title: 'KYC Reminder',
        message: 'Complete document verification to unlock full withdrawal and transfer limits.',
        createdAt: Date.now() - 1000,
        type: 'kyc',
        source: 'derived',
      });
    }

    list.push(...apiNotifications, ...userNotifications);

    return list
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((item) => ({
        ...item,
        read: Boolean(item.read) || readNotificationIds.includes(item.id),
      }));
  }, [
    announcements,
    apiNotifications,
    readNotificationIds,
    user.kycMessage,
    user.kycStatus,
    userNotifications,
  ]);

  const featuredAnnouncement = announcements.find(
    (item) => !readNotificationIds.includes(item.id)
  );
  const unreadCount = notifications.filter((item) => !item.read).length;

  const notificationCounts = useMemo(
    () => ({
      all: notifications.length,
      unread: notifications.filter((item) => !item.read).length,
      account: notifications.filter((item) => item.type === 'account').length,
      trading: notifications.filter((item) => item.type === 'trading').length,
      deposit: notifications.filter((item) => item.type === 'deposit').length,
      withdrawal: notifications.filter((item) => item.type === 'withdrawal').length,
      kyc: notifications.filter((item) => item.type === 'kyc').length,
      support: notifications.filter((item) => item.type === 'support').length,
      system: notifications.filter((item) => item.type === 'system').length,
      announcement: notifications.filter((item) => item.type === 'announcement').length,
    }),
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (notificationFilter === 'all') {
      return notifications;
    }

    if (notificationFilter === 'unread') {
      return notifications.filter((item) => !item.read);
    }

    return notifications.filter((item) => item.type === notificationFilter);
  }, [notificationFilter, notifications]);

  const walletUsd = Number(balances.USD || 0);
  const profitUsd = Number(balances.profitUSD || 0);
  const bonusUsd = Number(balances.bonusUSD || 0);
  const totalDepositUsd = Number(balances.totalDepositUSD || 0);
  const totalWithdrawalUsd = Number(balances.totalWithdrawalUSD || 0);
  const marketPrice = (symbol) =>
    Number(marketAssets.find((asset) => asset.symbol === symbol)?.price || 0);
  const cryptoHoldings = PORTFOLIO_CRYPTO_ASSETS.map((asset) => {
    const amount = Number(balances[asset.symbol] || 0);
    const price = asset.symbol === 'USDT' ? 1 : marketPrice(`${asset.symbol}USD`);
    const hasPrice = price > 0;
    return {
      ...asset,
      amount,
      price,
      hasPrice,
      value: hasPrice ? amount * price : 0,
    };
  });
  const pricedCryptoHoldings = cryptoHoldings.filter((asset) => asset.hasPrice);
  const unpricedCryptoHoldings = cryptoHoldings.filter(
    (asset) => asset.amount > 0 && !asset.hasPrice
  );
  const allocation = [
    ...pricedCryptoHoldings,
    {
      symbol: 'USD',
      name: 'Cash & USD',
      amount: walletUsd + profitUsd + bonusUsd,
      price: 1,
      value: walletUsd + profitUsd + bonusUsd,
      color: '#43b7ec',
    },
  ];
  const portfolioValue = allocation.reduce((sum, asset) => sum + asset.value, 0);
  const openPnl = openPositions.reduce(
    (sum, position) => sum + Number(position.unrealizedPnl || 0),
    0
  );
  const accountEquity =
    Number(tradingAccount?.balance || 0) +
    Number(tradingAccount?.reservedMargin || 0) +
    openPnl;
  const openExposure = openPositions.reduce((sum, position) => {
    const price = marketPrice(position.symbol);
    return sum + Number(position.quantity || 0) * (price || Number(position.averageEntryPrice || 0));
  }, 0);
  const leverageExposure = accountEquity > 0 ? openExposure / accountEquity : null;
  const riskRating =
    leverageExposure == null
      ? 'Unavailable'
      : leverageExposure < 1
        ? 'Low'
        : leverageExposure < 3
          ? 'Moderate'
          : 'Elevated';
  const allocationWeights = allocation
    .map((asset) => (portfolioValue > 0 ? asset.value / portfolioValue : 0))
    .filter((weight) => weight > 0);
  const diversificationScore =
    allocationWeights.length > 1
      ? Math.round((1 - allocationWeights.reduce((sum, weight) => sum + weight ** 2, 0)) * 100)
      : 0;
  const activePositionRanked = [...openPositions].sort(
    (a, b) => Number(b.unrealizedPnl || 0) - Number(a.unrealizedPnl || 0)
  );
  const marketChanges = marketAssets
    .map((asset) => {
      const change = asset.change24h ?? asset.changePercent24h ?? asset.priceChangePercent;
      return {
        ...asset,
        change24h: change === null || change === undefined || change === '' ? NaN : Number(change),
      };
    })
    .filter((asset) => Number.isFinite(asset.change24h));
  const topGainer = marketChanges
    .filter((asset) => asset.change24h > 0)
    .sort((a, b) => b.change24h - a.change24h)[0];
  const topLoser = marketChanges
    .filter((asset) => asset.change24h < 0)
    .sort((a, b) => a.change24h - b.change24h)[0];
  const advancingMarkets = marketChanges.filter((asset) => asset.change24h > 0).length;
  const advancingMarketPercent = marketChanges.length
    ? (advancingMarkets / marketChanges.length) * 100
    : 0;
  const recordedTraderProfiles = featuredTraders.filter((trader) => !trader.isDemo);
  const profilesWithPerformance = recordedTraderProfiles.filter(
    (trader) =>
      Number(trader.totalTrades) > 0 &&
      trader.monthlyReturn !== null &&
      trader.monthlyReturn !== undefined &&
      Number.isFinite(Number(trader.monthlyReturn))
  );
  const pendingOrders = recentOrders.filter((order) => order.status === 'pending');
  const kycStatusLabel =
    user.kycStatus === 'verified'
      ? 'Verified'
      : user.kycStatus === 'pending'
        ? 'In review'
        : user.kycStatus === 'rejected'
          ? 'Action required'
          : 'Not submitted';
  const securityChecks = [
    { label: 'Identity verification', value: user.kycStatus === 'verified', status: kycStatusLabel },
    { label: 'Email verification', value: Boolean(user.emailVerified), status: user.emailVerified ? 'Verified' : 'Unverified' },
    { label: 'Phone number', value: Boolean(user.phoneNumber), status: user.phoneNumber ? 'Added' : 'Not provided' },
    { label: 'Two-factor authentication', value: null, status: 'Not shown here' },
  ];
  const knownSecurityChecks = securityChecks.filter((check) => check.value !== null);
  const securityCompletion = Math.round(
    (knownSecurityChecks.filter((check) => check.value).length / knownSecurityChecks.length) * 100
  );
  const allocationGradient = (() => {
    let cursor = 0;
    const segments = allocation
      .filter((asset) => asset.value > 0)
      .map((asset) => {
        const start = cursor;
        cursor += (asset.value / (portfolioValue || 1)) * 100;
        return `${asset.color} ${start}% ${cursor}%`;
      });
    return segments.length ? `conic-gradient(${segments.join(', ')})` : 'conic-gradient(#31445b 0% 100%)';
  })();
  const activeAllocation =
    allocation.find((asset) => asset.symbol === selectedAllocation) ||
    allocation.find((asset) => asset.value > 0) ||
    allocation[0];
  const activeMarketAsset =
    marketAssets.find((asset) => asset.symbol === selectedMarketSymbol) ||
    marketAssets.find((asset) => asset.symbol === 'BTCUSD') ||
    marketAssets[0];
  const monthlyPnlSeries = (performanceAnalytics?.monthlyHistory || []).map((item) =>
    Number(item.pnl || 0)
  );
  const portfolioPerformanceMetrics = [
    {
      label: 'Today %',
      period: 'Today',
      pnl: performanceAnalytics?.periods?.daily?.pnl,
    },
    {
      label: '7 Day %',
      period: 'Week to date',
      pnl: performanceAnalytics?.periods?.weekly?.pnl,
    },
    {
      label: '30 Day %',
      period: 'Month to date',
      pnl: performanceAnalytics?.periods?.monthly?.pnl,
    },
    {
      label: 'All Time %',
      period: 'Recorded account P&L',
      pnl: tradingAccount?.realizedPnl,
    },
  ].map((metric) => ({
    ...metric,
    percentage:
      accountEquity > 0 &&
      metric.pnl !== null &&
      metric.pnl !== undefined &&
      Number.isFinite(Number(metric.pnl))
        ? (Number(metric.pnl) / accountEquity) * 100
        : null,
  }));
  const portfolioPerformanceLine =
    accountEquity > 0
      ? monthlyPnlSeries.map((pnl) => (pnl / accountEquity) * 100)
      : [];
  const purchasePrice = buyForm.coin === 'USDT' ? 1 : marketPrice(`${buyForm.coin}USD`);
  const purchaseAmountUsd = Number(buyForm.amount);
  const estimatedReceive =
    Number.isFinite(purchaseAmountUsd) &&
    purchaseAmountUsd >= 0 &&
    Number.isFinite(purchasePrice) &&
    purchasePrice > 0
      ? purchaseAmountUsd / purchasePrice
      : null;
  const activityRows = [
    ...transactions.map((transaction) => ({ ...transaction, source: 'wallet' })),
    ...recentOrders.map((order) => ({
      id: `order-${order._id}`,
      type: order.source === 'copy' ? 'copy trade' : 'trade',
      amount: Number(order.notional || 0),
      symbol: order.symbol,
      status: order.status,
      date: order.createdAt,
      createdAt: parseTimestamp(order.createdAt),
      source: 'trading',
    })),
  ]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 12);

  const markNotificationRead = async (id) => {
    const item = notifications.find((notification) => notification.id === id);
    if (!item || item.read) return;
    setNotificationError('');
    if (item.source === 'api') {
      try {
        await apiRequest(`/api/notifications/${encodeURIComponent(item.backendId)}/read`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        });
        setApiNotifications((current) =>
          current.map((notification) =>
            notification.id === id ? { ...notification, read: true } : notification
          )
        );
      } catch (error) {
        setNotificationError(error.message || 'Unable to mark this notification as read.');
        return;
      }
      return;
    }
    setReadNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const markAllRead = async () => {
    const unreadItems = notifications.filter((item) => !item.read);
    const apiItems = unreadItems.filter((item) => item.source === 'api');
    const results = await Promise.allSettled(
      apiItems.map((item) =>
        apiRequest(`/api/notifications/${encodeURIComponent(item.backendId)}/read`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        })
      )
    );
    const readApiIds = apiItems
      .filter((_item, index) => results[index].status === 'fulfilled')
      .map((item) => item.id);
    const failedCount = results.filter((result) => result.status === 'rejected').length;
    setApiNotifications((current) =>
      current.map((item) => (readApiIds.includes(item.id) ? { ...item, read: true } : item))
    );
    const localIds = unreadItems
      .filter((item) => item.source !== 'api')
      .map((item) => item.id);
    setReadNotificationIds((current) => [...new Set([...current, ...localIds])]);
    setNotificationError(
      failedCount
        ? `Marked available updates as read. ${failedCount} notification(s) could not be updated.`
        : ''
    );
  };

  const handleLogout = async (event) => {
    event.preventDefault();
    try {
      await mongoCompat.auth().signOut();
      navigate('/login');
    } catch (error) {
      console.error(error);
    }
  };

  const handleBuyInputChange = (event) => {
    const { name, value } = event.target;
    setBuyForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleBuyCrypto = async (event) => {
    event.preventDefault();
    setBuying(true);
    setBuyStatus({ type: '', text: '' });

    try {
      const response = await fetch(`${API_BASE}/api/buy-crypto`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          coin: buyForm.coin,
          amount: buyForm.amount,
          address: buyForm.address,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to create purchase invoice.');
      }

      setBuyStatus({ type: 'success', text: 'Invoice created. Redirecting to secure checkout...' });

      if (payload.invoice_url) {
        window.location.href = payload.invoice_url;
      }
    } catch (error) {
      console.error(error);
      setBuyStatus({
        type: 'error',
        text: 'We could not create the purchase invoice. Please try again or contact support.',
      });
    } finally {
      setBuying(false);
    }
  };

  const handleHamburgerClick = () => {
    if (window.innerWidth <= 1024) {
      setShowMenu(!showMenu);
    } else {
      setCollapsed(!collapsed);
    }
  };

  const handleOverlayClick = () => setShowMenu(false);
  const closeNotifications = () => setNotificationPanelOpen(false);

  return (
    <div className="broker-dashboard-page">
      <TradingViewTickerTape assets={marketAssets} updatedAt={marketUpdatedAt} />
      <Preloader />
      <div className="broker-dashboard-shell">
        <aside
          className={`broker-sidebar${showMenu ? ' open' : ''}${collapsed ? ' collapsed' : ''}`}
        >
          <div className="close-menu" onClick={handleOverlayClick}>
            <i className="fas fa-times" />
          </div>

          <div className="broker-brand">
            <span className="brand-mark">CAT</span>
            {!collapsed && (
              <span className="brand-name">
                <strong>Crypto Assets Tradestop</strong>
                <small>Broker Terminal</small>
              </span>
            )}
          </div>

          <div className="profile-section">
            <div className="profile-identity">
              <div className="profile-icon" aria-hidden>
                <i className="fa fa-user" />
              </div>
              {!collapsed && (
                <div className="profile-copy">
                  <span className="profile-kicker">TRADING ACCOUNT</span>
                  <h2>{user.name || 'Trader'}</h2>
                  <p>{user.email || 'Account Connected'}</p>
                </div>
              )}
            </div>
            {!collapsed && <div className="profile-greeting">{greeting}, welcome back</div>}
          </div>

          <div className={`sidebar-health ${user.kycStatus === 'verified' ? 'verified' : 'pending'}`}>
            <span className={`status-dot ${user.kycStatus === 'verified' ? 'ok' : 'warn'}`} />
            {!collapsed && (
              <span>
                <strong>{user.kycStatus === 'verified' ? 'Identity verified' : 'Verification pending'}</strong>
                <small>{user.kycStatus === 'verified' ? 'Account protection active' : 'Complete verification for full access'}</small>
                {kycStatusError && (
                  <small className="sidebar-kyc-error" role="status">{kycStatusError}</small>
                )}
              </span>
            )}
            {!collapsed && <i className={`fas ${user.kycStatus === 'verified' ? 'fa-check-circle' : 'fa-circle-exclamation'} health-status-icon`} />}
          </div>

          <nav className="sidebar-navigation" aria-label="Account navigation">
            {menuGroups.map((group) => (
              <div className="sidebar-nav-group" key={group.title}>
                {!collapsed && <div className="sidebar-section-label">{group.title}</div>}
                <ul>
                  {group.items.map((item) => (
                    <li key={item.label} className="sidebar-menu-item">
                      <NavLink
                        to={item.path}
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        title={item.label}
                        onClick={() => setShowMenu(false)}
                        end={item.path === '/Dashboard'}
                      >
                        <span className="sidebar-nav-icon"><i className={item.icon}></i></span>
                        {!collapsed && <span className="sidebar-nav-label">{item.label}</span>}
                        {!collapsed && <i className="fas fa-chevron-right sidebar-nav-chevron" aria-hidden="true" />}
                      </NavLink>
                      {collapsed && <span className="sidebar-tooltip-adv">{item.label}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="sidebar-utility-group">
              {!collapsed && <div className="sidebar-section-label">Utilities</div>}
              <ul>
                <li className="sidebar-menu-item sidebar-notification-link">
                  <button type="button" className="notify-shortcut-btn" title="Open notifications" onClick={() => setNotificationPanelOpen(true)}>
                    <span className="sidebar-nav-icon"><i className="fas fa-bell"></i></span>
                    {!collapsed && <span className="sidebar-nav-label">Notifications</span>}
                    {unreadCount > 0 && <strong>{unreadCount}</strong>}
                  </button>
                  {collapsed && <span className="sidebar-tooltip-adv">Notifications</span>}
                </li>
                <li className="sidebar-menu-item">
                  <button type="button" className="sidebar-logout-button" onClick={handleLogout}>
                    <span className="sidebar-nav-icon"><i className="fas fa-sign-out-alt"></i></span>
                    {!collapsed && <span className="sidebar-nav-label">Logout</span>}
                  </button>
                  {collapsed && <span className="sidebar-tooltip-adv">Logout</span>}
                </li>
              </ul>
            </div>
          </nav>

          <div className="sidebar-footer-tip">
            {!collapsed && <><i className="fas fa-shield-halved" /> <span>Trade carefully. Risk management first.</span></>}
          </div>
        </aside>

        <main className={`broker-main${collapsed ? ' collapsed' : ''}`}>
          <header className="top-bar">
            <i className="fas fa-bars" onClick={handleHamburgerClick} />
            <div className="top-bar-title">
              <h1>Broker Dashboard</h1>
              <p>Trade, monitor exposure, and manage account activity from one terminal.</p>
            </div>
            <div className="top-bar-actions">
              <button
                type="button"
                className="notif-trigger"
                onClick={() => setNotificationPanelOpen(true)}
                aria-label="Open notifications"
              >
                <i className="fas fa-bell" />
                {unreadCount > 0 && <span>{unreadCount}</span>}
              </button>
              <button type="button" className="outline-btn" onClick={() => navigate('/purchase')}>
                <i className="fas fa-chart-line" />
                Start Trade
              </button>
              <button type="button" className="solid-btn" onClick={() => navigate('/deposit')}>
                <i className="fas fa-wallet" />
                Fund Account
              </button>
            </div>
          </header>

          <section className="dashboard-stack">
            {communicationError && (
              <p className="dashboard-communication-error" role="status">
                {communicationError}
              </p>
            )}

            {featuredAnnouncement && (
              <div className="global-announcement">
                <div className="global-announcement-copy">
                  <i className="fa fa-bullhorn" />
                  <span>
                    <strong>{featuredAnnouncement.title}</strong>
                    <span>{featuredAnnouncement.message}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => markNotificationRead(featuredAnnouncement.id)}
                >
                  Mark Read
                </button>
              </div>
            )}

            {user.kycStatus === 'rejected' ? (
              <div className="alert kyc-rejected-alert" role="alert">
                <div className="kyc-rejected-heading">
                  <i className="fas fa-shield-alt" aria-hidden="true" />
                  <div>
                    <div className="alert-title">Verification needs your attention</div>
                    <p>Review the feedback below, then update and resubmit your documents.</p>
                  </div>
                </div>
                <p className="kyc-rejection-feedback">
                  {user.kycMessage ||
                    'Your KYC submission was rejected. Open verification for details.'}
                </p>
                <NavLink to="/kyc">Review and resubmit</NavLink>
              </div>
            ) : user.kycStatus !== 'verified' ? (
              <div className="alert">
                <div className="alert-title">Account verification pending</div>
                <p>
                  Submit your KYC documents to unlock full account limits and priority withdrawals.
                </p>
                <NavLink to="/kyc">Upload Documents</NavLink>
              </div>
            ) : null}

            <section className="terminal-overview-grid" aria-label="Account overview">
              {[
                {
                  label: 'Total Portfolio Value',
                  value: portfolioValue,
                  detail: 'Wallet cash and marked crypto balances',
                  helper: 'Total value of balances, asset allocations, and account holdings.',
                  icon: 'fa-vault',
                  accent: 'blue',
                },
                {
                  label: 'Available Balance',
                  value: walletUsd,
                  detail: 'Available wallet USD balance',
                  helper: 'Funds available for trading and transfers.',
                  icon: 'fa-wallet',
                  accent: 'cyan',
                },
                {
                  label: 'Account Equity',
                  value: tradingAccount ? accountEquity : 'Account data pending',
                  detail: tradingAccount ? `${tradingAccountLabel(tradingAccount.accountType)} account equity` : 'Connecting to trading account',
                  helper: 'Current account value after open position performance.',
                  icon: 'fa-scale-balanced',
                  accent: 'violet',
                },
                {
                  label: 'Open Profit / Loss',
                  value: tradingAccount ? openPnl : 'Account data pending',
                  detail: `${openPositions.length} open position${openPositions.length === 1 ? '' : 's'}`,
                  icon: 'fa-arrow-trend-up',
                  accent: openPnl >= 0 ? 'green' : 'red',
                },
                {
                  label: 'Total Deposits',
                  value: totalDepositUsd,
                  detail: 'Recorded account funding',
                  icon: 'fa-circle-arrow-down',
                  accent: 'green',
                },
                {
                  label: 'Total Withdrawals',
                  value: totalWithdrawalUsd,
                  detail: 'Recorded withdrawals',
                  icon: 'fa-circle-arrow-up',
                  accent: 'amber',
                },
              ].map((metric) => (
                <article className={`terminal-metric-card ${metric.accent}`} key={metric.label}>
                  <div className="terminal-metric-top">
                    <span className="terminal-metric-label">
                      {metric.label}
                      {metric.helper && (
                        <i
                          className="fas fa-circle-info"
                          title={metric.helper}
                          aria-label={metric.helper}
                          tabIndex={0}
                        />
                      )}
                    </span>
                    <i className={`fas ${metric.icon}`} aria-hidden="true" />
                  </div>
                  <AnimatedMetricValue value={metric.value} />
                  <div className="terminal-metric-bottom">
                    <span className="metric-change neutral">Performance history pending</span>
                    <span className="metric-live"><i /> {marketUpdatedAt ? 'Updated' : 'Waiting'}</span>
                  </div>
                  <div className="terminal-metric-detail">
                    <span>{metric.detail}</span>
                    <MiniSparkline
                      values={[]}
                      label={`${metric.label}: trend history will appear as account history builds`}
                    />
                  </div>
                </article>
              ))}
            </section>

            <div className="balance-admin-note" role="note">
              <i className="fas fa-circle-info" />
              <span>
                Portfolio values use recorded wallet balances and available platform quotes. Account
                equity and open P&amp;L reflect the{' '}
                {tradingAccount?.accountType === 'live' ? 'live' : 'paper-trading'} account and its
                current positions.
                Period changes appear when historical snapshots are available.
              </span>
            </div>

            {tradingDataError && (
              <div className="dashboard-data-warning" role="status">
                <i className="fas fa-triangle-exclamation" />
                <span>{tradingDataError}</span>
              </div>
            )}

            <section className="portfolio-market-grid">
              <article className="panel portfolio-allocation-panel">
                <div className="panel-header">
                  <div>
                    <span className="panel-eyebrow">Portfolio intelligence</span>
                    <h2>Portfolio Allocation</h2>
                  </div>
                  <span>{formatMoney(portfolioValue)} total</span>
                </div>
                <div className="allocation-layout">
                  <div
                    className="allocation-donut"
                    role="img"
                    aria-label={`Portfolio allocation. Selected ${activeAllocation.name}, ${formatMoney(activeAllocation.value)}.`}
                    style={{ background: allocationGradient }}
                  >
                    <div className="allocation-donut-center">
                      <span>{activeAllocation.symbol}</span>
                      <strong>
                        {portfolioValue > 0
                          ? `${((activeAllocation.value / portfolioValue) * 100).toFixed(1)}%`
                          : 'Awaiting balances'}
                      </strong>
                      <small>{formatMoney(activeAllocation.value)}</small>
                    </div>
                  </div>
                  <div className="allocation-legend">
                    {allocation.map((asset) => {
                      const percentage =
                        portfolioValue > 0 ? (asset.value / portfolioValue) * 100 : 0;
                      return (
                        <button
                          type="button"
                          className={`allocation-row ${selectedAllocation === asset.symbol ? 'selected' : ''}`}
                          key={asset.symbol}
                          onClick={() => setSelectedAllocation(asset.symbol)}
                          aria-pressed={selectedAllocation === asset.symbol}
                        >
                          <span className="allocation-asset-name">
                            <i style={{ backgroundColor: asset.color }} />
                            <span>{asset.symbol}</span>
                          </span>
                          <span className="allocation-asset-value">{formatMoney(asset.value)}</span>
                          <strong>{percentage.toFixed(1)}%</strong>
                        </button>
                      );
                    })}
                    {unpricedCryptoHoldings.length > 0 && (
                      <div className="allocation-unpriced-balances">
                        <strong>Balances awaiting a market quote</strong>
                        {unpricedCryptoHoldings.map((asset) => (
                          <div className="allocation-unpriced-row" key={asset.symbol}>
                            <span>
                              <i style={{ backgroundColor: asset.color }} />
                              {asset.symbol}
                            </span>
                            <b>{formatNumber(asset.amount)} {asset.symbol}</b>
                            <small>Quote unavailable</small>
                          </div>
                        ))}
                      </div>
                    )}
                    <small className="allocation-disclaimer">
                      USD values use available platform quotes. Balances without a quote are shown
                      separately and excluded from the portfolio total.
                    </small>
                  </div>
                </div>
              </article>

              <article className="panel market-terminal-panel">
                <div className="panel-header">
                  <div>
                    <span className="panel-eyebrow">Market workspace</span>
                    <h2>Market Terminal</h2>
                  </div>
                  <span className="market-feed-status">
                    <i /> {marketUpdatedAt ? `Quotes ${marketUpdatedAt.toLocaleTimeString()}` : 'Connecting'}
                  </span>
                </div>
                <div className="market-terminal-layout">
                  <div className="market-chart-column">
                    <div className="selected-market-heading">
                      <div>
                        <strong>{activeMarketAsset?.symbol || 'BTCUSD'}</strong>
                        <span>{activeMarketAsset?.name || 'Market chart'}</span>
                      </div>
                      <strong>
                        {Number(activeMarketAsset?.price) > 0
                          ? formatMoney(activeMarketAsset.price)
                          : 'Price updating'}
                      </strong>
                    </div>
                    <div className="chart-section">
                      <TradingViewWidget symbol={selectedMarketSymbol} />
                    </div>
                  </div>
                  <aside className="market-watchlist">
                    <div className="market-subhead">
                      <h3>Watchlist</h3>
                      <span>
                        {marketUpdatedAt
                          ? `Last updated ${marketUpdatedAt.toLocaleTimeString()}`
                          : 'Waiting for quote update'}
                      </span>
                    </div>
                    <div className="watchlist-items">
                      {marketAssets.length ? marketAssets.map((asset) => {
                        const rawChange = asset.change24h ?? asset.changePercent24h;
                        const change = Number(rawChange);
                        const hasChange =
                          rawChange !== null &&
                          rawChange !== undefined &&
                          rawChange !== '' &&
                          Number.isFinite(change);
                        const hasPrice = Number.isFinite(Number(asset.price)) && Number(asset.price) > 0;
                        const direction = hasChange
                          ? change > 0
                            ? 'up'
                            : change < 0
                              ? 'down'
                              : 'flat'
                          : 'pending';
                        return (
                          <button
                            type="button"
                            className={`watchlist-item ${selectedMarketSymbol === asset.symbol ? 'selected' : ''}`}
                            key={asset.symbol}
                            onClick={() => setSelectedMarketSymbol(asset.symbol)}
                          >
                            <span>
                              <strong>{asset.symbol}</strong>
                              <small>{asset.name}</small>
                            </span>
                            <span className="watchlist-quote">
                              <strong>{hasPrice ? formatMoney(asset.price) : 'Quote updating'}</strong>
                              <small className={`watchlist-change ${direction}`}>
                                <i
                                  className={`fas ${
                                    direction === 'up'
                                      ? 'fa-arrow-up'
                                      : direction === 'down'
                                        ? 'fa-arrow-down'
                                        : 'fa-minus'
                                  }`}
                                  aria-hidden="true"
                                />
                                {hasChange
                                  ? `${change > 0 ? '+' : ''}${change.toFixed(2)}%`
                                  : 'Change pending'}
                              </small>
                            </span>
                          </button>
                        );
                      }) : <p className="market-empty">Market quotes will appear here when the feed updates.</p>}
                    </div>
                    <div className="market-sentiment-grid">
                      <div>
                        <span>Top Gainer</span>
                        <strong className="positive-value">
                          {topGainer ? `${topGainer.symbol} · +${topGainer.change24h.toFixed(2)}%` : 'No advancing quote'}
                        </strong>
                      </div>
                      <div>
                        <span>Top Loser</span>
                        <strong className="negative-value">
                          {topLoser ? `${topLoser.symbol} · ${topLoser.change24h.toFixed(2)}%` : 'No declining quote'}
                        </strong>
                      </div>
                      <div className="market-breadth">
                        <span>Tracked market breadth</span>
                        <div className="market-breadth-track" role="img" aria-label={`${advancingMarkets} of ${marketChanges.length} tracked markets advancing`}>
                          <i style={{ width: `${advancingMarketPercent}%` }} />
                        </div>
                          <strong>{marketChanges.length ? `${advancingMarkets} of ${marketChanges.length} advancing` : 'Market breadth is updating'}</strong>
                      </div>
                      <div>
                        <span>Market sentiment feed</span>
                        <strong>Index not included in this quote feed</strong>
                      </div>
                    </div>
                  </aside>
                </div>
              </article>
            </section>

            <section className="panel positions-panel">
              <div className="panel-header">
                <div>
                  <span className="panel-eyebrow">Exposure monitoring</span>
                  <h2>Open Positions</h2>
                </div>
                <button type="button" className="inline-link" onClick={() => navigate('/live-trade')}>
                  Open trading terminal
                </button>
              </div>
              <div className="positions-table-wrap">
                <table className="professional-table">
                  <thead>
                    <tr>
                      <th>Asset</th>
                      <th>Side</th>
                      <th>Size</th>
                      <th>Entry Price</th>
                      <th>Market Price</th>
                      <th>Profit / Loss</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openPositions.map((position) => {
                      const price = marketPrice(position.symbol);
                      const pnl = Number(position.unrealizedPnl || 0);
                      return (
                        <tr key={position._id}>
                          <td><strong>{position.symbol}</strong><small>{position.source === 'copy' ? 'Copy trade' : 'Paper trade'}</small></td>
                          <td><span className={`position-side ${position.side}`}>{position.side}</span></td>
                          <td>{formatNumber(Number(position.quantity || 0) * (price || Number(position.averageEntryPrice || 0)))}</td>
                          <td>{formatMoney(position.averageEntryPrice)}</td>
                          <td>{price ? formatMoney(price) : 'Waiting for quote'}</td>
                          <td className={pnl >= 0 ? 'positive-value' : 'negative-value'}>{formatMoney(pnl)}</td>
                          <td><span className="status-pill open">Open</span></td>
                        </tr>
                      );
                    })}
                    {pendingOrders.map((order) => (
                      <tr key={`pending-${order._id}`}>
                        <td><strong>{order.symbol}</strong><small>Market order</small></td>
                        <td><span className={`position-side ${order.side}`}>{order.side}</span></td>
                        <td>{formatNumber(order.quantity)}</td>
                        <td>{order.requestedPrice ? formatMoney(order.requestedPrice) : 'Market order'}</td>
                        <td>Waiting for fill</td>
                        <td>Calculated after fill</td>
                        <td><span className="status-pill pending">Pending</span></td>
                      </tr>
                    ))}
                    {!openPositions.length && !pendingOrders.length && (
                      <tr><td colSpan="7" className="empty-state">Positions will appear here after you place a trade.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="analytics-grid">
              <article className="panel performance-panel">
                <div className="panel-header">
                  <div>
                    <span className="panel-eyebrow">Realized trading activity</span>
                    <h2>Performance Analytics</h2>
                  </div>
                  <span>Net P&amp;L · paper account</span>
                </div>
                <div className="return-metric-grid">
                  {[
                    ['Daily', performanceAnalytics?.periods?.daily],
                    ['Weekly', performanceAnalytics?.periods?.weekly],
                    ['Monthly', performanceAnalytics?.periods?.monthly],
                    ['Year to date', performanceAnalytics?.periods?.yearly],
                  ].map(([label, item]) => (
                    <div className="return-metric" key={label}>
                      <span>{label}</span>
                      <strong className={Number(item?.pnl || 0) >= 0 ? 'positive-value' : 'negative-value'}>
                        {item ? formatMoney(item.pnl) : 'Performance data pending'}
                      </strong>
                      <small>{item ? `${item.trades || 0} closed trades · net P&L` : 'Account performance is updating'}</small>
                    </div>
                  ))}
                </div>
                <div className="performance-chart-wrap">
                  <div className="performance-chart-heading">
                    <strong>Monthly realized P&amp;L</strong>
                    <span>Last 12 months</span>
                  </div>
                  {monthlyPnlSeries.length > 1 ? (
                    <svg className="performance-line-chart" viewBox="0 0 720 150" role="img" aria-label="Monthly realized profit and loss over the last 12 months">
                      <path className="performance-chart-zero" d="M 0 75 H 720" />
                      <path
                        className={monthlyPnlSeries[monthlyPnlSeries.length - 1] >= 0 ? 'performance-chart-line positive' : 'performance-chart-line negative'}
                        d={sparklinePath(monthlyPnlSeries, 720, 140)}
                      />
                    </svg>
                  ) : <p className="chart-empty">Performance history will build as positions close.</p>}
                  <div className="performance-month-labels">
                    {(performanceAnalytics?.monthlyHistory || []).map((item, index) => (
                      <span key={`${item.month}-${index}`}>{item.month}</span>
                    ))}
                  </div>
                </div>
                <div className="performance-footer-stats">
                  <div><span>Win Rate (recorded history)</span><strong>{performanceAnalytics?.closedTradeWindow?.winRate == null ? 'Performance data pending' : `${performanceAnalytics.closedTradeWindow.winRate.toFixed(1)}%`}</strong></div>
                  <div><span>Closed Trades</span><strong>{performanceAnalytics?.closedTradeWindow?.trades ?? 'Updating'}</strong></div>
                  <div><span>Risk Score</span><strong>Builds with trading history</strong></div>
                </div>
                {performanceAnalytics?.historyLimit && (
                  <p className="analytics-history-note">
                    Win rate uses up to {performanceAnalytics.historyLimit} most recent closed positions; it is not lifetime performance.
                  </p>
                )}
              </article>

              <article className="panel investor-insights-panel">
                <div className="panel-header">
                  <div>
                    <span className="panel-eyebrow">Portfolio diagnostics</span>
                    <h2>Investor Insights</h2>
                  </div>
                </div>
                <div className="insight-list">
                  <div className="insight-row">
                    <span>Best open position</span>
                    <strong className="positive-value">{activePositionRanked[0] ? `${activePositionRanked[0].symbol} · ${formatMoney(activePositionRanked[0].unrealizedPnl)}` : 'No active positions yet'}</strong>
                  </div>
                  <div className="insight-row">
                    <span>Weakest open position</span>
                    <strong className="negative-value">{activePositionRanked.length ? `${activePositionRanked[activePositionRanked.length - 1].symbol} · ${formatMoney(activePositionRanked[activePositionRanked.length - 1].unrealizedPnl)}` : 'No active positions yet'}</strong>
                  </div>
                  <div className="insight-row">
                    <span>Diversification score</span>
                    <strong>{portfolioValue > 0 ? `${diversificationScore} / 100` : 'Insufficient balance data'}</strong>
                  </div>
                  <div className="insight-row">
                    <span>Leverage exposure estimate</span>
                    <strong>{leverageExposure == null ? riskRating : `${riskRating} · ${leverageExposure.toFixed(2)}x`}</strong>
                  </div>
                  <div className="insight-row">
                    <span>Market correlation</span>
                    <strong>Correlation analysis builds with price history</strong>
                  </div>
                </div>
                <p className="insight-disclaimer">Portfolio exposure and diversification metrics are estimates based on recorded balances and active positions. These analytics are provided for informational purposes only and do not constitute investment advice.</p>
              </article>
            </section>

            <section className="dashboard-content-grid">
              <div className="dashboard-column">
                <article className="panel quick-actions-panel">
                  <div className="panel-header">
                    <div>
                      <span className="panel-eyebrow">Trade and manage</span>
                      <h2>Quick Actions</h2>
                    </div>
                  </div>
                  <div className="quick-actions-grid">
                    <button type="button" onClick={() => navigate('/deposit')}><i className="fas fa-wallet" /> Deposit Funds</button>
                    <button type="button" onClick={() => navigate('/withdraw')}><i className="fas fa-arrow-up-from-bracket" /> Withdraw</button>
                    <button type="button" onClick={() => navigate('/purchase')}><i className="fas fa-plus" /> Buy Crypto</button>
                    <button type="button" onClick={() => navigate('/live-trade')}><i className="fas fa-arrow-trend-down" /> Sell / Trade</button>
                    <button type="button" onClick={() => navigate('/account')}><i className="fas fa-right-left" /> Transfer Assets</button>
                    <button type="button" onClick={() => navigate('/copy-trading')}><i className="fas fa-users" /> Copy Trading</button>
                    <button type="button" onClick={() => navigate('/account')}><i className="fas fa-sliders" /> Manage Portfolio</button>
                  </div>
                </article>

                <article className="panel portfolio-performance-card">
                  <div className="panel-header">
                    <div>
                      <span className="panel-eyebrow">Account performance</span>
                      <h2>Portfolio Performance</h2>
                    </div>
                    <span>Realized P&amp;L</span>
                  </div>
                  <div className="portfolio-performance-metrics">
                    {portfolioPerformanceMetrics.map((metric) => (
                      <div className="portfolio-performance-metric" key={metric.label}>
                        <span>{metric.label}</span>
                        <strong className={
                          metric.percentage == null
                            ? ''
                            : metric.percentage >= 0
                              ? 'positive-value'
                              : 'negative-value'
                        }>
                          {metric.percentage == null
                            ? 'Performance data pending'
                            : `${metric.percentage >= 0 ? '+' : ''}${metric.percentage.toFixed(2)}%`}
                        </strong>
                        <small>{metric.period}</small>
                      </div>
                    ))}
                  </div>
                  <div className="portfolio-performance-chart">
                    <div className="performance-chart-heading">
                      <strong>Monthly realized P&amp;L</strong>
                      <span>12 months</span>
                    </div>
                    {portfolioPerformanceLine.length > 1 ? (
                      <svg
                        viewBox="0 0 360 64"
                        role="img"
                        aria-label="Monthly realized profit and loss as a percentage of current equity"
                      >
                        <path
                          className={`performance-chart-line ${
                            portfolioPerformanceLine[portfolioPerformanceLine.length - 1] >= 0
                              ? 'positive'
                              : 'negative'
                          }`}
                          d={sparklinePath(portfolioPerformanceLine, 360, 60)}
                        />
                      </svg>
                    ) : (
                      <p>Performance history will build as trades close.</p>
                    )}
                  </div>
                  <small className="portfolio-performance-note">
                    Percentages are realized P&amp;L relative to current account equity. 7-day and 30-day values use week-to-date and month-to-date reporting windows.
                  </small>
                </article>

                <article className="panel recent-transactions">
                  <div className="panel-header">
                    <div>
                      <span className="panel-eyebrow">Account and trading ledger</span>
                      <h2>Recent Activity</h2>
                    </div>
                    <span>Latest movements</span>
                  </div>
                  <div className="transactions-table-wrap">
                    <table>
                      <thead><tr><th>Activity</th><th>Amount</th><th>Asset</th><th>Status</th><th>Date</th></tr></thead>
                      <tbody>
                        {!activityRows.length && <tr><td colSpan="5" className="empty-state">No recent account activity.</td></tr>}
                        {activityRows.map((tx) => {
                          const status = normalizeActivityStatus(tx.status);
                          return (
                            <tr key={`${tx.source}-${tx.id}`}>
                              <td><span className={`tx-type ${String(tx.type).toLowerCase().replace(/\s+/g, '-')}`}>{tx.type}</span></td>
                              <td>{formatMoney(tx.amount)}</td>
                              <td>{tx.symbol || 'USD'}</td>
                              <td><span className={`tx-status ${status.className}`}>{status.label}</span></td>
                              <td>{formatActivityDate(tx.date)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </article>
              </div>

              <div className="dashboard-column side">
                <article className="panel security-panel">
                  <div className="panel-header">
                    <div>
                      <span className="panel-eyebrow">Account protection</span>
                      <h2>Security &amp; Verification</h2>
                    </div>
                    <span>{securityCompletion}% of known checks</span>
                  </div>
                  <div className="security-progress"><span style={{ width: `${securityCompletion}%` }} /></div>
                  <div className="security-check-list">
                    {securityChecks.map((check) => (
                      <div className="security-check-row" key={check.label}>
                        <span><i className={`fas ${check.value ? 'fa-circle-check' : 'fa-circle-minus'}`} />{check.label}</span>
                        <strong className={check.value ? 'positive-value' : ''}>{check.status}</strong>
                      </div>
                    ))}
                    <div className="security-check-row"><span><i className="fas fa-layer-group" />KYC level</span><strong>{kycStatusLabel}</strong></div>
                  </div>
                  <p className="insight-disclaimer">Two-factor verification is not included in this completion score.</p>
                  <button type="button" className="inline-link" onClick={() => navigate('/kyc')}>Manage verification</button>
                </article>

                <article className="panel trust-panel">
                  <div className="panel-header"><div><span className="panel-eyebrow">Platform transparency</span><h2>Platform Security</h2></div></div>
                  <div className="trust-badge-list">
                    <span><i className="fas fa-shield-halved" /> Secure session active</span>
                    <span>
                      <i className={`fas ${window.location.protocol === 'https:' ? 'fa-lock' : 'fa-triangle-exclamation'}`} />
                      {window.location.protocol === 'https:' ? 'SSL protected connection' : 'SSL protection requires a secure connection'}
                    </span>
                    <span><i className="fas fa-chart-line" />
                      {marketUpdatedAt
                        ? `Market data refreshed ${marketUpdatedAt.toLocaleTimeString()}`
                        : 'Market data feed is updating'}
                    </span>
                    <span><i className="fas fa-server" /> Infrastructure monitoring is not displayed in this account view</span>
                  </div>
                  <p className="insight-disclaimer">Insurance, custody guarantees, and regulatory status are not represented by this dashboard. Confirm these directly with the service provider.</p>
                </article>

                <article className="panel copy-dashboard-panel">
                  <div className="panel-header">
                    <div><span className="panel-eyebrow">Social strategies</span><h2>Elite Traders</h2></div>
                    <span>{featuredTraders.length} profile{featuredTraders.length === 1 ? '' : 's'}</span>
                  </div>
                  <div className="copy-dashboard-stats">
                    <div>
                      <span>Recorded avg. monthly return</span>
                      <strong>
                        {profilesWithPerformance.length
                          ? `${(profilesWithPerformance.reduce((sum, trader) => sum + Number(trader.monthlyReturn), 0) / profilesWithPerformance.length).toFixed(1)}%`
                          : 'Performance data pending'}
                      </strong>
                    </div>
                    <div>
                      <span>Active follows</span>
                      <strong>
                        {copySummary.activeConnections
                          ? copySummary.activeConnections
                          : 'No active follows yet'}
                      </strong>
                    </div>
                  </div>
                  {featuredTraders.some((trader) => trader.isDemo) && (
                    <p className="trader-demo-disclaimer">
                      Start copy trading with experienced market participants and follow professionally managed trading strategies. Performance, risk metrics, and trader statistics are available within your trading dashboard.
                    </p>
                  )}
                  <div className="elite-trader-list">
                    {featuredTraders.map((trader) => {
                      const hasTraderStatistics =
                        Number(trader.totalTrades) > 0 &&
                        trader.winRate !== null &&
                        trader.winRate !== undefined &&
                        Number.isFinite(Number(trader.winRate));
                      const hasMonthlyReturn =
                        hasTraderStatistics &&
                        trader.monthlyReturn !== null &&
                        trader.monthlyReturn !== undefined &&
                        Number.isFinite(Number(trader.monthlyReturn));
                      return (
                        <div className="elite-trader-row" key={trader._id}>
                          {trader.avatarUrl ? (
                            <img src={trader.avatarUrl} alt="" loading="lazy" />
                          ) : (
                            <span className="elite-trader-avatar" aria-hidden="true">
                              {String(trader.fullName || 'T').trim().charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span>
                            <strong>{trader.fullName || 'Trader profile'}</strong>
                            <small>
                              {trader.isDemo
                                ? 'Illustrative profile · preview only'
                                : hasTraderStatistics
                                  ? `${Number(trader.winRate).toFixed(1)}% recorded win rate · ${trader.riskLevel || 'Risk profile available'}`
                                  : 'Trader statistics being updated'}
                            </small>
                            {!trader.isDemo && (
                              <small>
                                {Array.isArray(trader.specialties) && trader.specialties.length
                                  ? trader.specialties.slice(0, 2).join(' · ')
                                  : 'Strategy profile available'}
                              </small>
                            )}
                          </span>
                          <strong className={trader.isDemo ? '' : 'positive-value'}>
                            {trader.isDemo
                              ? 'Preview'
                              : hasMonthlyReturn
                                ? `${Number(trader.monthlyReturn).toFixed(1)}%`
                                : 'Updating'}
                          </strong>
                        </div>
                      );
                    })}
                    {!featuredTraders.length && <p className="market-empty">Strategy profiles are being prepared.</p>}
                  </div>
                  {copySummaryError && <p className="copy-dashboard-error">Trader profiles are refreshing. Please check back shortly.</p>}
                  <button type="button" className="inline-link" onClick={() => navigate('/copy-trading')}>View trader profiles</button>
                </article>

                <article className="panel wealth-tools-panel">
                  <div className="panel-header"><div><span className="panel-eyebrow">Account services</span><h2>Wealth Management</h2></div></div>
                  <div className="wealth-tool-list">
                    <button type="button" onClick={() => navigate('/upgrade')}><span><i className="fas fa-crown" /> Account tier</span><strong>{user.accountPlan || 'Starter'} <i className="fas fa-chevron-right" /></strong></button>
                    <button type="button" onClick={() => navigate('/purchase')}><span><i className="fas fa-list-check" /> Investment plans</span><strong>Browse <i className="fas fa-chevron-right" /></strong></button>
                    <div><span><i className="fas fa-piggy-bank" /> Retirement portfolio</span><strong>Not currently offered</strong></div>
                    <div><span><i className="fas fa-building-columns" /> Managed funds</span><strong>Not currently offered</strong></div>
                  </div>
                </article>

                <article className="panel buy-crypto-panel">
                  <div className="panel-header"><div><span className="panel-eyebrow">Secure checkout</span><h2>Instant Crypto Purchase</h2></div></div>
                  <form onSubmit={handleBuyCrypto} className="buy-btc-form">
                    <label htmlFor="coin">Asset</label>
                    <select id="coin" name="coin" value={buyForm.coin} onChange={handleBuyInputChange} required>
                      {supportedCoins.map((coin) => <option key={coin.symbol} value={coin.symbol}>{coin.name}</option>)}
                    </select>
                    <label htmlFor="amount">Amount (USD)</label>
                    <input id="amount" name="amount" type="number" min="10" step="1" value={buyForm.amount} onChange={handleBuyInputChange} placeholder="Minimum 10" required />
                    <div className="estimated-receive" aria-live="polite">
                      <span>Estimated Receive</span>
                      <strong>
                        {estimatedReceive == null
                          ? 'Quote updating'
                          : `${estimatedReceive.toFixed(6)} ${buyForm.coin}`}
                      </strong>
                    </div>
                    <label htmlFor="address">Wallet Address</label>
                    <input id="address" name="address" type="text" value={buyForm.address} onChange={handleBuyInputChange} placeholder="Destination wallet address" required />
                    <button type="submit" className="buy-btc-btn" disabled={buying}>{buying ? 'Processing...' : 'Generate Secure Invoice'}</button>
                    {buyStatus.text && <p className={`buy-status ${buyStatus.type}`}>{buyStatus.text}</p>}
                  </form>
                </article>
              </div>
            </section>

            <section className="panel recent-transactions">
              <div className="panel-header">
                <h2>Recent Transactions</h2>
                <span>Latest 12 account movements</span>
              </div>
              <div className="transactions-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Amount</th>
                      <th>Asset</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.length === 0 && (
                      <tr>
                        <td colSpan="5" className="empty-state">
                          No recent account activity.
                        </td>
                      </tr>
                    )}

                    {transactions.map((tx) => {
                      const status = normalizeActivityStatus(tx.status);
                      return (
                        <tr key={tx.id}>
                          <td>
                            <span className={`tx-type ${tx.type}`}>{tx.type}</span>
                          </td>
                          <td>{formatMoney(tx.amount)}</td>
                          <td>{tx.symbol || 'USD'}</td>
                          <td>
                            <span className={`tx-status ${status.className}`}>{status.label}</span>
                          </td>
                          <td>{formatActivityDate(tx.date)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <footer className="broker-terminal-footer">
              <div className="terminal-footer-brand">
                <strong>Asset Tradestop Pro Terminal</strong>
                <span>Execution, account custody, and compliance monitoring interface.</span>
              </div>
              <div className="terminal-footer-meta">
                <span>Support: support@cryptoassets.app</span>
                <span>Market hours: 24/7 digital markets</span>
                <span>Risk disclosure: Trading and digital assets involve risk.</span>
              </div>
            </footer>
          </section>
        </main>

        <aside className={`notification-panel${notificationPanelOpen ? ' open' : ''}`}>
          <header>
            <div className="notification-title-wrap">
              <h3>Notification Center</h3>
              <p>
                {unreadCount} unread updates • {notificationCounts.all} total
              </p>
            </div>
            <div className="notification-header-actions">
              <button type="button" onClick={markAllRead} disabled={notifications.length === 0}>
                Mark all read
              </button>
              <button type="button" onClick={closeNotifications} aria-label="Close notifications">
                <i className="fas fa-times" />
              </button>
            </div>
          </header>

          <div className="notification-tabs" role="tablist" aria-label="Notification filter tabs">
            {notificationTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={notificationFilter === tab.key}
                className={notificationFilter === tab.key ? 'active' : ''}
                onClick={() => setNotificationFilter(tab.key)}
              >
                <span>{tab.label}</span>
                <strong>{notificationCounts[tab.key]}</strong>
              </button>
            ))}
          </div>
          {notificationError && (
            <p className="notification-error" role="alert">
              {notificationError}
            </p>
          )}

          <ul>
            {filteredNotifications.length === 0 && (
              <li className="notification-empty">No notifications in this group.</li>
            )}
            {filteredNotifications.map((item) => (
              <li key={item.id} className={item.read ? 'read' : 'unread'}>
                <div>
                  <div className="notification-item-head">
                    <span className={`notification-type ${item.type || 'account'}`}>
                      {item.type || 'account'}
                    </span>
                    <h4>{item.title}</h4>
                  </div>
                  <p>{item.message}</p>
                  <small>{item.createdAt ? new Date(item.createdAt).toLocaleString() : '-'}</small>
                </div>
                {!item.read && (
                  <button type="button" onClick={() => markNotificationRead(item.id)}>
                    Mark read
                  </button>
                )}
              </li>
            ))}
          </ul>
        </aside>

        {showMenu && <div className="sidebar-overlay" onClick={handleOverlayClick}></div>}
        {notificationPanelOpen && (
          <div className="notification-overlay" onClick={closeNotifications}></div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
