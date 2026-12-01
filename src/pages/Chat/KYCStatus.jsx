import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaCheck,
  FaCheckCircle,
  FaClock,
  FaFileAlt,
  FaLock,
  FaShieldAlt,
  FaTimesCircle,
} from 'react-icons/fa';
import { getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './KYC.css';
import './KYCStatus.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');

const statusInfo = {
  pending: {
    Icon: FaClock,
    label: 'In review',
    description: 'Your documents have been received. Our verification team is reviewing your application.',
    completedSteps: 2,
    currentStep: 2,
  },
  verified: {
    Icon: FaCheckCircle,
    label: 'Verified',
    description: 'Your identity has been confirmed. Your account verification is complete.',
    completedSteps: 4,
    currentStep: -1,
  },
  rejected: {
    Icon: FaTimesCircle,
    label: 'Action required',
    description: 'Your application needs an update. Review the note below and submit corrected documents.',
    completedSteps: 2,
    currentStep: 2,
  },
};

const reviewSteps = ['Application started', 'Documents submitted', 'Identity review', 'Verified'];

const KYCStatus = ({ userEmail, onResubmit, refreshError: parentRefreshError }) => {
  const params = useParams();
  const navigate = useNavigate();
  const email = userEmail || params.email;
  const [kyc, setKyc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState('');

  useEffect(() => {
    let active = true;
    let inFlight = false;
    if (!email) {
      setError('No account email was provided.');
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const fetchStatus = async (initial = false) => {
      if (inFlight) return;
      inFlight = true;
      if (initial) {
        setLoading(true);
        setError('');
      }
      try {
        const response = await fetch(`${API_BASE}/kyc/status/${encodeURIComponent(email)}`, {
          headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load your verification status.');
        if (active) {
          setKyc(data && !data.error ? data : null);
          setError('');
          setRefreshError('');
        }
      } catch (requestError) {
        if (active && initial) {
          setError(requestError.message || 'Unable to load your verification status.');
        } else if (active) {
          setRefreshError('Unable to refresh your verification status. Retrying automatically.');
        }
      } finally {
        inFlight = false;
        if (active && initial) setLoading(false);
      }
    };

    fetchStatus(true);
    const refresh = () => fetchStatus();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const intervalId = window.setInterval(refreshWhenVisible, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [email]);

  if (loading) {
    return (
      <div className="kyc-bg kyc-status-bg">
        <div className="kyc-loading-card" role="status">
          <span className="kyc-spinner" />
          <span>Loading your verification status…</span>
        </div>
      </div>
    );
  }

  if (error || !kyc) {
    return (
      <div className="kyc-bg kyc-status-bg">
        <section className="kyc-empty-card">
          <h1>Verification status unavailable</h1>
          <p>{error || 'No verification application was found for this account.'}</p>
          <button className="kyc-primary-btn" type="button" onClick={() => navigate('/kyc')}>
            Start verification
          </button>
        </section>
      </div>
    );
  }

  const status = statusInfo[kyc.kycStatus] || statusInfo.pending;
  const StatusIcon = status.Icon;

  return (
    <div className="kyc-bg kyc-status-bg">
      <main className="kyc-status-workspace">
        <header className="kyc-status-topbar">
          <button className="kyc-back-link" type="button" onClick={() => navigate('/dashboard')}>
            <FaArrowLeft aria-hidden="true" />
            <span>Back to dashboard</span>
          </button>
          <div className="kyc-brand">
            <span className="kyc-brand-mark"><FaShieldAlt aria-hidden="true" /></span>
            <span>Account verification</span>
          </div>
          <span className="kyc-encrypted"><FaShieldAlt aria-hidden="true" /> Secure & encrypted</span>
        </header>

        <section className={`kyc-status-card status-${kyc.kycStatus || 'pending'}`}>
          <div className="kyc-status-heading">
            <span className="kyc-status-icon"><StatusIcon aria-hidden="true" /></span>
            <div>
              <span className="kyc-status-overline">IDENTITY VERIFICATION</span>
              <h1>{status.label}</h1>
              <p>{status.description}</p>
            </div>
          </div>

          {(parentRefreshError || refreshError) && (
            <p className="kyc-status-refresh-error" role="status">
              {parentRefreshError || refreshError}
            </p>
          )}

          <div className="kyc-status-timeline" aria-label="Verification progress">
            {reviewSteps.map((label, index) => {
              const completed = index < status.completedSteps;
              const current = index === status.currentStep;
              return (
                <div
                  key={label}
                  className={`kyc-timeline-step ${completed ? 'complete' : ''} ${current ? 'current' : ''}`}
                >
                  <span>{completed ? <FaCheck aria-hidden="true" /> : index + 1}</span>
                  <small>{label}</small>
                </div>
              );
            })}
          </div>

          <div className="kyc-status-summary">
            <div>
              <span>Applicant</span>
              <strong>{kyc.fullName || 'Account holder'}</strong>
            </div>
            <div>
              <span>Submitted</span>
              <strong>{kyc.date ? new Date(kyc.date).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              }) : '—'}</strong>
            </div>
            <div>
              <span>Expected review</span>
              <strong>{kyc.kycStatus === 'pending' ? 'Within 1 business day' : '—'}</strong>
            </div>
          </div>

          {kyc.archived ? (
            <p className="kyc-archived-note">
              The review decision remains on your account, but the submission and uploaded files
              were removed by the review team.
            </p>
          ) : (
            <div className="kyc-status-documents">
              <div>
                <span className="kyc-doc-status-icon"><FaFileAlt aria-hidden="true" /></span>
                <span><strong>Identity document</strong><small>{kyc.identityDocumentType?.replace(/_/g, ' ') || 'Document submitted'}</small></span>
                <b className={kyc.hasIdentityDocument ? 'received' : 'missing'}>
                  {kyc.hasIdentityDocument ? 'Received' : 'Missing'}
                </b>
              </div>
              <div>
                <span className="kyc-doc-status-icon"><FaFileAlt aria-hidden="true" /></span>
                <span>
                  <strong>
                    {kyc.documentWorkflowVersion >= 2
                      ? 'Proof of address'
                      : 'Secondary document (legacy)'}
                  </strong>
                  <small>
                    {kyc.documentWorkflowVersion >= 2
                      ? 'Residential document'
                      : 'Submitted under the previous verification flow'}
                  </small>
                </span>
                <b className={kyc.hasSecondaryDocument ? 'received' : 'missing'}>
                  {kyc.hasSecondaryDocument ? 'Received' : 'Missing'}
                </b>
              </div>
            </div>
          )}

          {kyc.kycMessage && (
            <div className={`kyc-status-message ${kyc.kycStatus === 'rejected' ? 'attention' : ''}`}>
              <strong>{kyc.kycStatus === 'rejected' ? 'Reviewer note' : 'Update'}</strong>
              <p>{kyc.kycMessage}</p>
            </div>
          )}

          <div className="kyc-status-footer">
            <span><FaLock aria-hidden="true" /> Your identity details are visible only to you and authorized reviewers.</span>
            {kyc.kycStatus === 'rejected' ? (
              <button
                className="kyc-primary-btn"
                type="button"
                onClick={() => (onResubmit ? onResubmit() : navigate('/kyc'))}
              >
                Update application
              </button>
            ) : (
              <button className="kyc-secondary-btn" type="button" onClick={() => navigate('/dashboard')}>
                Return to dashboard
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

KYCStatus.propTypes = {
  userEmail: PropTypes.string,
  onResubmit: PropTypes.func,
  refreshError: PropTypes.string,
};

export default KYCStatus;
