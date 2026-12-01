import React, { useState } from 'react';
import {
  getCurrentUser,
  signInWithEmailAndPassword,
  signOut,
} from '../../lib/mongoCompat/shared';
import AdminSupport from './AdminSupport';
import AdminKYC from './AdminKYC';
import AdminUpgradePayments from './AdminUpgradePayments';
import SiteControls from './SiteControls';
import AdminOverview from './AdminOverview';
import AdminUsers from './AdminUsers';
import AdminTrading from './AdminTrading';
import AdminFinance from './AdminFinance';
import AdminNotifications from './AdminNotifications';
import AdminAudit from './AdminAudit';
import AdminSettings from './AdminSettings';
import AdminAnnouncements from './AdminAnnouncements';
import AdminCopyTrading from './AdminCopyTrading';
import AdminAlertCenter from './AdminAlertCenter';
import './AdminDashboard.css';
import './AdminDashboardEnhancements.css';

const SIDEBAR_ITEMS = [
  { key: 'overview', label: 'Overview', icon: 'fas fa-chart-line' },
  { key: 'chat', label: 'Chat Support', icon: 'fas fa-comments' },
  { key: 'kyc', label: 'KYC Verification', icon: 'fas fa-id-card' },
  { key: 'upgrade-payments', label: 'Upgrade Payments', icon: 'fas fa-coins' },
  { key: 'users', label: 'User Management', icon: 'fas fa-users' },
  { key: 'copy-trading', label: 'Copy Trading', icon: 'fas fa-copy' },
  { key: 'markets', label: 'Markets', icon: 'fas fa-chart-area' },
  { key: 'positions', label: 'Positions', icon: 'fas fa-layer-group' },
  { key: 'orders', label: 'Orders', icon: 'fas fa-exchange-alt' },
  { key: 'accounts', label: 'Accounts', icon: 'fas fa-wallet' },
  { key: 'deposits', label: 'Deposits', icon: 'fas fa-arrow-down' },
  { key: 'withdrawals', label: 'Withdrawals', icon: 'fas fa-arrow-up' },
  { key: 'ledger', label: 'Transaction Ledger', icon: 'fas fa-list-alt' },
  { key: 'site', label: 'Site Controls', icon: 'fas fa-cogs' },
  { key: 'notifications', label: 'Notifications', icon: 'fas fa-bell' },
  { key: 'audit', label: 'Audit Logs', icon: 'fas fa-clipboard-list' },
  { key: 'announcements', label: 'Announcements', icon: 'fas fa-bullhorn' },
  { key: 'settings', label: 'Settings', icon: 'fas fa-sliders-h' },
];

function AdminDashboard() {
  // State variables
  const [authUser, setAuthUser] = useState(null);
  const [admin, setAdmin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('admin-theme') || 'light');

  React.useEffect(() => {
    localStorage.setItem('admin-theme', theme);
  }, [theme]);

  React.useEffect(() => {
    const user = getCurrentUser();
    setAuthUser(user);
    setAdmin(Boolean(user && user.role === 'admin'));
    setError(user && user.role !== 'admin' ? 'You are not an admin.' : '');
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const result = await signInWithEmailAndPassword(null, email, password);
      const user = result?.user || getCurrentUser();
      setAuthUser(user);
      setAdmin(Boolean(user && user.role === 'admin'));
      if (!user || user.role !== 'admin') {
        setError('You are not an admin.');
      }
    } catch (err) {
      setError(err.message || 'Login failed.');
    }
  };

  const handleLogout = async () => {
    await signOut();
    setAuthUser(null);
    setAdmin(false);
    setEmail('');
    setPassword('');
  };

  if (!authUser || !admin) {
    return (
      <div className="admin-login-bg">
        <div className="admin-login-box">
          <h2 className="admin-login-title">Admin Login</h2>
          <form onSubmit={handleLogin}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Admin email"
              className="admin-login-input"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="admin-login-input"
              required
            />
            <button type="submit" className="admin-login-btn">
              Login
            </button>
          </form>
          {error && <div style={{ color: '#dc3545', marginTop: 12 }}>{error}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <aside className={`admin-sidebar${sidebarOpen ? ' open' : ''}`}>
        <div className="admin-sidebar-header">
          <span className="admin-logo">Crypto Assets Tradestop</span>
          <button
            className="admin-sidebar-toggle"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle Sidebar"
          >
            <i className="fas fa-bars"></i>
          </button>
        </div>
        <nav className="admin-sidebar-nav">
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.key}
              className={`admin-sidebar-link${activeTab === item.key ? ' active' : ''}`}
              onClick={() => {
                setActiveTab(item.key);
                setSidebarOpen(false);
              }}
            >
              <i className={item.icon}></i>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <button className="admin-logout-btn" onClick={handleLogout}>
          <i className="fas fa-sign-out-alt"></i> Logout
        </button>
      </aside>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div className="admin-sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>
      )}

      {/* Main Content */}
      <main className={`admin-main-content ${theme}`} data-admin-theme={theme}>
        <header className={`admin-main-header ${theme}`}>
          <button
            className="admin-sidebar-toggle mobile"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open Sidebar"
          >
            <i className="fas fa-bars"></i>
          </button>
          <div className="admin-header-title"><span>Operations Center</span><h1>{SIDEBAR_ITEMS.find((i) => i.key === activeTab)?.label || 'Admin'}</h1></div>
          <AdminAlertCenter theme={theme} />
          <button type="button" className="admin-theme-toggle" onClick={() => setTheme((value) => value === 'light' ? 'dark' : 'light')} aria-label="Toggle admin theme">{theme === 'light' ? '☾' : '☀'}</button>
        </header>
        <section className="admin-panel-content">
          {activeTab === 'overview' && <AdminOverview />}
          {activeTab === 'chat' && <AdminSupport />}
          {activeTab === 'kyc' && <AdminKYC />}
          {activeTab === 'upgrade-payments' && <AdminUpgradePayments />}
          {activeTab === 'users' && <AdminUsers />}
          {activeTab === 'markets' && <AdminTrading mode="markets" />}
          {activeTab === 'positions' && <AdminTrading mode="positions" />}
          {activeTab === 'orders' && <AdminTrading mode="orders" />}
          {activeTab === 'accounts' && <AdminTrading mode="accounts" />}
          {activeTab === 'deposits' && <AdminFinance mode="deposits" />}
          {activeTab === 'withdrawals' && <AdminFinance mode="withdrawals" />}
          {activeTab === 'ledger' && <AdminFinance mode="ledger" />}
          {activeTab === 'site' && <SiteControls />}
          {activeTab === 'notifications' && <AdminNotifications />}
          {activeTab === 'audit' && <AdminAudit />}
          {activeTab === 'announcements' && <AdminAnnouncements />}
          {activeTab === 'settings' && <AdminSettings />}
          {activeTab === 'copy-trading' && <AdminCopyTrading />}
        </section>
      </main>
    </div>
  );
}

export default AdminDashboard;
