import { useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheck, FiChevronRight, FiImage, FiMessageCircle, FiPaperclip, FiSend, FiShield, FiUser, FiX } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { apiRequest, getCurrentUser, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import { isPreviewableSupportImage, SUPPORT_ATTACHMENT_ACCEPT } from '../../lib/supportAttachments';
import './MongoSupportChat.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const suggestions = [
  { label: 'Account & verification', icon: <FiUser />, prompt: 'I need help with my account or verification.' },
  { label: 'Deposits', icon: <FiChevronRight />, prompt: 'I have a question about a deposit.' },
  { label: 'Withdrawals', icon: <FiChevronRight />, prompt: 'I need help with a withdrawal.' },
  { label: 'Buy crypto', icon: <FiChevronRight />, prompt: 'How do I buy crypto?' },
  { label: 'Trading', icon: <FiChevronRight />, prompt: 'I have a question about trading.' },
  { label: 'Copy trading', icon: <FiChevronRight />, prompt: 'How does copy trading work?' },
  { label: 'Profile & password', icon: <FiUser />, prompt: 'How do I update my profile or password?' },
  { label: 'Security', icon: <FiShield />, prompt: 'I have a security question.' },
];

const Attachment = ({ conversationId, messageId, attachment, admin = false }) => {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const load = async () => {
      try {
        const endpoint = admin
          ? `${API_BASE}/api/admin/support/${conversationId}/attachments/${messageId}`
          : `${API_BASE}/api/support/attachments/${conversationId}/${messageId}`;
        const response = await fetch(endpoint, { headers: authHeaders() });
        if (!response.ok) throw new Error('Attachment unavailable');
        const blob = await response.blob();
        const createdUrl = URL.createObjectURL(blob);
        if (active) { objectUrl = createdUrl; setUrl(createdUrl); }
        else URL.revokeObjectURL(createdUrl);
      } catch {
        if (active) setFailed(true);
      }
    };
    load();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [conversationId, messageId, admin]);

  if (failed) return <div className="mongo-support-attachment-failed"><FiAlertCircle /> Attachment unavailable</div>;
  if (!url) return <div className="mongo-support-attachment-loading">Loading attachment…</div>;
  const isImage = isPreviewableSupportImage(attachment?.mimetype);
  return isImage ? (
    <a className="mongo-support-image-link" href={url} target="_blank" rel="noreferrer">
      <img src={url} alt={attachment.originalName || 'Support attachment'} />
      <span><FiImage /> View full image</span>
    </a>
  ) : (
    <a className="mongo-support-file" href={url} target="_blank" rel="noreferrer" download={attachment?.originalName || 'support-attachment'}>
      <FiPaperclip /> <span>{attachment?.originalName || 'Support attachment'}</span>
    </a>
  );
};

const MongoSupportChat = () => {
  const user = getCurrentUser();
  const userId = user?.uid;
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const bottomRef = useRef(null);
  const conversationRef = useRef(null);
  const conversationRequestRef = useRef(0);
  const conversationLoadInFlightRef = useRef(false);

  const loadConversation = async ({ showLoading = false, force = false } = {}) => {
    if (conversationLoadInFlightRef.current && !force) return;
    conversationLoadInFlightRef.current = true;
    const requestId = ++conversationRequestRef.current;
    if (showLoading && !conversationRef.current) setLoading(true);
    try {
      const data = await apiRequest('/api/support/conversation', { headers: authHeaders() });
      if (requestId === conversationRequestRef.current) {
        conversationRef.current = data.conversation;
        setConversation(data.conversation);
        setError('');
      }
    } catch (requestError) {
      if (requestId === conversationRequestRef.current) setError(requestError.message || 'Support is unavailable.');
    } finally {
      if (requestId === conversationRequestRef.current) {
        conversationLoadInFlightRef.current = false;
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    conversationRequestRef.current += 1;
    conversationLoadInFlightRef.current = false;
    conversationRef.current = null;
    setConversation(null);

    if (!userId) {
      setLoading(false);
      return;
    }

    loadConversation({ showLoading: true });

    return () => {
      conversationRequestRef.current += 1;
      conversationLoadInFlightRef.current = false;
    };
  }, [userId]);
  useEffect(() => {
    const handleOpenSupport = (event) => {
      const message = String(event.detail?.message || '').trim();
      if (message) setText(message);
      setError('');
      setOpen(true);
    };
    window.addEventListener('open-support-chat', handleOpenSupport);
    return () => window.removeEventListener('open-support-chat', handleOpenSupport);
  }, []);
  useEffect(() => {
    if (!open || !userId) return undefined;
    const interval = window.setInterval(() => loadConversation(), 5000);
    return () => window.clearInterval(interval);
  }, [open, userId]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [conversation?.messages?.length, open]);

  const send = async (event) => {
    event?.preventDefault();
    const message = text.trim();
    if ((!message && !file) || sending) return;
    setSending(true);
    setError('');
    try {
      const body = new FormData();
      if (message) body.append('text', message);
      if (file) body.append('attachment', file);
      await apiRequest('/api/support/conversation/messages', { method: 'POST', headers: authHeaders(), body });
      setText('');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      await loadConversation({ force: true });
    } catch (requestError) {
      setError(requestError.message || 'Message was not sent.');
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = (event) => {
    const nextFile = event.target.files?.[0] || null;
    if (nextFile && nextFile.size > 8 * 1024 * 1024) {
      setError('Attachments must be 8 MB or smaller.');
      event.target.value = '';
      setFile(null);
      return;
    }
    setError('');
    setFile(nextFile);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send(event);
    }
  };

  const escalate = async () => {
    try {
      setError('');
      await apiRequest('/api/support/conversation/escalate', { method: 'POST', headers: authHeaders() });
      await loadConversation({ force: true });
    } catch (requestError) {
      setError(requestError.message || 'Unable to reach support.');
    }
  };

  const mode = conversation?.mode || (conversation?.escalated ? 'escalation' : 'normal');
  const humanActive = mode === 'human' || conversation?.escalated;

  return (
    <div className="mongo-support-widget">
      {open && (
        <section className="mongo-support-panel" aria-label="Support conversation">
          <header className="mongo-support-header">
            <div className="mongo-support-brand">
              <div className="mongo-support-brand-icon"><FiMessageCircle /></div>
              <div>
                <span>Crypto Assets Tradestop</span>
                <strong>{!user ? 'Guest support' : humanActive ? 'Live Support' : 'Support Assistant'}</strong>
                <small><i /> {!user ? 'Account support is available after sign in' : humanActive ? 'Support team notified' : 'Usually replies instantly'}</small>
              </div>
            </div>
            <button type="button" className="mongo-support-close" aria-label="Close support" onClick={() => setOpen(false)}><FiX /></button>
          </header>

          {user ? (
            <>
              <div className="mongo-support-statusbar">
                <span className={`mongo-support-mode ${mode}`}>
                  {mode === 'deescalation' ? 'Calm assistance' : mode === 'escalation' ? 'Agent requested' : mode === 'human' ? 'Human support' : 'AI support'}
                </span>
                {humanActive && <span className="mongo-support-secure"><FiShield /> Secure support</span>}
              </div>

              <div className="mongo-support-messages">
            {loading && !conversation && <p className="mongo-support-loading">Loading your secure support inbox…</p>}
            {!conversation?.messages?.length && !loading && (
              <div className="mongo-support-welcome">
                <div className="mongo-support-welcome-icon"><FiMessageCircle /></div>
                <h3>How can we help?</h3>
                <p>Ask about account access, funds, crypto purchases, markets, trading, verification, or security.</p>
                <div className="mongo-support-suggestions">
                  {suggestions.map((item) => (
                    <button type="button" key={item.label} onClick={() => setText(item.prompt)}>{item.icon}<span>{item.label}</span><FiChevronRight /></button>
                  ))}
                </div>
              </div>
            )}
            {(conversation?.messages || []).map((item) => (
              <div key={item._id} className={`mongo-support-message ${item.senderRole === 'user' ? 'mine' : 'theirs'}`}>
                <div className="mongo-support-message-meta">
                  <span>{item.senderRole === 'user' ? 'You' : 'Support'}</span>
                  <time>{item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</time>
                </div>
                {item.text && <p>{item.text}</p>}
                {item.attachment?.storagePath && <Attachment conversationId={conversation._id} messageId={item._id} attachment={item.attachment} />}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {conversation?.escalated && <div className="mongo-support-escalated"><FiCheck /><span><strong>Your request is with Support.</strong><small>A human agent has been notified. You can continue sending details here.</small></span></div>}
          {error && <p className="mongo-support-error" role="alert">{error}</p>}

          {file && (
            <div className="mongo-support-file-preview">
              <FiPaperclip /><span>{file.name}</span><small>{Math.round(file.size / 1024)} KB</small>
              <button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }}><FiX /></button>
            </div>
          )}

          <div className="mongo-support-composer-wrap">
            <form className="mongo-support-composer" onSubmit={send}>
              <input ref={fileRef} type="file" accept={SUPPORT_ATTACHMENT_ACCEPT} hidden onChange={handleFileChange} />
              <button type="button" className="mongo-support-icon-btn" title="Attach screenshot or file" onClick={() => fileRef.current?.click()}><FiPaperclip /></button>
              <textarea value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown} maxLength={4000} placeholder="Type your message…" rows={1} />
              <button className="mongo-support-send" disabled={sending || (!text.trim() && !file)} title="Send message">{sending ? <span className="mongo-support-spinner" /> : <FiSend />}</button>
            </form>
            <small className="mongo-support-composer-hint">Enter to send · Shift + Enter for a new line · Images and documents up to 8 MB</small>
          </div>

          {!conversation?.escalated && <button type="button" className="mongo-support-human" onClick={escalate}><FiUser /> Need a human agent? <span>Connect me</span></button>}
            </>
          ) : (
            <div className="mongo-support-guest">
              <div className="mongo-support-welcome-icon"><FiShield /></div>
              <h3>Secure support starts with your account</h3>
              <p>
                Sign in to send messages and keep account-specific questions in a protected
                conversation. New here? Create an account to get started.
              </p>
              <div className="mongo-support-guest-actions">
                <Link to="/login" onClick={() => setOpen(false)}>Sign in</Link>
                <Link to="/signup" onClick={() => setOpen(false)}>Create account</Link>
              </div>
            </div>
          )}
        </section>
      )}
      <button className={`mongo-support-launcher ${open ? 'open' : ''}`} type="button" onClick={() => {
        const shouldOpen = !open;
        setOpen(shouldOpen);
        if (shouldOpen && userId) loadConversation({ force: true });
      }} aria-label={open ? 'Close support chat' : 'Open support chat'}>
        <span className="mongo-support-launcher-icon">{open ? <FiX /> : <FiMessageCircle />}</span>
        <span className="mongo-support-launcher-copy"><strong>{open ? 'Close' : 'Support'}</strong><small>{open ? 'Chat' : user ? 'We’re online' : 'Sign in to chat'}</small></span>
        {!open && <i className="mongo-support-online" />}
      </button>
    </div>
  );
};

export default MongoSupportChat;
