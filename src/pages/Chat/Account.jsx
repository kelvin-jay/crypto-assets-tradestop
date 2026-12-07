import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaArrowRight,
  FaBell,
  FaChartLine,
  FaCheckCircle,
  FaCreditCard,
  FaIdCard,
  FaLock,
  FaRedoAlt,
  FaUser,
  FaWallet,
} from 'react-icons/fa';
import mongoCompat from '../../lib/mongoCompat/compatApp.js';
import './Account.css';

const initialAccount = (authUser) => ({
  name: authUser?.displayName || '',
  email: authUser?.email || '',
  phone: authUser?.phoneNumber || '',
  address: '',
});

const accountLinks = [
  {
    title: 'Profile & security',
    description: 'Update your personal details and password.',
    action: 'Manage profile',
    path: '/profile',
    icon: FaUser,
    tone: 'blue',
  },
  {
    title: 'Identity verification',
    description: 'Review or continue your identity verification.',
    action: 'Open verification',
    path: '/kyc',
    icon: FaIdCard,
    tone: 'teal',
  },
  {
    title: 'Trading activity',
    description: 'Review your submitted and completed orders.',
    action: 'View trade history',
    path: '/trade-history',
    icon: FaChartLine,
    tone: 'purple',
  },
  {
    title: 'Notifications',
    description: 'Read account updates and platform announcements.',
    action: 'Open dashboard',
    path: '/dashboard',
    icon: FaBell,
    tone: 'amber',
  },
  {
    title: 'Account plan',
    description: 'Explore available account tiers and services.',
    action: 'View account plans',
    path: '/upgrade',
    icon: FaCreditCard,
    tone: 'blue',
  },
  {
    title: 'Buy crypto',
    description: 'Get a live market quote and continue to checkout.',
    action: 'Purchase crypto',
    path: '/purchase',
    icon: FaWallet,
    tone: 'teal',
  },
];

export default function Account() {
  const navigate = useNavigate();
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const unsubscribe = mongoCompat.auth().onAuthStateChanged((currentUser) => {
      setAuthUser(currentUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!authUser) {
      navigate('/login');
      return;
    }

    setLoading(true);
    setLoadError('');
    mongoCompat
      .database()
      .ref(`users/${authUser.uid}/profile`)
      .once('value', (snapshot) => {
        setProfile({ ...initialAccount(authUser), ...(snapshot.val() || {}) });
        setLoading(false);
      })
      .catch((error) => {
        setLoadError(error.message || 'Unable to load your account details.');
        setLoading(false);
      });
  }, [authReady, authUser, navigate, reloadKey]);

  const completion = useMemo(() => {
    if (!profile) return 0;
    const fields = [profile.name, profile.email, profile.phone, profile.address];
    return Math.round((fields.filter((value) => String(value || '').trim()).length / fields.length) * 100);
  }, [profile]);

  const initials = useMemo(() => {
    const nameParts = String(profile?.name || profile?.email || 'U').trim().split(/\s+/);
    return nameParts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  }, [profile]);

  if (!authReady || loading || !authUser) {
    return (
      <main className="account-page">
        <div className="account-loading" role="status">Loading your account center…</div>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="account-page">
        <section className="account-error-card" role="alert">
          <span className="account-error-icon"><FaRedoAlt aria-hidden="true" /></span>
          <h1>We couldn’t load your account</h1>
          <p>{loadError}</p>
          <button type="button" className="account-primary-btn" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="account-page">
      <div className="account-shell">
        <button className="account-back-btn" type="button" onClick={() => navigate('/dashboard')}>
          <FaArrowLeft aria-hidden="true" /> Back to dashboard
        </button>

        <header className="account-page-heading">
          <div>
            <span className="account-eyebrow">ACCOUNT CENTER</span>
            <h1>Your account, in one place.</h1>
            <p>Manage your profile, verification, trading activity, and account services.</p>
          </div>
          <div className="account-access-pill">
            <span className="account-access-dot" />
            Signed in
          </div>
        </header>

        <section className="account-welcome-card">
          <div className="account-avatar" aria-hidden="true">{initials || 'U'}</div>
          <div className="account-welcome-copy">
            <span className="account-eyebrow">WELCOME BACK</span>
            <h2>{profile?.name || 'Your account'}</h2>
            <p>{profile?.email || authUser?.email || 'Account email unavailable'}</p>
          </div>
          <div className="account-completion">
            <div className="account-completion-label"><span>Profile completion</span><strong>{completion}%</strong></div>
            <div className="account-progress-track" role="progressbar" aria-valuenow={completion} aria-valuemin="0" aria-valuemax="100">
              <span style={{ width: `${completion}%` }} />
            </div>
            <button type="button" onClick={() => navigate('/profile')}>
              {completion === 100 ? 'Review profile' : 'Complete your profile'} <FaArrowRight aria-hidden="true" />
            </button>
          </div>
        </section>

        <section className="account-summary-grid" aria-label="Account summary">
          <article className="account-summary-card">
            <span className="account-summary-icon account-summary-icon--blue"><FaUser aria-hidden="true" /></span>
            <div><small>Personal details</small><strong>{profile?.phone ? 'Profile up to date' : 'Add your phone number'}</strong></div>
            <button type="button" aria-label="Manage profile details" onClick={() => navigate('/profile')}><FaArrowRight /></button>
          </article>
          <article className="account-summary-card">
            <span className="account-summary-icon account-summary-icon--teal"><FaCheckCircle aria-hidden="true" /></span>
            <div><small>Email status</small><strong>{authUser?.emailVerified ? 'Email verified' : 'Email on file'}</strong></div>
            <span className={`account-summary-status${authUser?.emailVerified ? ' is-verified' : ''}`}>
              {authUser?.emailVerified ? 'Verified' : 'Review'}
            </span>
          </article>
          <article className="account-summary-card">
            <span className="account-summary-icon account-summary-icon--purple"><FaLock aria-hidden="true" /></span>
            <div><small>Sign-in security</small><strong>Manage your password</strong></div>
            <button type="button" aria-label="Manage sign-in security" onClick={() => navigate('/profile')}><FaArrowRight /></button>
          </article>
        </section>

        <div className="account-section-heading">
          <div><span className="account-eyebrow">ACCOUNT TOOLS</span><h2>Manage your services</h2></div>
          <p>Choose a workspace to continue.</p>
        </div>

        <section className="account-links-grid">
          {accountLinks.map(({ title, description, action, path, icon: Icon, tone }) => (
            <button className="account-link-card" type="button" key={path} onClick={() => navigate(path)}>
              <span className={`account-link-icon ${tone}`}><Icon aria-hidden="true" /></span>
              <span className="account-link-copy">
                <strong>{title}</strong>
                <small>{description}</small>
                <span className="account-link-action">{action} <FaArrowRight aria-hidden="true" /></span>
              </span>
            </button>
          ))}
        </section>
      </div>
    </main>
  );
}
