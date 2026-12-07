import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaArrowRight,
  FaCheck,
  FaCheckCircle,
  FaEnvelope,
  FaIdCard,
  FaLock,
  FaShieldAlt,
  FaUser,
} from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import mongoCompat from '../../lib/mongoCompat/compatApp.js';
import {
  EmailAuthProvider,
  getCurrentUser,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from '../../lib/mongoCompat/shared';
import './Profile.css';

const initialProfile = (user = {}) => ({
  name: user.displayName || '',
  email: user.email || '',
  phone: user.phoneNumber || '',
  address: '',
  kycStatus: '',
});

const Profile = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(getCurrentUser());
  const [profile, setProfile] = useState(() => initialProfile(getCurrentUser()));
  const [savedProfile, setSavedProfile] = useState(() => initialProfile(getCurrentUser()));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      navigate('/login');
      setLoading(false);
      return undefined;
    }

    setUser(currentUser);
    setProfile(initialProfile(currentUser));
    setLoading(true);
    setLoadError('');

    mongoCompat
      .database()
      .ref(`users/${currentUser.uid}/profile`)
      .once('value', (snapshot) => {
        const loadedProfile = { ...initialProfile(currentUser), ...(snapshot.val() || {}) };
        setProfile(loadedProfile);
        setSavedProfile(loadedProfile);
        setLoading(false);
      })
      .catch((error) => {
        setLoadError(error.message || 'Could not load your profile details.');
        setLoading(false);
      });

    return undefined;
  }, [navigate, reloadKey]);

  const completion = useMemo(() => {
    const fields = [profile.name, profile.email, profile.phone, profile.address];
    return Math.round((fields.filter((value) => String(value || '').trim()).length / fields.length) * 100);
  }, [profile]);

  const initials = useMemo(() => {
    const nameParts = String(profile.name || profile.email || 'U').trim().split(/\s+/);
    return nameParts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  }, [profile.name, profile.email]);

  const passwordChecks = useMemo(() => ({
    length: passwords.next.length >= 8,
    uppercase: /[A-Z]/.test(passwords.next),
    number: /\d/.test(passwords.next),
    matches: passwords.next.length > 0 && passwords.next === passwords.confirm,
  }), [passwords]);

  const passwordIsValid = Object.values(passwordChecks).every(Boolean);

  const handleProfileSave = async (event) => {
    event.preventDefault();
    const cleanName = profile.name.trim();
    if (!cleanName) {
      toast.error('Enter your name before saving.');
      return;
    }

    setSavingProfile(true);
    try {
      const updatedUser = await updateProfile(user, { displayName: cleanName });
      await mongoCompat
        .database()
        .ref(`users/${user.uid}/profile`)
        .update({
          name: cleanName,
          phone: profile.phone.trim(),
          address: profile.address.trim(),
        });
      setUser(updatedUser);
      const nextProfile = { ...profile, name: cleanName, email: updatedUser?.email || profile.email };
      setProfile(nextProfile);
      setSavedProfile(nextProfile);
      setEditing(false);
      toast.success('Your profile has been updated.');
    } catch (error) {
      toast.error(error.message || 'Could not save your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordError('');

    if (!passwords.current || !passwords.next || !passwords.confirm) {
      setPasswordError('Complete all password fields to continue.');
      return;
    }
    if (!passwordIsValid) {
      setPasswordError('Meet each password requirement before continuing.');
      return;
    }
    if (!user?.email) {
      setPasswordError('Your sign-in email could not be verified. Please contact support.');
      return;
    }

    setChangingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, passwords.current);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, passwords.next);
      setPasswords({ current: '', next: '', confirm: '' });
      toast.success('Your password has been changed.');
    } catch (error) {
      setPasswordError(error.message || 'Could not change your password.');
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading) {
    return (
      <main className="profile-page">
        <div className="profile-loading" role="status">Loading your profile…</div>
      </main>
    );
  }

  return (
    <main className="profile-page">
      <ToastContainer position="top-right" autoClose={3000} theme="colored" />
      <div className="profile-shell">
        <button className="profile-back-btn" type="button" onClick={() => navigate('/dashboard')}>
          <FaArrowLeft aria-hidden="true" /> Back to dashboard
        </button>

        <header className="profile-page-heading">
          <div>
            <span className="profile-eyebrow">YOUR ACCOUNT</span>
            <h1>Profile &amp; security</h1>
            <p>Manage your personal information and keep your sign-in secure.</p>
          </div>
          <button className="profile-account-link" type="button" onClick={() => navigate('/account')}>
            Account center <FaArrowRight aria-hidden="true" />
          </button>
        </header>

        {loadError && (
          <div className="profile-load-error" role="alert">
            {loadError}
            <button type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
          </div>
        )}

        <section className="profile-hero-card">
          <div className="profile-avatar" aria-hidden="true">{initials || 'U'}</div>
          <div className="profile-hero-copy">
            <span className="profile-eyebrow">PERSONAL PROFILE</span>
            <h2>{profile.name || 'Welcome'}</h2>
            <p>{profile.email}</p>
          </div>
          <div className="profile-completion">
            <div className="profile-completion-heading">
              <span>Profile completion</span>
              <strong>{completion}%</strong>
            </div>
            <div className="profile-progress-track" role="progressbar" aria-valuenow={completion} aria-valuemin="0" aria-valuemax="100">
              <span style={{ width: `${completion}%` }} />
            </div>
            <small>{completion === 100 ? 'Your details are up to date.' : 'Add your details to complete your profile.'}</small>
          </div>
        </section>

        <div className="profile-content-grid">
          <section className="profile-panel">
            <div className="profile-panel-heading">
              <div className="profile-heading-icon"><FaUser aria-hidden="true" /></div>
              <div>
                <span className="profile-eyebrow">PERSONAL DETAILS</span>
                <h2>Basic information</h2>
              </div>
              {!editing && (
                <button className="profile-quiet-btn" type="button" onClick={() => setEditing(true)}>
                  Edit details
                </button>
              )}
            </div>

            {editing ? (
              <form className="profile-form" onSubmit={handleProfileSave}>
                <label>
                  Full name
                  <input
                    autoComplete="name"
                    maxLength="100"
                    value={profile.name || ''}
                    onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Email address
                  <input type="email" value={profile.email || ''} disabled />
                  <small>Email is managed by your sign-in account.</small>
                </label>
                <label>
                  Phone number
                  <input
                    autoComplete="tel"
                    maxLength="30"
                    value={profile.phone || ''}
                    onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))}
                    placeholder="Add a phone number"
                  />
                </label>
                <label>
                  Address
                  <input
                    autoComplete="street-address"
                    maxLength="180"
                    value={profile.address || ''}
                    onChange={(event) => setProfile((current) => ({ ...current, address: event.target.value }))}
                    placeholder="Add your address"
                  />
                </label>
                <div className="profile-form-actions">
                  <button className="profile-primary-btn" type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Saving…' : 'Save changes'}
                  </button>
                  <button className="profile-secondary-btn" type="button" onClick={() => {
                    setProfile(savedProfile);
                    setEditing(false);
                  }}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="profile-detail-list">
                <div><span>Full name</span><strong>{profile.name || 'Not added'}</strong></div>
                <div><span>Email address</span><strong>{profile.email || 'Not available'}</strong></div>
                <div><span>Phone number</span><strong>{profile.phone || 'Not added'}</strong></div>
                <div><span>Address</span><strong>{profile.address || 'Not added'}</strong></div>
              </div>
            )}
          </section>

          <div className="profile-side-column">
            <section className="profile-panel profile-status-panel">
              <div className="profile-panel-heading">
                <div className="profile-heading-icon"><FaShieldAlt aria-hidden="true" /></div>
                <div>
                  <span className="profile-eyebrow">ACCOUNT HEALTH</span>
                  <h2>Verification</h2>
                </div>
              </div>
              <div className="profile-status-row">
                <span className="profile-status-symbol"><FaEnvelope aria-hidden="true" /></span>
                <span><strong>Email</strong><small>{user?.emailVerified ? 'Verified' : 'Sign-in email on file'}</small></span>
                <FaCheckCircle className={user?.emailVerified ? 'profile-check is-complete' : 'profile-check'} aria-hidden="true" />
              </div>
              <div className="profile-status-row">
                <span className="profile-status-symbol"><FaIdCard aria-hidden="true" /></span>
                <span><strong>Identity verification</strong><small>{profile.kycStatus || 'Review your verification status'}</small></span>
                <button type="button" className="profile-inline-link" onClick={() => navigate('/kyc')}>View</button>
              </div>
              <p className="profile-panel-note">Verification helps protect your account and unlocks eligible platform features.</p>
            </section>

            <section className="profile-panel profile-password-panel">
              <div className="profile-panel-heading">
                <div className="profile-heading-icon"><FaLock aria-hidden="true" /></div>
                <div>
                  <span className="profile-eyebrow">SIGN-IN PROTECTION</span>
                  <h2>Change password</h2>
                </div>
              </div>
              <form className="profile-form" onSubmit={handlePasswordChange}>
                <label>
                  Current password
                  <input
                    autoComplete="current-password"
                    type={showPasswords ? 'text' : 'password'}
                    value={passwords.current}
                    onChange={(event) => setPasswords((current) => ({ ...current, current: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  New password
                  <input
                    autoComplete="new-password"
                    type={showPasswords ? 'text' : 'password'}
                    value={passwords.next}
                    onChange={(event) => setPasswords((current) => ({ ...current, next: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    autoComplete="new-password"
                    type={showPasswords ? 'text' : 'password'}
                    value={passwords.confirm}
                    onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
                    required
                  />
                </label>
                <button className="profile-show-password" type="button" onClick={() => setShowPasswords((visible) => !visible)}>
                  {showPasswords ? 'Hide passwords' : 'Show passwords'}
                </button>
                <ul className="profile-password-checks" aria-label="Password requirements">
                  <li className={passwordChecks.length ? 'complete' : ''}><FaCheck aria-hidden="true" /> At least 8 characters</li>
                  <li className={passwordChecks.uppercase ? 'complete' : ''}><FaCheck aria-hidden="true" /> One uppercase letter</li>
                  <li className={passwordChecks.number ? 'complete' : ''}><FaCheck aria-hidden="true" /> One number</li>
                  <li className={passwordChecks.matches ? 'complete' : ''}><FaCheck aria-hidden="true" /> Passwords match</li>
                </ul>
                {passwordError && <p className="profile-form-error" role="alert">{passwordError}</p>}
                <button className="profile-primary-btn profile-password-submit" type="submit" disabled={changingPassword || !passwordIsValid}>
                  {changingPassword ? 'Updating password…' : 'Update password'}
                </button>
              </form>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
};

export default Profile;
