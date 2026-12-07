import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  API_BASE,
  apiRequest,
  getCurrentUser,
  getStoredAuthToken,
  signOut,
} from '../../lib/mongoCompat/shared';
import { ThemeContext } from '../../context/ThemeContext';
import './CopyTradingPage.css';

const request = async (method, path, body) => {
  const data = await apiRequest(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getStoredAuthToken()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { data };
};

const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
};

const toAbsoluteImageUrl = (value) => {
  const imageUrl = String(value || '').trim();
  if (!imageUrl) return '';
  try {
    return new URL(imageUrl).toString();
  } catch {
    return `${API_BASE}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
  }
};

const sidebarSections = [
  {
    title: 'MAIN',
    items: ['Dashboard', 'Profile'],
  },
  {
    title: 'FINANCE',
    items: ['Deposit', 'Withdraw', 'Transactions', 'Transfer Funds'],
  },
  {
    title: 'INVESTMENTS',
    items: ['Trading Plans', 'My Plans', 'Profit History'],
  },
  {
    title: 'SERVICES',
    items: ['Trading Platform', 'Copy Trading', 'Bot Trading', 'Referrals'],
  },
];

const sidebarIconMap = {
  Dashboard: '⌂',
  Profile: '◔',
  Deposit: '↓',
  Withdraw: '↑',
  Transactions: '↺',
  'Transfer Funds': '⇄',
  'Trading Plans': '▦',
  'My Plans': '▣',
  'Profit History': '↗',
  'Trading Platform': '◫',
  'Copy Trading': '⎘',
  'Bot Trading': '⚙',
  Referrals: '◎',
};

const formatMoney = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .map((item) => item[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const CopyTradingPage = () => {
  const user = getCurrentUser();
  const { theme, toggleTheme } = useContext(ThemeContext);
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMeta, setUserMeta] = useState({
    fullName: user?.displayName || user?.name || user?.fullName || '',
    email: user?.email || '',
    profileImageUrl: user?.profile?.profileImageUrl || '',
    balances: user?.balances || {},
  });
  const [topTraders, setTopTraders] = useState([]);
  const [myCopy, setMyCopy] = useState([]);
  const [simulatedTrades, setSimulatedTrades] = useState([]);
  const [simulatedPerformance, setSimulatedPerformance] = useState({
    totalTrades: 0,
    wins: 0,
    losses: 0,
    simulatedPnl: 0,
  });
  const [activeRisk, setActiveRisk] = useState('all');
  const [search, setSearch] = useState('');
  const [copyAmount, setCopyAmount] = useState('300');
  const [status, setStatus] = useState('');
  const [activeTraderProfile, setActiveTraderProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [executingTraderId, setExecutingTraderId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const profileMenuRef = useRef(null);
  const mobileProfileMenuRef = useRef(null);

  const navRouteMap = {
    Dashboard: '/dashboard',
    Profile: '/profile',
    Deposit: '/wallet',
    Withdraw: '/withdraw',
    Transactions: '/transactions',
    'Transfer Funds': '/transfer-funds',
    'Trading Plans': '/trading-plans',
    'My Plans': '/my-plans',
    'Profit History': '/profit-history',
    'Trading Platform': '/trading',
    'Copy Trading': '/copy-trading',
    'Bot Trading': '/signals',
    Referrals: '/referrals',
  };

  const reload = async () => {
    const [topResult, myResult, tradeResult] = await Promise.allSettled([
      api.get('/copy-trading/top-traders?limit=70'),
      api.get('/copy-trading/my'),
      api.get('/copy-trading/my/trades'),
    ]);

    setTopTraders(
      topResult.status === 'fulfilled' && Array.isArray(topResult.value.data.traders)
        ? topResult.value.data.traders
        : []
    );
    setMyCopy(
      myResult.status === 'fulfilled' && Array.isArray(myResult.value.data.connections)
        ? myResult.value.data.connections
        : []
    );
    if (tradeResult.status === 'fulfilled') {
      setSimulatedTrades(Array.isArray(tradeResult.value.data.trades) ? tradeResult.value.data.trades : []);
      setSimulatedPerformance(tradeResult.value.data.performance || {
        totalTrades: 0,
        wins: 0,
        losses: 0,
        simulatedPnl: 0,
      });
    }
    const failedResult = [topResult, myResult, tradeResult].find((result) => result.status === 'rejected');
    if (failedResult) {
      setStatus(failedResult.reason?.message || 'Unable to load copy-trading data.');
    }
  };

  useEffect(() => {
    let mounted = true;

    Promise.allSettled([api.get('/trading/account'), api.get('/notifications')]).then(
      ([accountResult, notificationResult]) => {
        if (!mounted) return;
        if (accountResult.status === 'fulfilled') {
          setUserMeta((current) => ({
            ...current,
            balances: { USD: accountResult.value.data.account?.balance || 0 },
          }));
        } else {
          setStatus(accountResult.reason?.message || 'Unable to load trading account.');
        }

        if (notificationResult.status === 'fulfilled') {
          setNotifications(notificationResult.value.data.notifications || []);
        } else {
          setStatus(notificationResult.reason?.message || 'Unable to load notifications.');
        }
      }
    );

    reload();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onDocClick = (event) => {
      const inDesktopMenu = profileMenuRef.current?.contains(event.target);
      const inMobileMenu = mobileProfileMenuRef.current?.contains(event.target);
      if (!inDesktopMenu && !inMobileMenu) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    let mounted = true;

    const timer = setInterval(async () => {
      try {
        const { data: notifs } = await api.get('/notifications');
        if (mounted) setNotifications(notifs.notifications || []);
      } catch (error) {
        if (mounted) setStatus(error.message || 'Unable to refresh notifications.');
      }
    }, 30000);

    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  const displayName = userMeta.fullName || user?.displayName || user?.name || user?.fullName || 'Trader';
  const displayEmail = userMeta.email || user?.email || '';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const profileImageSrc = toAbsoluteImageUrl(
    userMeta.profileImageUrl || user?.profile?.profileImageUrl || ''
  );

  const unreadCount = notifications.filter((item) => !item.read).length;
  const notifBadgeLabel = unreadCount > 9 ? '9+' : `${unreadCount}`;
  const balanceUsd = Number(userMeta.balances?.USD || 0);

  const hasDemoTraders = topTraders.some((trader) => trader.isDemo);
  const activeCopies = myCopy.filter((item) => item.status === 'active').length;
  const totalAlloc = myCopy.reduce((sum, item) => sum + Number(item.amountPerTrade || 0), 0);

  const avgFollowedRoi =
    myCopy.length === 0
      ? 0
      : myCopy.reduce((sum, item) => sum + Number(item.traderProfile?.monthlyReturn || 0), 0) /
        myCopy.length;

  const filteredTraders = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return topTraders.filter((trader) => {
      const riskMatch = activeRisk === 'all' || trader.riskLevel === activeRisk;
      if (!riskMatch) return false;

      if (!keyword) return true;
      const haystack = `${trader.fullName} ${trader.specialties?.join(' ') || ''}`.toLowerCase();
      return haystack.includes(keyword);
    });
  }, [activeRisk, search, topTraders]);

  const featuredTraders = useMemo(() => filteredTraders.slice(0, 3), [filteredTraders]);

  const followedTraderIds = new Set(myCopy.map((item) => String(item.trader?._id || item.trader)));

  const follow = async (traderId) => {
    if (topTraders.some((trader) => trader.isDemo && String(trader._id) === String(traderId))) {
      setStatus('Preview profiles are illustrative and cannot be copied.');
      return;
    }
    const amountPerTrade = Number(copyAmount || 0);
    if (!Number.isFinite(amountPerTrade) || amountPerTrade < 50) {
      setStatus('Minimum copy amount per trade is $50.');
      return;
    }

    try {
      setExecutingTraderId(traderId);
      await api.post('/copy-trading/follow', { traderId, amountPerTrade });
      setStatus('Copy request submitted. It will activate only after administrator approval.');
      await reload();
    } catch (error) {
      setStatus(error.message || 'Unable to activate copy relationship.');
    } finally {
      setExecutingTraderId('');
    }
  };

  const changeState = async (id, currentStatus) => {
    const statusMap = {
      active: 'paused',
      paused: 'active',
      stopped: 'active',
    };
    const nextStatus = statusMap[currentStatus] || 'active';

    try {
      await api.patch(`/copy-trading/${id}`, { status: nextStatus });
      setStatus(`Copy connection moved to ${nextStatus}.`);
      await reload();
    } catch (error) {
      setStatus(error.message || 'Unable to update copy connection.');
    }
  };

  const loadTraderProfile = async (traderId) => {
    try {
      setLoadingProfile(true);
      const { data } = await api.get(`/copy-trading/trader/${traderId}`);
      setActiveTraderProfile(data.trader);
      setReviewRating(5);
      setReviewComment('');
    } catch (error) {
      setStatus(error.message || 'Unable to load trader profile.');
    } finally {
      setLoadingProfile(false);
    }
  };

  const submitReview = async () => {
    if (!activeTraderProfile) return;
    try {
      setSubmittingReview(true);
      await api.post(`/copy-trading/trader/${activeTraderProfile._id}/reviews`, {
        rating: Number(reviewRating),
        comment: reviewComment,
      });
      setStatus('Your review has been submitted.');
      await loadTraderProfile(activeTraderProfile._id);
    } catch (error) {
      setStatus(error.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const isItemActive = (item) => {
    const target = navRouteMap[item] || '/dashboard';
    return location.pathname === target;
  };

  const handleNavClick = (item) => {
    navigate(navRouteMap[item] || '/dashboard');
    setMobileMenuOpen(false);
  };

  const goTo = (path) => navigate(path);

  const logoutFromMenu = async () => {
    await signOut();
    navigate('/login');
  };

  const markNotificationRead = async (notificationId) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`);
      setNotifications((prev) =>
        prev.map((item) => (item._id === notificationId ? { ...item, read: true } : item))
      );
    } catch (error) {
      setStatus(error.message || 'Unable to mark notification as read.');
    }
  };

  return (
    <div className="st-dashboard-wrap">
      <aside className={`st-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="st-sidebar-brand">
          <span>Swift Trade</span>
          <button
            className="st-sidebar-close"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
          >
            ×
          </button>
        </div>
        <div className="st-user-card">
          <div className="st-avatar">
            {profileImageSrc ? <img src={profileImageSrc} alt={displayName} /> : initials}
          </div>
          <strong>{displayName}</strong>
          <span>online</span>
          <div className="st-mini-balance">
            <span>Balance</span>
            <strong>${formatMoney(balanceUsd)}</strong>
          </div>
        </div>

        {sidebarSections.map((section) => (
          <div key={section.title} className="st-nav-group">
            <div className="st-nav-title">{section.title}</div>
            {section.items.map((item) => (
              <button
                key={item}
                className={`st-nav-item ${isItemActive(item) ? 'active' : ''}`}
                onClick={() => handleNavClick(item)}
              >
                <span className="st-item-icon">{sidebarIconMap[item] || '•'}</span>
                {item}
              </button>
            ))}
          </div>
        ))}

        <div className="st-help-card">
          <div>Need Help?</div>
          <span>Our support team is available 24/7</span>
          <button onClick={() => goTo('/chat')}>Contact Support</button>
        </div>
      </aside>

      <main className="st-main">
        {mobileMenuOpen && (
          <button
            className="st-mobile-overlay"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          />
        )}

        <div className="st-mobile-strip" aria-hidden="true">
          <button className="st-mobile-menu" onClick={() => setMobileMenuOpen((prev) => !prev)}>
            ☰
          </button>
          <div className="st-mobile-brand">Swift Trade</div>
          <div className="st-mobile-icons">
            <button className="st-icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? '☼' : '◐'}
            </button>
            <button
              className="st-icon-btn st-bell-btn"
              onClick={() => setNotifOpen((prev) => !prev)}
            >
              🔔
              <span className={`st-bell-badge ${unreadCount === 0 ? 'zero' : ''}`}>
                {notifBadgeLabel}
              </span>
            </button>
            <button
              className="st-mobile-avatar st-mobile-avatar-btn"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
            >
              {profileImageSrc ? <img src={profileImageSrc} alt={displayName} /> : initials}
            </button>
          </div>
        </div>

        {profileMenuOpen && (
          <div className="st-profile-menu st-profile-menu-mobile" ref={mobileProfileMenuRef}>
            <div className="st-profile-menu-head">
              <strong>{displayName}</strong>
              <span>{displayEmail}</span>
            </div>
            <button onClick={() => goTo('/profile')}>My Profile</button>
            <button onClick={() => goTo('/transactions')}>Transaction History</button>
            <button onClick={() => goTo('/chat')}>Support</button>
            <button className="danger" onClick={logoutFromMenu}>
              Logout
            </button>
          </div>
        )}

        {notifOpen && (
          <div className="st-notification-panel st-notification-panel-mobile">
            <div className="st-notification-head">
              <strong>Notifications</strong>
              <span>{unreadCount} unread</span>
            </div>
            <div className="st-notification-list">
              {notifications.length === 0 ? (
                <p className="st-notification-empty">No announcements yet.</p>
              ) : (
                notifications.slice(0, 8).map((notification) => (
                  <button
                    key={notification._id}
                    className={`st-notification-item ${notification.read ? 'read' : 'unread'}`}
                    onClick={() => markNotificationRead(notification._id)}
                  >
                    <strong>{notification.title}</strong>
                    <span>{notification.body}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <header className="st-topbar">
          <div className="st-topbar-left st-topbar-left-empty" />
          <div className="st-topbar-right">
            <div className="st-top-icons">
              <button className="st-icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
                {theme === 'dark' ? '☼' : '◐'}
              </button>
              <button className="st-chip-btn">KYC</button>
              <button
                className="st-icon-btn st-bell-btn"
                aria-label="Notifications"
                onClick={() => setNotifOpen((prev) => !prev)}
              >
                🔔
                <span className={`st-bell-badge ${unreadCount === 0 ? 'zero' : ''}`}>
                  {notifBadgeLabel}
                </span>
              </button>
            </div>
            {notifOpen && (
              <div className="st-notification-panel st-notification-panel-desktop">
                <div className="st-notification-head">
                  <strong>Notifications</strong>
                  <span>{unreadCount} unread</span>
                </div>
                <div className="st-notification-list">
                  {notifications.length === 0 ? (
                    <p className="st-notification-empty">No announcements yet.</p>
                  ) : (
                    notifications.slice(0, 8).map((notification) => (
                      <button
                        key={notification._id}
                        className={`st-notification-item ${notification.read ? 'read' : 'unread'}`}
                        onClick={() => markNotificationRead(notification._id)}
                      >
                        <strong>{notification.title}</strong>
                        <span>{notification.body}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
            <div className="st-top-user">
              <div className="st-top-user-wrap" ref={profileMenuRef}>
                <button
                  className="st-top-user-btn"
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                >
                  <span>
                    {profileImageSrc ? <img src={profileImageSrc} alt={displayName} /> : initials}
                  </span>
                  <strong>{displayName}</strong>
                </button>
                {profileMenuOpen && (
                  <div className="st-profile-menu">
                    <div className="st-profile-menu-head">
                      <strong>{displayName}</strong>
                      <span>{displayEmail}</span>
                    </div>
                    <button onClick={() => goTo('/profile')}>My Profile</button>
                    <button onClick={() => goTo('/transactions')}>Transaction History</button>
                    <button onClick={() => goTo('/chat')}>Support</button>
                    <button className="danger" onClick={logoutFromMenu}>
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="copy-layout-grid">
          <section className="copy-main-col">
            <section className="st-card copy-hero-card">
              <div>
                <h1>Copy Trading</h1>
                <p>
                  Explore trader profiles, review performance, and manage eligible copy connections.
                  This platform currently uses paper-trading execution only.
                </p>
              </div>
              <div className="copy-hero-alloc">
                <label htmlFor="copyAllocInput">Amount Per Trade</label>
                <input
                  id="copyAllocInput"
                  type="number"
                  min="50"
                  value={copyAmount}
                  onChange={(e) => setCopyAmount(e.target.value)}
                />
              </div>
            </section>
            {hasDemoTraders && (
              <p className="copy-demo-notice">
                Sample profiles use illustrative metrics and are for preview only. They are not
                actual traders, their performance is not verified, and they cannot be copied.
              </p>
            )}

            <section className="copy-metric-grid">
              <article className="copy-metric-card">
                <span>Available Traders</span>
                <strong>{topTraders.length}</strong>
              </article>
              <article className="copy-metric-card">
                <span>Active Connections</span>
                <strong>{activeCopies}</strong>
              </article>
              <article className="copy-metric-card">
                <span>Total Allocation</span>
                <strong>${formatMoney(totalAlloc)}</strong>
              </article>
              <article className="copy-metric-card">
                <span>Avg Followed Monthly Return</span>
                <strong>{avgFollowedRoi.toFixed(2)}%</strong>
              </article>
            </section>

            <section className="copy-feature-strip">
              {featuredTraders.map((trader) => (
                <article key={trader._id} className="st-card copy-feature-card">
                  <div className="copy-feature-top">
                    <div className="copy-feature-avatar">
                      {trader.avatarUrl ? (
                        <img src={toAbsoluteImageUrl(trader.avatarUrl)} alt={trader.fullName} />
                      ) : (
                        initialsFromName(trader.fullName)
                      )}
                    </div>
                    <div>
                      <strong>{trader.fullName}</strong>
                      <span>{Number(trader.followers || 0).toLocaleString()} followers</span>
                    </div>
                    {trader.isDemo && <b className="copy-demo-badge">Preview profile</b>}
                    {trader.verified && <b className="copy-verified-badge">Verified</b>}
                  </div>
                  <p>{trader.specialties?.join(' · ') || 'No specialties listed'}</p>
                </article>
              ))}
            </section>

            <section className="st-card copy-discovery-card">
              <div className="copy-discovery-head">
                <h3>Discover Traders</h3>
                <div className="copy-risk-tabs">
                  {['all', 'low', 'medium', 'high'].map((risk) => (
                    <button
                      key={risk}
                      type="button"
                      className={activeRisk === risk ? 'active' : ''}
                      onClick={() => setActiveRisk(risk)}
                    >
                      {risk === 'all'
                        ? 'All Risk Levels'
                        : `${risk[0].toUpperCase()}${risk.slice(1)} Risk`}
                    </button>
                  ))}
                </div>
              </div>

              <label className="copy-search-box">
                <span>Search traders</span>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or strategy"
                />
              </label>

              <div className="copy-trader-grid">
                {filteredTraders.map((trader) => (
                  <article key={trader._id} className="copy-trader-card">
                    <div className="copy-trader-head">
                      <div className="copy-trader-avatar">
                        {trader.avatarUrl ? (
                          <img src={toAbsoluteImageUrl(trader.avatarUrl)} alt={trader.fullName} />
                        ) : (
                          initialsFromName(trader.fullName)
                        )}
                      </div>
                      <div>
                        <div className="copy-name-row">
                          <strong>{trader.fullName}</strong>
                          {trader.verified && <b className="copy-verified-badge">Verified</b>}
                          {trader.isDemo && <b className="copy-demo-badge">Preview</b>}
                        </div>
                        <span>{trader.specialties?.join(' · ') || 'No specialties listed'}</span>
                      </div>
                      <i className={`copy-risk-badge ${trader.riskLevel || 'medium'}`}>
                        {trader.riskLevel || 'medium'}
                      </i>
                    </div>

                    <div className="copy-trader-stats">
                      <div>
                        <span>Rating</span>
                        <strong>
                          {trader.reviewCount
                            ? `${Number(trader.rating).toFixed(1)} / 5`
                            : 'Not rated'}
                        </strong>
                      </div>
                      <div>
                        <span>Followers</span>
                        <strong>{Number(trader.followers || 0).toLocaleString()}</strong>
                      </div>
                      <div>
                        <span>Total Trades</span>
                        <strong>{Number(trader.totalTrades || 0).toLocaleString()}</strong>
                      </div>
                      <div>
                        <span>Total Profit</span>
                        <strong>${formatMoney(trader.totalProfit)}</strong>
                      </div>
                      <div>
                        <span>Win Rate</span>
                        <strong>{Number(trader.winRate || 0).toFixed(2)}%</strong>
                      </div>
                      <div>
                        <span>Monthly Return</span>
                        <strong>{Number(trader.monthlyReturn || 0).toFixed(2)}%</strong>
                      </div>
                    </div>

                    <p>{trader.bio || 'No biography has been provided for this trader.'}</p>

                    <div className="copy-trader-actions">
                      <button type="button" onClick={() => loadTraderProfile(trader._id)}>
                        View Trader Profile
                      </button>
                      <button
                        type="button"
                        className="copy-follow-btn"
                        disabled={trader.isDemo || executingTraderId === trader._id}
                        onClick={() => follow(trader._id)}
                      >
                        {trader.isDemo
                          ? 'Preview only'
                          : followedTraderIds.has(String(trader._id))
                          ? 'Request Submitted'
                          : executingTraderId === trader._id
                            ? 'Connecting...'
                            : 'Start Copying'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="st-card copy-connections-card">
              <div className="copy-connections-head">
                <h3>My Copy Connections</h3>
                <span>{myCopy.length} total</span>
              </div>

              <div className="copy-connections-list">
                {myCopy.length === 0 ? (
                  <p className="copy-empty">No copy connection yet. Start by following a trader.</p>
                ) : (
                  myCopy.map((relation) => (
                    <article key={relation._id} className="copy-connection-item">
                      <div>
                        <strong>{relation.trader?.fullName || 'Trader'}</strong>
                        <span>
                          ${formatMoney(relation.amountPerTrade)} requested allocation
                          {relation.status === 'pending'
                            ? ' · awaiting administrator approval'
                            : relation.status === 'rejected'
                              ? ' · request rejected'
                              : ' · administrator-managed simulated copy trading'}
                        </span>
                      </div>
                      <div className="copy-connection-actions">
                        <i className={`copy-state-badge ${relation.status}`}>{relation.status}</i>
                        {['active', 'paused'].includes(relation.status) && (
                          <button
                            type="button"
                            onClick={() => changeState(relation._id, relation.status)}
                          >
                            {relation.status === 'active' ? 'Pause' : 'Resume'}
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
            <section className="st-card copy-connections-card">
              <div className="copy-connections-head">
                <h3>Simulated Copy Trading History</h3>
                <span>{simulatedTrades.length} total</span>
              </div>
              <div className="copy-simulated-summary">
                <span><small>Wins</small><strong>{simulatedPerformance.wins}</strong></span>
                <span><small>Losses</small><strong>{simulatedPerformance.losses}</strong></span>
                <span><small>Simulated P/L</small><strong>{formatMoney(simulatedPerformance.simulatedPnl)}</strong></span>
              </div>
              <div className="copy-connections-list">
                {simulatedTrades.length === 0 ? (
                  <p className="copy-empty">No simulated trades have been created for this account yet.</p>
                ) : (
                  simulatedTrades.map((trade) => (
                    <article key={trade._id} className="copy-connection-item">
                      <div>
                        <strong>{trade.symbol} · {String(trade.direction).toUpperCase()}</strong>
                        <span>
                          Entry {formatMoney(trade.entryPrice)} · Allocation {formatMoney(trade.simulatedAllocation)}
                        </span>
                      </div>
                      <div className="copy-connection-actions">
                        <i className={`copy-state-badge ${trade.status}`}>{trade.status}</i>
                        {trade.status === 'completed' && (
                          <i className={`copy-state-badge ${trade.outcome === 'won' ? 'active' : 'stopped'}`}>
                            {trade.outcome === 'won' ? 'Won' : 'Lost'} · {formatMoney(trade.simulatedPnl)}
                          </i>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
            {status && <p className="copy-status-msg">{status}</p>}
          </section>
        </div>

        {(loadingProfile || activeTraderProfile) && (
          <div className="copy-profile-modal-wrap" role="dialog" aria-modal="true">
            <button
              type="button"
              className="copy-profile-overlay"
              onClick={() => setActiveTraderProfile(null)}
            />
            <section className="copy-profile-modal st-card">
              {loadingProfile || !activeTraderProfile ? (
                <p className="copy-profile-loading">Loading trader profile...</p>
              ) : (
                <>
                  <div className="copy-profile-head">
                    <div className="copy-profile-identity">
                      <div className="copy-profile-avatar">
                        {activeTraderProfile.avatarUrl ? (
                          <img
                            src={toAbsoluteImageUrl(activeTraderProfile.avatarUrl)}
                            alt={activeTraderProfile.fullName}
                          />
                        ) : (
                          initialsFromName(activeTraderProfile.fullName)
                        )}
                      </div>
                      <div>
                        <div className="copy-name-row">
                          <h3>{activeTraderProfile.fullName}</h3>
                          {activeTraderProfile.verified && (
                            <b className="copy-verified-badge">Verified</b>
                          )}
                          {activeTraderProfile.isDemo && (
                            <b className="copy-demo-badge">Preview profile</b>
                          )}
                        </div>
                        <p>{activeTraderProfile.bio || 'No biography has been provided for this trader.'}</p>
                        <span className="copy-profile-meta">
                          Joined{' '}
                          {new Date(activeTraderProfile.joinedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                    <button type="button" onClick={() => setActiveTraderProfile(null)}>
                      Close
                    </button>
                  </div>
                  {activeTraderProfile.isDemo && (
                    <p className="copy-demo-notice copy-profile-demo-notice">
                      Preview data only. This profile, its trading history, and its performance
                      figures are illustrative and are not connected to an actual trader account.
                    </p>
                  )}

                  <div className="copy-profile-summary-band">
                    <article>
                      <span>Risk Profile</span>
                      <strong>{activeTraderProfile.stats?.riskLevel}</strong>
                    </article>
                    <article>
                      <span>Avg Hold</span>
                      <strong>
                        {activeTraderProfile.stats?.totalTrades
                          ? `${Number(activeTraderProfile.stats.avgHoldHours || 0).toFixed(1)}h`
                          : '—'}
                      </strong>
                    </article>
                    <article>
                      <span>Specialties</span>
                      <strong>
                        {(activeTraderProfile.specialties || []).slice(0, 2).join(' · ') || 'N/A'}
                      </strong>
                    </article>
                  </div>

                  <div className="copy-profile-metric-grid">
                    <article>
                      <span>Followers</span>
                      <strong>
                        {Number(activeTraderProfile.stats?.followers || 0).toLocaleString()}
                      </strong>
                    </article>
                    <article>
                      <span>Active Followers</span>
                      <strong>
                        {Number(activeTraderProfile.stats?.activeFollowers || 0).toLocaleString()}
                      </strong>
                    </article>
                    <article>
                      <span>Total Trades</span>
                      <strong>
                        {Number(activeTraderProfile.stats?.totalTrades || 0).toLocaleString()}
                      </strong>
                    </article>
                    <article>
                      <span>Total Profit</span>
                      <strong>${formatMoney(activeTraderProfile.stats?.totalProfit)}</strong>
                    </article>
                    <article>
                      <span>Win Rate</span>
                      <strong>{Number(activeTraderProfile.stats?.winRate || 0).toFixed(2)}%</strong>
                    </article>
                    <article>
                      <span>Monthly Return</span>
                      <strong>
                        {Number(activeTraderProfile.stats?.monthlyReturn || 0).toFixed(2)}%
                      </strong>
                    </article>
                    <article>
                      <span>Max Drawdown</span>
                      <strong>
                        {activeTraderProfile.stats?.maxDrawdown == null
                          ? '—'
                          : `${Number(activeTraderProfile.stats.maxDrawdown).toFixed(2)}%`}
                      </strong>
                    </article>
                    <article>
                      <span>Sharpe Ratio</span>
                      <strong>
                        {activeTraderProfile.stats?.sharpeRatio == null
                          ? '—'
                          : Number(activeTraderProfile.stats.sharpeRatio).toFixed(2)}
                      </strong>
                    </article>
                  </div>

                  <div className="copy-profile-performance">
                    <h4>6-Month Performance</h4>
                    <div className="copy-performance-bars">
                      {(activeTraderProfile.performance || []).map((item) => {
                        const pct = Math.min(100, Math.abs(Number(item.return || 0)) * 3.5);
                        return (
                          <div key={item.month}>
                            <span>{item.month}</span>
                            <i>
                              <b
                                className={Number(item.return) < 0 ? 'negative' : 'positive'}
                                style={{ width: `${pct}%` }}
                              />
                            </i>
                            <strong>{Number(item.return || 0).toFixed(2)}%</strong>
                          </div>
                        );
                      })}
                      {(activeTraderProfile.performance || []).length === 0 && (
                        <p className="copy-review-empty">No closed-trade performance history is available yet.</p>
                      )}
                    </div>
                  </div>

                  <div className="copy-profile-reviews">
                    <h4>Client Reviews</h4>
                    <div className="copy-review-list">
                      {(activeTraderProfile.reviews || []).length === 0 ? (
                        <p className="copy-review-empty">
                          {activeTraderProfile.isDemo
                            ? 'Preview profiles do not contain verified client reviews.'
                            : 'No authentic reviews have been submitted yet.'}
                        </p>
                      ) : (
                        (activeTraderProfile.reviews || []).map((review) => (
                          <article key={review.id} className="copy-review-card">
                            <div className="copy-review-head">
                              <div>
                                <strong>{review.reviewer}</strong>
                                <span>{review.role}</span>
                              </div>
                              <div className="copy-review-rating">
                                {'★'.repeat(Number(review.rating || 0))}
                              </div>
                            </div>
                            <p>{review.message}</p>
                            <small>
                              {new Date(review.date).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </small>
                          </article>
                        ))
                      )}
                    </div>
                    {activeTraderProfile.canReview && (
                      <form
                        className="copy-review-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          submitReview();
                        }}
                      >
                        <label>
                          Your rating
                          <select
                            value={reviewRating}
                            onChange={(event) => setReviewRating(event.target.value)}
                          >
                            {[5, 4, 3, 2, 1].map((rating) => (
                              <option key={rating} value={rating}>
                                {rating} {rating === 1 ? 'star' : 'stars'}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Your review
                          <textarea
                            minLength={12}
                            maxLength={500}
                            value={reviewComment}
                            onChange={(event) => setReviewComment(event.target.value)}
                            placeholder="Share your experience with this trader"
                            required
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={submittingReview || reviewComment.trim().length < 12}
                        >
                          {submittingReview ? 'Submitting…' : 'Submit review'}
                        </button>
                      </form>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

export default CopyTradingPage;

