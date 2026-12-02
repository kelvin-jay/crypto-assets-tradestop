import { useCallback, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import KYCStatus from './KYCStatus';
import KYCForm from './KYCForm';
import './KYC.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');

const KYC = () => {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const email = user?.email;
  const token = getStoredAuthToken();

  const [kycData, setKycData] = useState(null);
  const [checking, setChecking] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [resubmissionData, setResubmissionData] = useState(null);
  const [resubmissionMessage, setResubmissionMessage] = useState('');
  const resubmissionActiveRef = useRef(false);
  const statusRequestIdRef = useRef(0);

  const loadKycStatus = useCallback(async ({ showLoading = true } = {}) => {
    if (!email) {
      if (showLoading) setChecking(false);
      return;
    }
    if (showLoading) {
      setChecking(true);
      setLoadError('');
    }
    const requestId = ++statusRequestIdRef.current;
    try {
      const response = await fetch(`${API_BASE}/kyc/status/${encodeURIComponent(email)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 404) {
        if (
          requestId !== statusRequestIdRef.current ||
          (resubmissionActiveRef.current && !showLoading)
        )
          return;
        setKycData(null);
        setLoadError('');
        setRefreshError('');
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load your verification status.');
      if (
        requestId !== statusRequestIdRef.current ||
        (resubmissionActiveRef.current && !showLoading)
      )
        return;
      setKycData(data);
      setLoadError('');
      setRefreshError('');
    } catch (error) {
      if (
        requestId !== statusRequestIdRef.current ||
        (resubmissionActiveRef.current && !showLoading)
      )
        return;
      const message = error.message || 'Unable to load your verification status.';
      if (showLoading) setLoadError(message);
      else setRefreshError('Unable to refresh your verification status. Retrying automatically.');
    } finally {
      if (showLoading && requestId === statusRequestIdRef.current) setChecking(false);
    }
  }, [email, token]);

  useEffect(() => {
    loadKycStatus();
  }, [loadKycStatus]);

  useEffect(() => {
    if (!email || isResubmitting) return undefined;
    const refresh = () => loadKycStatus({ showLoading: false });
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const intervalId = window.setInterval(refreshWhenVisible, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [email, isResubmitting, loadKycStatus]);

  const beginResubmission = () => {
    statusRequestIdRef.current += 1;
    resubmissionActiveRef.current = true;
    setResubmissionData(kycData);
    setResubmissionMessage(kycData?.kycMessage || '');
    setRefreshError('');
    setIsResubmitting(true);
    setKycData(null);
  };

  const handleSubmitted = async () => {
    resubmissionActiveRef.current = false;
    setIsResubmitting(false);
    setResubmissionData(null);
    setResubmissionMessage('');
    await loadKycStatus();
  };

  if (!email) {
    return (
      <div className="kyc-bg">
        <section className="kyc-empty-card">
          <div className="kyc-empty-icon">!</div>
          <h1>Sign in to verify your identity</h1>
          <p>Your verification application is linked securely to your account.</p>
          <button className="kyc-primary-btn" type="button" onClick={() => navigate('/login')}>
            Go to sign in
          </button>
        </section>
      </div>
    );
  }

  if (checking)
    return (
      <div className="kyc-bg">
        <div className="kyc-loading-card" role="status">
          <span className="kyc-spinner" />
          <span>Loading your verification workspace…</span>
        </div>
      </div>
    );

  if (loadError)
    return (
      <div className="kyc-bg">
        <section className="kyc-empty-card">
          <h1>We couldn’t load your verification</h1>
          <p>{loadError}</p>
          <button className="kyc-primary-btn" type="button" onClick={loadKycStatus}>
            Try again
          </button>
        </section>
      </div>
    );

  if (kycData && kycData.kycStatus) {
    return (
      <div className="kyc-bg">
        <KYCStatus
          userEmail={email}
          refreshError={refreshError}
          onResubmit={beginResubmission}
        />
      </div>
    );
  }

  return (
    <KYCForm
      email={email}
      navigate={navigate}
      refreshError={refreshError}
      onSubmitted={handleSubmitted}
      isResubmission={isResubmitting}
      initialData={resubmissionData}
      resubmissionMessage={resubmissionMessage}
    />
  );
};

export default KYC;
