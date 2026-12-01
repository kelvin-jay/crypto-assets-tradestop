import { useState } from 'react';
import Navbar from '../../components/Navbar/Navbar';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  getCurrentUser,
} from '../../lib/mongoCompat/shared';
import { useNavigate } from 'react-router-dom';
import { FaGoogle } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import Preloader from '../Home/Preloader';
import './AuthPages.css';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetPasswordEmail, setResetPasswordEmail] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const navigate = useNavigate();

  const storeUserData = async () => {
    // Server-backed auth stores the current user in localStorage.
    return true;
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    if (!email || !password) {
      toast.error('Please fill in all fields');
      return;
    }

    try {
      setLoginLoading(true);
      const result = await signInWithEmailAndPassword(null, email, password);
      const user = result?.user || getCurrentUser();

      await storeUserData(user);
      toast.success('Login successful!');
      navigate(user?.role === 'admin' ? '/admin' : '/Dashboard');
    } catch (error) {
      console.error('Login error:', error);
      toast.error(error.message || 'Login failed.');
    } finally {
      setLoginLoading(false);
    }
  };

  const signupWithGoogle = async () => {
    if (googleLoading) return; // Prevent multiple popups
    setGoogleLoading(true);
    try {
      const result = await signInWithPopup(null, null);
      const user = result?.user || getCurrentUser();

      await storeUserData(user);
      toast.success('Signed in with Google!');
      navigate(user?.role === 'admin' ? '/admin' : '/Dashboard');
    } catch (error) {
      console.error('Google login error:', error);
      toast.error(error.message || 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (!resetPasswordEmail) {
      toast.error('Enter your email first.');
      return;
    }

    try {
      await sendPasswordResetEmail(null, resetPasswordEmail);
      toast.success(
        'Password reset request submitted. In this build, contact support/admin to complete the reset.'
      );
      setShowResetPassword(false);
    } catch (error) {
      toast.error(error.message || 'Password reset failed.');
    }
  };

  const handleNavigateToSignup = () => {
    navigate('/signup');
  };

  return (
    <>
      <Navbar />
      <Preloader />
      <ToastContainer position="top-right" autoClose={3000} />
      <main className="auth-page auth-page--login">
        <div className="auth-layout">
          <section className="auth-visual" aria-label="Brokerage platform">
            <div className="auth-brand">
              <span className="auth-brand-mark" aria-hidden="true">↗</span>
              <span>Crypto Assets Trade Pro</span>
            </div>
            <div className="auth-visual-copy">
              <span className="auth-eyebrow">Your market, in focus</span>
              <h1>Make your next move count.</h1>
              <p>Access powerful trading tools, market insights, and your portfolio from one secure place.</p>
            </div>
            <div className="auth-trust-row">
              <span className="auth-trust-icon" aria-hidden="true">✓</span>
              <span>Secure access to your trading account</span>
            </div>
          </section>

          <section className="auth-panel">
            <div className="auth-form-wrap">
              <p className="auth-kicker">Welcome back</p>
              <h2 className="auth-heading">Sign in to your account</h2>
              <p className="auth-subheading">Enter your details to continue to your dashboard.</p>

              <form className="auth-form" onSubmit={handleLogin}>
                <div className="auth-field">
                  <label htmlFor="login-email">Email address</label>
                  <input
                    className="auth-input"
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="login-password">Password</label>
                  <input
                    className="auth-input"
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                </div>

                <div className="auth-form-options">
                  <button
                    type="button"
                    className="auth-link-button"
                    onClick={() => setShowResetPassword((current) => !current)}
                  >
                    Forgot password?
                  </button>
                </div>

                <button className="auth-submit" type="submit" disabled={loginLoading}>
                  {loginLoading ? 'Signing in…' : 'Sign in securely'}
                </button>
              </form>

              {showResetPassword && (
                <form className="auth-reset-panel" onSubmit={handleResetPassword}>
                  <p>Enter your account email and we’ll send password reset instructions.</p>
                  <input
                    className="auth-input"
                    type="email"
                    autoComplete="email"
                    value={resetPasswordEmail}
                    onChange={(event) => setResetPasswordEmail(event.target.value)}
                    placeholder="you@example.com"
                    aria-label="Email for password reset"
                    required
                  />
                  <button className="auth-submit" type="submit">Send reset instructions</button>
                </form>
              )}

              <div className="auth-divider"><span>or continue with</span></div>
              <button
                className="auth-google-button"
                type="button"
                onClick={signupWithGoogle}
                disabled={googleLoading}
              >
                <FaGoogle className="google-icon" />
                <span>{googleLoading ? 'Connecting to Google…' : 'Continue with Google'}</span>
              </button>

              <p className="auth-switch">
                New to the platform?
                <button className="auth-inline-link" type="button" onClick={handleNavigateToSignup}>
                  Create an account
                </button>
              </p>
              <div className="auth-security-note">
                <span aria-hidden="true">▣</span>
                <span>Your account is protected with secure sign-in</span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  );
};

export default Login;
