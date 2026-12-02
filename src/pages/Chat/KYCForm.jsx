import { useState } from 'react';
import PropTypes from 'prop-types';
import {
  FaArrowLeft,
  FaArrowRight,
  FaCheck,
  FaClock,
  FaCloudUploadAlt,
  FaFileAlt,
  FaIdCard,
  FaLock,
  FaMapMarkerAlt,
  FaShieldAlt,
  FaUser,
} from 'react-icons/fa';
import { getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './KYC.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const steps = [
  { title: 'Personal details', detail: 'Tell us about yourself', icon: FaUser },
  { title: 'Home address', detail: 'Where you reside', icon: FaMapMarkerAlt },
  { title: 'Identity documents', detail: 'Confirm your identity', icon: FaIdCard },
];
const documentTypes = [
  { value: 'passport', label: 'Passport' },
  { value: 'national_id', label: 'National identity card' },
  { value: 'drivers_license', label: "Driver's license" },
];

const KYCForm = ({
  email,
  navigate,
  onSubmitted,
  refreshError,
  isResubmission = false,
  initialData = null,
  resubmissionMessage = '',
}) => {
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(initialData?.fullName || '');
  const [phone, setPhone] = useState(initialData?.phone || '');
  const [dob, setDob] = useState(initialData?.dob || '');
  const [country, setCountry] = useState(initialData?.country || '');
  const [address, setAddress] = useState(initialData?.address || '');
  const [identityDocumentType, setIdentityDocumentType] = useState(
    initialData?.identityDocumentType || ''
  );
  const [identityDocument, setIdentityDocument] = useState(null);
  const [proofOfAddress, setProofOfAddress] = useState(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const setUpload = (setter) => (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setFormError('Choose a JPG, PNG, WEBP, or PDF file.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFormError('Each file must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setFormError('');
    setter(file);
  };

  const validateStep = () => {
    setFormError('');
    if (step === 0) {
      if (fullName.trim().length < 2) {
        setFormError('Enter your full legal name as it appears on your identity document.');
        return false;
      }
      if (!/^\+?[\d\s().-]{7,20}$/.test(phone.trim())) {
        setFormError('Enter a valid phone number, including your country code.');
        return false;
      }
      const dateOfBirth = new Date(`${dob}T00:00:00.000Z`);
      const adultCutoff = new Date();
      adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);
      if (!dob || Number.isNaN(dateOfBirth.getTime()) || dateOfBirth > adultCutoff) {
        setFormError('You must be at least 18 years old to apply.');
        return false;
      }
    }

    if (step === 1 && (!country.trim() || address.trim().length < 8)) {
      setFormError('Add your country of residence and full residential address.');
      return false;
    }

    if (step === 2) {
      if (!identityDocumentType || !identityDocument || !proofOfAddress) {
        setFormError('Select an identity document and upload both required documents.');
        return false;
      }
    }

    return true;
  };

  const handleNext = () => {
    if (validateStep()) setStep((current) => Math.min(current + 1, steps.length - 1));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validateStep()) return;

    setSubmitting(true);
    setFormError('');
    const formData = new FormData();
    formData.append('fullName', fullName.trim());
    formData.append('phone', phone.trim());
    formData.append('dob', dob);
    formData.append('country', country.trim());
    formData.append('address', address.trim());
    formData.append('identityDocumentType', identityDocumentType);
    formData.append('identityDocument', identityDocument);
    formData.append('proofOfAddress', proofOfAddress);

    try {
      const response = await fetch(`${API_BASE}/kyc/submit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
        body: formData,
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || data.message || 'Unable to submit your application.');
      }
      await onSubmitted?.();
    } catch (error) {
      setFormError(error.message || 'Unable to submit your application. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderUpload = (title, description, file, setter, id) => (
    <div className="kyc-upload-field">
      <label className={`kyc-upload-drop ${file ? 'has-file' : ''}`} htmlFor={id}>
        <input
          id={id}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          onChange={setUpload(setter)}
        />
        <span className="kyc-upload-icon">
          {file ? <FaCheck aria-hidden="true" /> : <FaCloudUploadAlt aria-hidden="true" />}
        </span>
        <span className="kyc-upload-copy">
          <strong>{file ? file.name : title}</strong>
          <small>{file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB · Ready to upload` : description}</small>
        </span>
        <span className="kyc-upload-action">{file ? 'Replace' : 'Browse'}</span>
      </label>
      {file && (
        <button className="kyc-remove-file" type="button" onClick={() => setter(null)}>
          Remove file
        </button>
      )}
    </div>
  );

  const CurrentStepIcon = steps[step].icon;

  return (
    <div className="kyc-bg">
      <div className="kyc-workspace">
        <header className="kyc-topbar">
          <button
            className="kyc-back-link"
            type="button"
            onClick={() => navigate('/dashboard')}
          >
            <FaArrowLeft aria-hidden="true" />
            <span>Back to dashboard</span>
          </button>
          <div className="kyc-brand">
            <span className="kyc-brand-mark"><FaShieldAlt aria-hidden="true" /></span>
            <span>Account verification</span>
          </div>
          <span className="kyc-encrypted"><FaLock aria-hidden="true" /> Secure & encrypted</span>
        </header>

        <main className="kyc-main">
          <div className="kyc-heading-row">
            <div>
              <span className="kyc-eyebrow">
                {isResubmission ? 'KYC RESUBMISSION · ABOUT 4 MINUTES' : 'IDENTITY CHECK · ABOUT 4 MINUTES'}
              </span>
              <h1>{isResubmission ? 'Update your verification' : 'Verify your account'}</h1>
              <p>
                {isResubmission
                  ? 'Review the feedback, correct your details, and upload the updated documents for another review.'
                  : 'Complete a few steps to help us protect your account and meet verification requirements.'}
              </p>
            </div>
            <div className="kyc-review-promise">
              <span className="kyc-promise-icon"><FaClock aria-hidden="true" /></span>
              <span><strong>Usually reviewed within</strong><small>1 business day</small></span>
            </div>
          </div>

          <div className="kyc-progress-track" aria-label={`Step ${step + 1} of ${steps.length}`}>
            <div className="kyc-progress-fill" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </div>

          <div className="kyc-content-grid">
            <aside className="kyc-sidebar">
              <p className="kyc-sidebar-title">APPLICATION</p>
              <ol className="kyc-step-list">
                {steps.map((item, index) => {
                  const StepIcon = item.icon;
                  const completed = index < step;
                  const active = index === step;
                  return (
                    <li key={item.title} className={`${active ? 'active' : ''} ${completed ? 'complete' : ''}`}>
                      <span className="kyc-step-indicator">
                        {completed ? <FaCheck aria-hidden="true" /> : <StepIcon aria-hidden="true" />}
                      </span>
                      <span className="kyc-step-text">
                        <strong>{item.title}</strong>
                        <small>{item.detail}</small>
                      </span>
                      {active && <span className="kyc-step-current">Current</span>}
                    </li>
                  );
                })}
              </ol>
              <div className="kyc-privacy-card">
                <span><FaLock aria-hidden="true" /></span>
                <strong>Your information stays private</strong>
                <p>Documents are encrypted and only accessed for identity review and compliance.</p>
              </div>
              <div className="kyc-help-card">
                <strong>Need help?</strong>
                <p>Make sure your details match your official documents. Contact support if you need assistance.</p>
              </div>
            </aside>

            <section className="kyc-form-card">
              <div className="kyc-form-title">
                <span className="kyc-form-icon"><CurrentStepIcon aria-hidden="true" /></span>
                <div>
                  <span>STEP {step + 1} OF {steps.length}</span>
                  <h2>{steps[step].title}</h2>
                  <p>{step === 0
                    ? 'Use your legal details so we can match your identity document.'
                    : step === 1
                      ? 'Provide the address where you currently live.'
                      : 'Upload clear, current documents. We accept JPG, PNG, WEBP, and PDF files up to 5 MB.'}</p>
                </div>
              </div>

              {isResubmission && resubmissionMessage && (
                <div className="kyc-resubmission-feedback" role="note">
                  <strong>Review feedback to address</strong>
                  <p>{resubmissionMessage}</p>
                </div>
              )}

              <form className="kyc-form" onSubmit={step === steps.length - 1 ? handleSubmit : (event) => {
                event.preventDefault();
                handleNext();
              }}>
                {step === 0 && (
                  <div className="kyc-fields-grid">
                    <label className="kyc-field kyc-field-wide">
                      <span>Full legal name</span>
                      <input
                        autoComplete="name"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        placeholder="As shown on your identity document"
                        maxLength={120}
                        required
                      />
                    </label>
                    <label className="kyc-field kyc-field-wide">
                      <span>Account email</span>
                      <input type="email" value={email || ''} disabled />
                      <small>This is the email associated with your account.</small>
                    </label>
                    <label className="kyc-field">
                      <span>Phone number</span>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="+1 555 000 0000"
                        maxLength={20}
                        required
                      />
                    </label>
                    <label className="kyc-field">
                      <span>Date of birth</span>
                      <input
                        type="date"
                        autoComplete="bday"
                        max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0, 10)}
                        value={dob}
                        onChange={(event) => setDob(event.target.value)}
                        required
                      />
                    </label>
                  </div>
                )}

                {step === 1 && (
                  <div className="kyc-fields-grid">
                    <label className="kyc-field">
                      <span>Country or region of residence</span>
                      <input
                        autoComplete="country-name"
                        value={country}
                        onChange={(event) => setCountry(event.target.value)}
                        placeholder="e.g. United States"
                        maxLength={100}
                        required
                      />
                    </label>
                    <label className="kyc-field kyc-field-wide">
                      <span>Residential address</span>
                      <textarea
                        autoComplete="street-address"
                        rows={4}
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder="Street address, city, state/province, postal code"
                        maxLength={300}
                        required
                      />
                      <small>Use the address shown on your proof-of-address document.</small>
                    </label>
                  </div>
                )}

                {step === 2 && (
                  <div className="kyc-documents">
                    <label className="kyc-field">
                      <span>Identity document type</span>
                      <select
                        value={identityDocumentType}
                        onChange={(event) => setIdentityDocumentType(event.target.value)}
                        required
                      >
                        <option value="">Select a document</option>
                        {documentTypes.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                    {renderUpload(
                      'Upload identity document',
                      'Passport, national ID, or driver’s license · Up to 5 MB',
                      identityDocument,
                      setIdentityDocument,
                      'kyc-identity-document'
                    )}
                    {renderUpload(
                      'Upload proof of address',
                      'Recent utility bill, bank statement, or official letter · Up to 5 MB',
                      proofOfAddress,
                      setProofOfAddress,
                      'kyc-proof-of-address'
                    )}
                    <div className="kyc-document-hint">
                      <FaFileAlt aria-hidden="true" />
                      <span>Make sure the full document is visible, in focus, and not expired.</span>
                    </div>
                  </div>
                )}

                {refreshError && (
                  <p className="kyc-form-error" role="status">{refreshError}</p>
                )}
                {formError && <p className="kyc-form-error" role="alert">{formError}</p>}

                <div className="kyc-form-footer">
                  {step > 0 ? (
                    <button className="kyc-secondary-btn" type="button" onClick={() => {
                      setFormError('');
                      setStep((current) => current - 1);
                    }}>
                      <FaArrowLeft aria-hidden="true" /> Back
                    </button>
                  ) : (
                    <span className="kyc-step-count">Step 1 of {steps.length}</span>
                  )}
                  {step < steps.length - 1 ? (
                    <button className="kyc-primary-btn" type="submit">
                      Continue <FaArrowRight aria-hidden="true" />
                    </button>
                  ) : (
                    <button className="kyc-primary-btn" type="submit" disabled={submitting}>
                      {submitting
                        ? 'Submitting securely…'
                        : isResubmission
                          ? 'Resubmit for review'
                          : 'Submit for review'}
                      {!submitting && <FaArrowRight aria-hidden="true" />}
                    </button>
                  )}
                </div>
              </form>

              <div className="kyc-compliance-note">
                <FaShieldAlt aria-hidden="true" />
                <span>Your details are used only for identity verification and regulatory compliance.</span>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};

KYCForm.propTypes = {
  email: PropTypes.string,
  navigate: PropTypes.func.isRequired,
  onSubmitted: PropTypes.func,
  refreshError: PropTypes.string,
  isResubmission: PropTypes.bool,
  initialData: PropTypes.shape({
    fullName: PropTypes.string,
    phone: PropTypes.string,
    dob: PropTypes.string,
    country: PropTypes.string,
    address: PropTypes.string,
    identityDocumentType: PropTypes.string,
  }),
  resubmissionMessage: PropTypes.string,
};

export default KYCForm;
