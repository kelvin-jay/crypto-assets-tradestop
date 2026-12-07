import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaArrowLeft,
  FaArrowRight,
  FaBitcoin,
  FaCheckCircle,
  FaClock,
  FaCopy,
  FaLock,
  FaQrcode,
  FaShieldAlt,
  FaWallet,
} from 'react-icons/fa';
import logo from '../../assets/logo.png';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './Deposit.css';
import FundsDepositRequest from './FundsDepositRequest';

const MINIMUM_USD_AMOUNT = 10;
const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });
const formatUsd = (amount) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

const Deposit = () => {
  const navigate = useNavigate();
  const [usdAmount, setUsdAmount] = useState('');
  const [quote, setQuote] = useState(null);
  const [qrCode, setQrCode] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  const amount = Number(usdAmount);
  const estimatedBtc = useMemo(() => {
    if (!quote || !Number.isFinite(amount) || amount < MINIMUM_USD_AMOUNT) return '';
    return (amount / quote.btcUsd).toFixed(8);
  }, [amount, quote]);

  useEffect(() => {
    let active = true;
    setQrCode('');
    if (!quote?.walletAddress || !estimatedBtc) return () => { active = false; };

    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(
          `bitcoin:${quote.walletAddress}?amount=${estimatedBtc}`,
          {
            width: 240,
            margin: 2,
            color: { dark: '#10243b', light: '#ffffff' },
            errorCorrectionLevel: 'M',
          }
        )
      )
      .then((dataUrl) => {
        if (active) setQrCode(dataUrl);
      })
      .catch(() => {
        if (active) setError('Could not generate the payment QR code. You can still copy the wallet address.');
      });

    return () => { active = false; };
  }, [estimatedBtc, quote?.walletAddress]);

  const createQuote = async (event) => {
    event.preventDefault();
    if (!Number.isFinite(amount) || amount < MINIMUM_USD_AMOUNT) {
      setError(`Enter an amount of at least ${formatUsd(MINIMUM_USD_AMOUNT)}.`);
      return;
    }

    setQuoteLoading(true);
    setError('');
    setNotice('');
    setCopyMessage('');
    try {
      const data = await apiRequest('/api/funds/deposit-instructions', {
        headers: authHeaders(),
      });
      if (!Number.isFinite(Number(data.btcUsd)) || Number(data.btcUsd) <= 0 || !data.walletAddress) {
        throw new Error('Bitcoin payment instructions are incomplete. Please try again.');
      }
      setQuote({
        btcUsd: Number(data.btcUsd),
        walletAddress: data.walletAddress,
        quotedAt: data.quotedAt,
        quoteSource: data.quoteSource || 'market data',
      });
      setTransactionReference('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to prepare Bitcoin payment details.');
    } finally {
      setQuoteLoading(false);
    }
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyMessage(`${label} copied.`);
    } catch {
      setCopyMessage(`Copy was blocked by your browser. Select and copy the ${label.toLowerCase()} manually.`);
    }
  };

  const submitDeposit = async (event) => {
    event.preventDefault();
    if (!quote || !estimatedBtc) {
      setError('Prepare your Bitcoin payment details before submitting a deposit.');
      return;
    }
    if (!transactionReference.trim()) {
      setError('Enter the transaction ID from your Bitcoin wallet.');
      return;
    }

    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/funds/deposits', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(estimatedBtc),
          currency: 'BTC',
          network: 'Bitcoin',
          transactionReference: transactionReference.trim(),
        }),
      });
      setNotice('Deposit submitted for review. Bitcoin is credited only after the transfer is verified.');
      setTransactionReference('');
      setQuote(null);
      setQrCode('');
      setHistoryRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit your deposit for review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="deposit-page">
      <header className="deposit-topbar">
        <button type="button" className="deposit-back" onClick={() => navigate('/dashboard')}>
          <FaArrowLeft aria-hidden="true" /> Dashboard
        </button>
        <img src={logo} alt="Crypto Assets Tradestop" className="deposit-logo" />
        <span className="deposit-secure"><FaLock aria-hidden="true" /> Secure BTC deposit</span>
      </header>

      <section className="deposit-hero">
        <span className="deposit-eyebrow">FUND YOUR ACCOUNT</span>
        <h1>Deposit with Bitcoin</h1>
        <p>Choose a USD amount to see the estimated BTC to send and your secure deposit instructions.</p>
        <div className="deposit-steps" aria-label="Deposit steps">
          <span className="active"><b>1</b> Amount</span>
          <i />
          <span className={quote ? 'active' : ''}><b>2</b> Send BTC</span>
          <i />
          <span className={notice ? 'active' : ''}><b>3</b> Review</span>
        </div>
      </section>

      <div className="deposit-layout">
        <section className="deposit-card deposit-amount-card">
          <div className="deposit-card-heading">
            <span className="deposit-heading-icon"><FaWallet aria-hidden="true" /></span>
            <div>
              <span className="deposit-card-eyebrow">DEPOSIT AMOUNT</span>
              <h2>How much would you like to add?</h2>
            </div>
          </div>

          <form onSubmit={createQuote} className="deposit-amount-form">
            <label htmlFor="deposit-usd-amount">Amount in USD</label>
            <div className="deposit-amount-input-wrap">
              <span>$</span>
              <input
                id="deposit-usd-amount"
                type="number"
                min={MINIMUM_USD_AMOUNT}
                step="0.01"
                inputMode="decimal"
                placeholder="100.00"
                value={usdAmount}
                onChange={(event) => {
                  setUsdAmount(event.target.value);
                  setError('');
                  setNotice('');
                }}
                required
              />
              <span className="deposit-currency-tag">USD</span>
            </div>
            <small>Minimum deposit: {formatUsd(MINIMUM_USD_AMOUNT)}</small>
            <button type="submit" className="deposit-primary-button" disabled={quoteLoading}>
              {quoteLoading ? 'Getting live Bitcoin price…' : quote ? 'Refresh BTC quote' : 'Get Bitcoin payment details'}
              {!quoteLoading && <FaArrowRight aria-hidden="true" />}
            </button>
          </form>

          {quote && estimatedBtc && (
            <div className="deposit-conversion-card" aria-live="polite">
              <div>
                <span>Estimated Bitcoin to send</span>
                <strong><FaBitcoin aria-hidden="true" /> {estimatedBtc} BTC</strong>
              </div>
              <div className="deposit-conversion-divider" />
              <div>
                <span>Reference exchange rate</span>
                <strong>1 BTC = {formatUsd(quote.btcUsd)}</strong>
              </div>
              <small>
                Indicative quote from {quote.quoteSource}
                {quote.quotedAt ? ` · ${new Date(quote.quotedAt).toLocaleTimeString()}` : ''}
              </small>
            </div>
          )}

          {error && <p className="deposit-feedback error" role="alert">{error}</p>}
          {notice && <p className="deposit-feedback success" role="status">{notice}</p>}
        </section>

        {quote && estimatedBtc && (
          <section className="deposit-card deposit-payment-card">
            <div className="deposit-card-heading">
              <span className="deposit-heading-icon bitcoin"><FaBitcoin aria-hidden="true" /></span>
              <div>
                <span className="deposit-card-eyebrow">BITCOIN NETWORK ONLY</span>
                <h2>Send your payment</h2>
              </div>
              <span className="deposit-live-badge"><FaCheckCircle aria-hidden="true" /> Address ready</span>
            </div>

            <div className="deposit-payment-grid">
              <div className="deposit-qr-frame">
                {qrCode ? (
                  <img src={qrCode} alt="Bitcoin payment QR code with the estimated amount" />
                ) : (
                  <div className="deposit-qr-loading" role="status">
                    <FaQrcode aria-hidden="true" />
                    Preparing payment QR…
                  </div>
                )}
                <span>Scan with your Bitcoin wallet</span>
              </div>

              <div className="deposit-payment-info">
                <div className="deposit-send-amount">
                  <span>Send this amount</span>
                  <strong>{estimatedBtc} <small>BTC</small></strong>
                  <button type="button" onClick={() => copyText(estimatedBtc, 'BTC amount')}>
                    <FaCopy aria-hidden="true" /> Copy amount
                  </button>
                </div>
                <div className="deposit-wallet-field">
                  <span>Receiving Bitcoin wallet</span>
                  <code>{quote.walletAddress}</code>
                  <button type="button" onClick={() => copyText(quote.walletAddress, 'Wallet address')}>
                    <FaCopy aria-hidden="true" /> Copy wallet address
                  </button>
                </div>
                {copyMessage && <small className="deposit-copy-message" role="status">{copyMessage}</small>}
              </div>
            </div>

            <div className="deposit-safety-note">
              <FaShieldAlt aria-hidden="true" />
              <p>
                Send <strong>Bitcoin on the Bitcoin network only</strong>. Sending another asset or
                using another network may result in permanent loss. This quote is an estimate; your
                wallet or exchange may charge a network fee.
              </p>
            </div>

            <form className="deposit-reference-form" onSubmit={submitDeposit}>
              <label htmlFor="deposit-transaction-reference">Transaction ID (TXID)</label>
              <div>
                <input
                  id="deposit-transaction-reference"
                  value={transactionReference}
                  onChange={(event) => setTransactionReference(event.target.value)}
                  placeholder="Paste the transaction ID after sending BTC"
                  maxLength={200}
                  required
                />
                <button type="submit" className="deposit-primary-button" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit for review'}
                  {!submitting && <FaArrowRight aria-hidden="true" />}
                </button>
              </div>
              <small>
                <FaClock aria-hidden="true" /> Your deposit is not credited automatically. Our team
                reviews the transaction before adding funds to your balance.
              </small>
            </form>
          </section>
        )}

        <section className="deposit-trust-strip">
          <div><FaLock aria-hidden="true" /><span><strong>Private & secure</strong><small>Use the receiving address shown in this payment step.</small></span></div>
          <div><FaShieldAlt aria-hidden="true" /><span><strong>Manually verified</strong><small>Funds are only credited after review.</small></span></div>
          <div><FaBitcoin aria-hidden="true" /><span><strong>Bitcoin deposits</strong><small>Use the Bitcoin main network only.</small></span></div>
        </section>
      </div>

      <div className="deposit-history-wrap">
        <FundsDepositRequest refreshKey={historyRefreshKey} />
      </div>
    </main>
  );
};

export default Deposit;
