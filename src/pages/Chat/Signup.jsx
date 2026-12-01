import { useState, useEffect } from 'react';
import Navbar from '../../components/Navbar/Navbar';
import { createUserWithEmailAndPassword, signInWithPopup } from '../../lib/mongoCompat/shared';
import './AuthPages.css';
import { Link, useNavigate } from 'react-router-dom';
import Preloader from '../Home/Preloader';
import { FaGoogle } from 'react-icons/fa';

const countries = [
  { value: 'USA', label: 'United States' },
  { value: 'Canada', label: 'Canada' },
  { value: 'Mexico', label: 'Mexico' },
  { value: 'United Kingdom', label: 'United Kingdom' },
  { value: 'Germany', label: 'Germany' },
  { value: 'France', label: 'France' },
  { value: 'Australia', label: 'Australia' },
  { value: 'China', label: 'China' },
  { value: 'Japan', label: 'Japan' },
  { value: 'India', label: 'India' },
  { value: 'Brazil', label: 'Brazil' },
  { value: 'Russia', label: 'Russia' },
  { value: 'South Africa', label: 'South Africa' },
  { value: 'South Korea', label: 'South Korea' },
  { value: 'Italy', label: 'Italy' },
  { value: 'Spain', label: 'Spain' },
  { value: 'Poland', label: 'Poland' },
  { value: 'Netherlands', label: 'Netherlands' },
  { value: 'Nigeria', label: 'Nigeria' },
  { value: 'Sweden', label: 'Sweden' },
  { value: 'Switzerland', label: 'Switzerland' },
  { value: 'Turkey', label: 'Turkey' },
  { value: 'Thailand', label: 'Thailand' },
  { value: 'Indonesia', label: 'Indonesia' },
  { value: 'Malaysia', label: 'Malaysia' },
  { value: 'Singapore', label: 'Singapore' },
  { value: 'Philippines', label: 'Philippines' },
  { value: 'Vietnam', label: 'Vietnam' },
  { value: 'Argentina', label: 'Argentina' },
  { value: 'Chile', label: 'Chile' },
  { value: 'Colombia', label: 'Colombia' },
  { value: 'Peru', label: 'Peru' },
  { value: 'Egypt', label: 'Egypt' },
  { value: 'Saudi Arabia', label: 'Saudi Arabia' },
  { value: 'United Arab Emirates', label: 'United Arab Emirates' },
];

const passwordChecks = [
  { label: '8-15 characters', test: (pw) => pw.length >= 8 && pw.length <= 15 },
  { label: 'At least one upper case letter', test: (pw) => /[A-Z]/.test(pw) },
  { label: 'At least one lower case letter', test: (pw) => /[a-z]/.test(pw) },
  { label: 'At least one number', test: (pw) => /\d/.test(pw) },
  { label: 'At least one special character', test: (pw) => /[@$!%*?&]/.test(pw) },
];

const Signup = () => {
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(true);
  const [emailAvailable, setEmailAvailable] = useState(true);
  const [usernameCheckPending, setUsernameCheckPending] = useState(false);
  const [emailCheckPending, setEmailCheckPending] = useState(false);
  const navigate = useNavigate();

  const validatePassword = (pw) => passwordChecks.every((check) => check.test(pw));

  const checkUsernameExists = async (username) => {
    try {
      const data = JSON.parse(localStorage.getItem('appStorageDb') || '{}');
      const users = data.users || {};
      return Object.values(users).some(
        (user) => user.name?.toLowerCase().trim() === username.toLowerCase().trim()
      );
    } catch (error) {
      console.error('Error checking username:', error);
      return false;
    }
  };

  const checkEmailExists = async (emailToCheck) => {
    try {
      const data = JSON.parse(localStorage.getItem('appStorageDb') || '{}');
      const users = data.users || {};
      return Object.values(users).some(
        (user) => user.email?.toLowerCase().trim() === emailToCheck.toLowerCase().trim()
      );
    } catch (error) {
      console.error('Error checking email:', error);
      return false;
    }
  };

  useEffect(() => {
    if (!name.trim()) {
      setUsernameAvailable(true);
      setUsernameCheckPending(false);
      return undefined;
    }
    setUsernameCheckPending(true);
    const timer = setTimeout(async () => {
      const exists = await checkUsernameExists(name);
      setUsernameAvailable(!exists);
      setUsernameCheckPending(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [name]);

  useEffect(() => {
    if (!email.trim()) {
      setEmailAvailable(true);
      setEmailCheckPending(false);
      return undefined;
    }
    setEmailCheckPending(true);
    const timer = setTimeout(async () => {
      const exists = await checkEmailExists(email);
      setEmailAvailable(!exists);
      setEmailCheckPending(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [email]);

  const storeUserData = async (user) => {
    const data = JSON.parse(localStorage.getItem('appStorageDb') || '{}');
    data.users = data.users || {};
    data.users[user.uid] = { name, email: user.email, country };
    localStorage.setItem('appStorageDb', JSON.stringify(data));
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError('Please enter your full name');
    if (!country) return setError('Please select your country');
    if (password !== confirmPassword) return setError('Passwords do not match');
    if (!validatePassword(password)) return setError("Password doesn't meet requirements");

    if (!usernameAvailable) return setError('Username is already taken');
    if (!emailAvailable) return setError('Email is already registered');

    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(null, email, password);
      await storeUserData(userCredential.user);

      alert(
        'Account created successfully. Email verification is automatic in this environment, so you can log in now.'
      );
      navigate('/Login');
    } catch (error) {
      console.error(error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const signupWithGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const userCredential = await signInWithPopup(null, null);
      const user = userCredential.user;
      const userName = user.displayName || name || email.split('@')[0];

      const data = JSON.parse(localStorage.getItem('appStorageDb') || '{}');
      data.users = data.users || {};
      data.users[user.uid] = { name: userName, email: user.email, country };
      localStorage.setItem('appStorageDb', JSON.stringify(data));

      navigate('/Dashboard');
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Navbar />
      <Preloader />
      <main className="auth-page auth-page--signup">
        <div className="auth-layout">
          <section className="auth-visual" aria-label="Brokerage platform">
            <div className="auth-brand">
              <span className="auth-brand-mark" aria-hidden="true">↗</span>
              <span>Crypto Assets Trade Pro</span>
            </div>
            <div className="auth-visual-copy">
              <span className="auth-eyebrow">Built for your ambition</span>
              <h1>Start investing in your next chapter.</h1>
              <p>Get a clear view of the markets with tools designed to help you make informed decisions.</p>
            </div>
            <div className="auth-trust-row">
              <span className="auth-trust-icon" aria-hidden="true">✓</span>
              <span>Create your account in just a few steps</span>
            </div>
          </section>

          <section className="auth-panel">
            <div className="auth-form-wrap">
              <p className="auth-kicker">Join the platform</p>
              <h2 className="auth-heading">Create your account</h2>
              <p className="auth-subheading">Set up your profile to access your trading dashboard.</p>

              <form className="auth-form" onSubmit={handleSignup} autoComplete="off">
                <div className="auth-field">
                  <label htmlFor="name">Full name</label>
                  <input
                    type="text"
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="auth-input"
                    autoComplete="name"
                    required
                  />
                  {name && !usernameAvailable && (
                    <p className="auth-error">This name is already taken.</p>
                  )}
                  {name && usernameCheckPending && (
                    <p className="auth-info">Checking name availability…</p>
                  )}
                </div>

                <div className="auth-field">
                  <label htmlFor="country">Country or region</label>
                  <select
                    id="country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="auth-input"
                    required
                  >
                    <option value="">Select your country</option>
                    {countries.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="auth-field">
                  <label htmlFor="email">Email address</label>
                  <input
                    type="email"
                    id="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="auth-input"
                    autoComplete="email"
                    required
                  />
                  {email && !emailAvailable && (
                    <p className="auth-error">This email is already registered.</p>
                  )}
                  {email && emailCheckPending && <p className="auth-info">Checking email…</p>}
                </div>

                <div className="auth-field">
                  <label htmlFor="password">Password</label>
                  <input
                    type="password"
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a password"
                    className="auth-input"
                    autoComplete="new-password"
                    maxLength={15}
                    required
                  />
                  <div className="auth-password-requirements">
                    <p>Password requirements</p>
                    <ul>
                      {passwordChecks.map((check, idx) => {
                        const passed = check.test(password);
                        return (
                          <li key={idx} className={passed ? 'pw-check-passed' : 'pw-check-failed'}>
                            <span aria-hidden="true">{passed ? '✓' : '○'}</span>
                            {check.label}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="confirmPassword">Confirm password</label>
                  <input
                    type="password"
                    id="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="auth-input"
                    autoComplete="new-password"
                    required
                  />
                </div>

                {error && <p className="auth-error" role="alert">{error}</p>}

                <button
                  type="submit"
                  className="auth-submit"
                  disabled={loading || usernameCheckPending || emailCheckPending}
                >
                  {loading
                    ? 'Creating your account…'
                    : usernameCheckPending || emailCheckPending
                      ? 'Checking your details…'
                      : 'Create account'}
                </button>

                <p className="auth-policy">
                  By creating an account, you agree to our{' '}
                  <Link className="auth-inline-link" to="/info/terms-of-service">Terms of Service</Link> and{' '}
                  <Link className="auth-inline-link" to="/info/privacy-policy">Privacy Policy</Link>.
                </p>
              </form>

              <div className="auth-divider"><span>or sign up with</span></div>

              <button
                className="auth-google-button"
                type="button"
                onClick={signupWithGoogle}
                disabled={loading}
              >
                <FaGoogle className="google-icon" />
                <span>Continue with Google</span>
              </button>

              <p className="auth-switch">
                Already have an account?
                <button className="auth-inline-link" type="button" onClick={() => navigate('/login')}>
                  Sign in
                </button>
              </p>
              <div className="auth-security-note">
                <span aria-hidden="true">▣</span>
                <span>Your details are protected and kept private</span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  );
};

export default Signup;
