import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaArrowRight,
  FaBitcoin,
  FaCheck,
  FaCheckCircle,
  FaClock,
  FaCopy,
  FaHeadset,
  FaLock,
  FaShieldAlt,
  FaWallet,
} from 'react-icons/fa';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './UpgradeAccount.css';

const plans = [
  {
    id: 'core',
    name: 'Core',
    amount: 100,
    rank: 1,
    summary: 'A stronger foundation for active investors.',
    features: ['Advanced portfolio insights', 'Expanded account limits', 'Priority support queue'],
  },
  {
    id: 'active',
    name: 'Active Trader',
    amount: 250,
    rank: 2,
    summary: 'More control for frequent market participants.',
    features: ['Everything in Core', 'Advanced trading workspace', 'Enhanced account reporting'],
    badge: 'Popular',
  },
  {
    id: 'pro',
    name: 'Pro',
    amount: 500,
    rank: 3,
    summary: 'Tools and service for a more involved workflow.',
    features: ['Everything in Active Trader', 'Priority onboarding support', 'Early access to eligible tools'],
  },
  {
    id: 'elite',
    name: 'Elite',
    amount: 1000,
    rank: 4,
    summary: 'A premium account experience with dedicated assistance.',
    features: ['Everything in Pro', 'Dedicated account support', 'Premium research briefings'],
    badge: 'Premium',
  },
];

const currencies = [
  { code: 'BTC', name: 'Bitcoin', network: 'Bitcoin' },
  { code: 'ETH', name: 'Ethereum', network: 'Ethereum' },
  { code: 'USDT', name: 'Tether', network: 'Ethereum / TRON / Polygon' },
  { code: 'USDC', name: 'USD Coin', network: 'Ethereum / Solana' },
  { code: 'SOL', name: 'Solana', network: 'Solana' },
];

const activeStatuses = new Set(['awaiting_instructions', 'awaiting_payment', 'payment_reported']);
const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });
const formatUsd = (amount) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);

const UpgradeAccount = () => {
  const navigate = useNavigate();
  const requestInFlight = useRef(false);
  const [accountPlan, setAccountPlan] = useState('starter');
  const [request, setRequest] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState('core');
  const [selectedCurrency, setSelectedCurrency] = useState('BTC');
  const [qrCode, setQrCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');
  const [error, setError] = useState('');

  const refreshRequest = useCallback(async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    try {
      const data = await apiRequest('/api/upgrade/current', { headers: authHeaders() });
      setAccountPlan(data.accountPlan || 'starter');
      setRequest(data.request || null);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to load account upgrade details.');
    } finally {
      requestInFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshRequest();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshRequest();
    };
    const intervalId = window.setInterval(refreshWhenVisible, 20000);
    window.addEventListener('focus', refreshRequest);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshRequest);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refreshRequest]);

  useEffect(() => {
    const rank = plans.find((plan) => plan.id === accountPlan)?.rank || 0;
    const firstAvailable = plans.find((plan) => plan.rank > rank);
    setSelectedPlan((current) =>
      plans.some((plan) => plan.id === current && plan.rank > rank)
        ? current
        : firstAvailable?.id || ''
    );
  }, [accountPlan]);

  useEffect(() => {
    let active = true;
    setQrCode('');
    if (!request?.walletAddress) return () => { active = false; };
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(request.walletAddress, {
          width: 220,
          margin: 1,
          color: { dark: '#111827', light: '#ffffff' },
          errorCorrectionLevel: 'M',
        })
      )
      .then((dataUrl) => {
        if (active) setQrCode(dataUrl);
      })
      .catch(() => {
        if (active) setError('Could not generate the wallet QR code. You can still copy the address below.');
      });
    return () => { active = false; };
  }, [request?.walletAddress]);

  const currentPlanName =
    plans.find((plan) => plan.id === accountPlan)?.name || 'Starter';
  const nextPlanRank = plans.find((plan) => plan.id === accountPlan)?.rank || 0;
  const availablePlans = plans.filter((plan) => plan.rank > nextPlanRank);
  const activeRequest = request && activeStatuses.has(request.status);
  const selectedPlanDetails = plans.find((plan) => plan.id === selectedPlan);
  const paymentCurrency =
    currencies.find((currency) => currency.code === request?.paymentCurrency) || null;

  const createRequest = async () => {
    if (!selectedPlanDetails || submitting) return;
    setSubmitting(true);
    setError('');
    setCopyMessage('');
    try {
      const data = await apiRequest('/api/upgrade/requests', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: selectedPlanDetails.id, currency: selectedCurrency }),
      });
      setRequest(data.request);
      await refreshRequest();
    } catch (requestError) {
      await refreshRequest();
      setError(requestError.message || 'Unable to start your upgrade request.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyAddress = async () => {
    if (!request?.walletAddress) return;
    try {
      await navigator.clipboard.writeText(request.walletAddress);
      setCopyMessage('Wallet address copied.');
    } catch {
      setCopyMessage('Copy was blocked by your browser. Select and copy the wallet address manually.');
    }
  };

  const reportPayment = async () => {
    if (!request?._id || reporting) return;
    setReporting(true);
    setError('');
    try {
      const data = await apiRequest(`/api/upgrade/requests/${request._id}/report-payment`, {
        method: 'POST',
        headers: authHeaders(),
      });
      setRequest(data.request);
      openSupportChat();
    } catch (requestError) {
      setError(requestError.message || 'Unable to report this payment. Please try again.');
    } finally {
      setReporting(false);
    }
  };

  const openSupportChat = () => {
    window.dispatchEvent(
      new CustomEvent('open-support-chat', {
        detail: {
          message: `I have sent the payment for my ${request.planName} account upgrade. Request ID: ${request._id}. Please connect me with a human support agent to verify the transaction and confirm my upgrade.`,
        },
      })
    );
  };

  if (loading) {
    return (
      <main className="upgrade-page">
        <div className="upgrade-loading" role="status">Loading your upgrade options…</div>
      </main>
    );
  }

  return (
    <main className="upgrade-page">
      <header className="upgrade-topbar">
        <button className="upgrade-back" type="button" onClick={() => navigate('/dashboard')}>
          <FaArrowLeft aria-hidden="true" /> Dashboard
        </button>
        <span className="upgrade-secure"><FaLock aria-hidden="true" /> Secure account upgrade</span>
      </header>

      <section className="upgrade-hero">
        <span className="upgrade-kicker">ACCOUNT TIERS</span>
        <h1>Choose your next level</h1>
        <p>Compare one-time upgrade options and get payment instructions securely assigned to your account.</p>
        <div className="upgrade-current-plan">
          <span className="upgrade-current-icon"><FaShieldAlt aria-hidden="true" /></span>
          <span><small>Current account</small><strong>{currentPlanName}</strong></span>
          <FaCheckCircle className="upgrade-current-check" aria-hidden="true" />
        </div>
      </section>

      {error && <div className="upgrade-alert" role="alert">{error}</div>}

      {activeRequest && (
        <section className="upgrade-payment-panel" aria-live="polite">
          <div className="upgrade-payment-heading">
            <div>
              <span className="upgrade-kicker">REQUEST {String(request._id).slice(-8).toUpperCase()}</span>
              <h2>{request.planName} upgrade</h2>
              <p>{formatUsd(request.amountUsd)} · one-time payment</p>
            </div>
            <span className={`upgrade-request-status ${request.status}`}>
              {request.status === 'awaiting_instructions'
                ? 'Preparing payment details'
                : request.status === 'payment_reported'
                  ? 'Payment reported'
                  : 'Awaiting payment'}
            </span>
          </div>

          <div className="upgrade-progress" aria-label="Upgrade payment progress">
            {['Request created', 'Payment instructions', 'Support review'].map((step, index) => {
              const complete =
                request.status === 'payment_reported' ||
                (request.status === 'awaiting_payment' && index < 2) ||
                (request.status === 'awaiting_instructions' && index === 0);
              return (
                <div className={complete ? 'complete' : ''} key={step}>
                  <span>{complete ? <FaCheck aria-hidden="true" /> : index + 1}</span>
                  <small>{step}</small>
                </div>
              );
            })}
          </div>

          {request.status === 'awaiting_instructions' ? (
            <div className="upgrade-instructions-pending">
              <FaClock aria-hidden="true" />
              <div>
                <strong>Your requested {request.requestedCurrency} payment method is being prepared.</strong>
                <p>We’ll display the assigned network and wallet here as soon as Support has configured them. Don’t send funds to an address from another request.</p>
              </div>
            </div>
          ) : request.status === 'payment_reported' ? (
            <div className="upgrade-reported">
              <FaCheckCircle aria-hidden="true" />
              <div>
                <strong>Payment reported to Support</strong>
                <p>Your upgrade remains pending until Support verifies the on-chain transaction. Do not send a second payment for this request.</p>
              </div>
              <button
                type="button"
                className="upgrade-support-button"
                onClick={openSupportChat}
              >
                <FaHeadset aria-hidden="true" /> Open support chat
              </button>
            </div>
          ) : (
            <div className="upgrade-payment-details">
              <div className="upgrade-coin-summary">
                <span className="upgrade-coin-icon">
                  {request.paymentCurrency === 'BTC' ? <FaBitcoin aria-hidden="true" /> : <FaWallet aria-hidden="true" />}
                </span>
                <span>
                  <small>Pay with</small>
                  <strong>{paymentCurrency?.name || request.paymentCurrency} · {request.paymentNetwork}</strong>
                </span>
                <span className="upgrade-amount">{formatUsd(request.amountUsd)}</span>
              </div>
              <div className="upgrade-qr-area">
                {qrCode ? (
                  <img className="upgrade-qr" src={qrCode} alt={`${request.paymentCurrency} payment wallet QR code`} />
                ) : (
                  <div className="upgrade-qr-placeholder" role="status">Preparing wallet QR…</div>
                )}
                <div className="upgrade-wallet-details">
                  <span>Wallet address</span>
                  <code>{request.walletAddress}</code>
                  <button type="button" className="upgrade-copy-button" onClick={copyAddress}>
                    <FaCopy aria-hidden="true" /> Copy address
                  </button>
                  {copyMessage && <small className="upgrade-copy-message" role="status">{copyMessage}</small>}
                </div>
              </div>
              <div className="upgrade-payment-warning">
                <FaShieldAlt aria-hidden="true" />
                <p>Send only on the <strong>{request.paymentNetwork}</strong> network. The amount is priced in USD; use your wallet’s live conversion for the equivalent crypto amount. Network transfers cannot be reversed. Payment is not confirmed until Support verifies it.</p>
              </div>
              <button
                type="button"
                className="upgrade-primary-button"
                disabled={reporting}
                onClick={reportPayment}
              >
                {reporting ? 'Opening secure support…' : 'I’ve sent payment — chat with Support'}
                {!reporting && <FaArrowRight aria-hidden="true" />}
              </button>
            </div>
          )}
        </section>
      )}

      {request?.status === 'confirmed' && (
        <section className="upgrade-confirmed" role="status">
          <FaCheckCircle aria-hidden="true" />
          <div>
            <strong>Your {request.planName} upgrade is confirmed.</strong>
            <p>Your account tier is now active. Payment verification was completed by Support.</p>
          </div>
        </section>
      )}

      {request?.status === 'rejected' && (
        <section className="upgrade-alert" role="status">
          <strong>Upgrade payment needs attention.</strong> {request.adminMessage || 'Contact Support before creating another request.'}
        </section>
      )}

      {!activeRequest && availablePlans.length === 0 ? (
        <section className="upgrade-top-tier">
          <FaCheckCircle aria-hidden="true" />
          <h2>You’re on the highest available tier</h2>
          <p>Contact Support if you need help with your account.</p>
        </section>
      ) : !activeRequest && (
        <>
          <div className="upgrade-plan-grid">
            {availablePlans.map((plan) => (
              <button
                type="button"
                key={plan.id}
                className={`upgrade-plan-card ${selectedPlan === plan.id ? 'selected' : ''} ${plan.badge ? 'featured' : ''}`}
                aria-pressed={selectedPlan === plan.id}
                onClick={() => setSelectedPlan(plan.id)}
              >
                {plan.badge && <span className="upgrade-plan-badge">{plan.badge}</span>}
                <span className="upgrade-plan-name">{plan.name}</span>
                <span className="upgrade-plan-summary">{plan.summary}</span>
                <span className="upgrade-plan-price">{formatUsd(plan.amount)}<small> one-time</small></span>
                <span className="upgrade-plan-divider" />
                <span className="upgrade-plan-features">
                  {plan.features.map((feature) => (
                    <span key={feature}><FaCheck aria-hidden="true" /> {feature}</span>
                  ))}
                </span>
                <span className="upgrade-select-indicator">{selectedPlan === plan.id ? 'Selected' : 'Select tier'}</span>
              </button>
            ))}
          </div>

          <section className="upgrade-checkout">
            <div className="upgrade-checkout-copy">
              <span className="upgrade-kicker">PAYMENT METHOD</span>
              <h2>Choose your requested cryptocurrency</h2>
              <p>Bitcoin is the default. If you request another asset, the assigned network and wallet will appear here after Support sets them up.</p>
            </div>
            <label className="upgrade-currency-field">
              <span>Requested cryptocurrency</span>
              <select value={selectedCurrency} onChange={(event) => setSelectedCurrency(event.target.value)}>
                {currencies.map((currency) => (
                  <option value={currency.code} key={currency.code}>
                    {currency.code} · {currency.name}{currency.code === 'BTC' ? ' (default)' : ''}
                  </option>
                ))}
              </select>
              <small>For stablecoins and multi-network assets, always use the exact network shown with your assigned wallet.</small>
            </label>
            <div className="upgrade-checkout-summary">
              <span><small>Selected tier</small><strong>{selectedPlanDetails?.name || 'Choose a tier'}</strong></span>
              <span><small>One-time amount</small><strong>{selectedPlanDetails ? formatUsd(selectedPlanDetails.amount) : '—'}</strong></span>
            </div>
            <button
              type="button"
              className="upgrade-primary-button"
              disabled={!selectedPlanDetails || submitting}
              onClick={createRequest}
            >
              {submitting ? 'Creating secure request…' : 'Continue to payment instructions'}
              {!submitting && <FaArrowRight aria-hidden="true" />}
            </button>
            <p className="upgrade-manual-note">
              <FaLock aria-hidden="true" /> One-time manual payment. Your tier activates only after Support verifies the transfer.
            </p>
          </section>
        </>
      )}

      <section className="upgrade-faq">
        <h2>Before you pay</h2>
        <details>
          <summary>When does my account upgrade?</summary>
          <p>Submitting a request does not activate a tier. After sending funds, contact Support from this page so the team can verify the transaction and confirm the upgrade.</p>
        </details>
        <details>
          <summary>What if I requested a cryptocurrency other than Bitcoin?</summary>
          <p>Bitcoin is the default payment option. For another requested asset, wait until the assigned network and wallet appear in your request before sending anything.</p>
        </details>
        <details>
          <summary>Can I change or cancel payment instructions?</summary>
          <p>Contact Support before transferring funds if anything looks incorrect. Never send funds to an address or network that does not match your active request.</p>
        </details>
      </section>
    </main>
  );
};

export default UpgradeAccount;
