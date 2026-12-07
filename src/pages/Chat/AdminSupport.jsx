import { useCallback, useEffect, useRef, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiImage, FiMessageCircle, FiPaperclip, FiSend, FiShield, FiUser, FiX } from 'react-icons/fi';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import { isPreviewableSupportImage, SUPPORT_ATTACHMENT_ACCEPT } from '../../lib/supportAttachments';
import './AdminSupport.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
const headers = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const Attachment = ({ conversationId, messageId, attachment }) => {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    (async () => {
      try {
        const response = await fetch(`${API_BASE}/api/admin/support/${conversationId}/attachments/${messageId}`, { headers: headers() });
        if (!response.ok) throw new Error('Attachment unavailable');
        const createdUrl = URL.createObjectURL(await response.blob());
        if (active) { objectUrl = createdUrl; setUrl(createdUrl); }
        else URL.revokeObjectURL(createdUrl);
      } catch { if (active) setFailed(true); }
    })();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [conversationId, messageId]);
  if (failed) return <div className="admin-support-attachment-failed">Attachment unavailable</div>;
  if (!url) return <div className="admin-support-attachment-loading">Loading attachment…</div>;
  return isPreviewableSupportImage(attachment?.mimetype) ? (
    <a className="admin-support-image-link" href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.originalName || 'Support attachment'} /><span><FiImage /> Open full image</span></a>
  ) : <a className="admin-support-file" href={url} target="_blank" rel="noreferrer" download={attachment?.originalName || 'support-attachment'}><FiPaperclip /> {attachment?.originalName || 'Support attachment'}</a>;
};

const AdminSupport = () => {
  const [rows, setRows] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [conversation, setConversation] = useState(null);
  const [statusFilter, setStatusFilter] = useState('open');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reply, setReply] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const bottomRef = useRef(null);
  const selectedIdRef = useRef('');
  const conversationRequestRef = useRef(0);
  const inboxRequestRef = useRef(0);
  const inboxInFlightRef = useRef(false);
  const threadInFlightRef = useRef(new Set());

  const loadInbox = useCallback(async ({ showLoading = false } = {}) => {
    const requestId = ++inboxRequestRef.current;
    if (showLoading) setLoading(true);
    const query = new URLSearchParams({ page: String(page), limit: '25' });
    if (statusFilter !== 'all') query.set('status', statusFilter);
    try {
      const data = await apiRequest(`/api/admin/support?${query}`, { headers: headers() });
      if (requestId === inboxRequestRef.current) {
        setRows(data.conversations || []);
        setPages(Math.max(1, data.pages || 1));
        setError('');
      }
    } catch (requestError) {
      if (requestId === inboxRequestRef.current) setError(requestError.message || 'Could not load support inbox.');
    } finally {
      if (showLoading && requestId === inboxRequestRef.current) setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadInbox({ showLoading: true });
  }, [loadInbox]);

  // Background inbox refreshes never toggle the initial loading indicator.
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!active || inboxInFlightRef.current) return;
      inboxInFlightRef.current = true;
      try {
        await loadInbox();
      } finally {
        inboxInFlightRef.current = false;
      }
    };
    const interval = window.setInterval(refresh, 5000);
    return () => { active = false; window.clearInterval(interval); };
  }, [loadInbox]);

  const loadConversation = useCallback(async (id) => {
    if (!id) return;
    const requestId = ++conversationRequestRef.current;
    try {
      const data = await apiRequest(`/api/admin/support/${id}`, { headers: headers() });
      if (requestId === conversationRequestRef.current && selectedIdRef.current === id) {
        setConversation(data.conversation);
        setError('');
      }
    } catch (requestError) {
      if (requestId === conversationRequestRef.current && selectedIdRef.current === id) {
        setError(requestError.message || 'Could not load conversation.');
      }
    }
  }, []);

  const openConversation = async (id) => {
    if (!id) return;
    const changed = selectedIdRef.current !== id;
    selectedIdRef.current = id;
    setSelectedId(id);
    setError('');
    if (changed) setConversation(null);
    await loadConversation(id);
  };

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    const refresh = async () => {
      if (!active || threadInFlightRef.current.has(selectedId)) return;
      threadInFlightRef.current.add(selectedId);
      try {
        await loadConversation(selectedId);
      } finally {
        threadInFlightRef.current.delete(selectedId);
      }
    };
    const interval = window.setInterval(refresh, 5000);
    return () => { active = false; window.clearInterval(interval); };
  }, [selectedId, loadConversation]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [conversation?.messages?.length]);

  const sendReply = async (event) => {
    event?.preventDefault();
    if ((!reply.trim() && !file) || !selectedIdRef.current || busy) return;
    const targetId = selectedIdRef.current;
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      if (reply.trim()) body.append('text', reply.trim());
      if (file) body.append('attachment', file);
      await apiRequest(`/api/admin/support/${targetId}/messages`, { method: 'POST', headers: headers(), body });
      setReply('');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      // Refresh the thread in place; never clear it during a reply.
      await loadConversation(targetId);
      await loadInbox();
    } catch (requestError) {
      setError(requestError.message || 'Could not send reply.');
    } finally {
      setBusy(false);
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
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
      event.preventDefault();
      sendReply(event);
    }
  };

  const updateConversation = async (updates) => {
    const targetId = selectedIdRef.current;
    if (!targetId) return;
    setBusy(true);
    setError('');
    try {
      const data = await apiRequest(`/api/admin/support/${targetId}`, {
        method: 'PATCH',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (selectedIdRef.current === targetId) {
        setConversation((current) => current ? { ...current, ...(data.conversation || updates) } : current);
      }
      await loadInbox();
    } catch (requestError) {
      setError(requestError.message || 'Could not update conversation.');
    } finally {
      setBusy(false);
    }
  };

  const mode = conversation?.mode || (conversation?.escalated ? 'escalation' : 'normal');
  const modeLabel = { normal: 'AI support', deescalation: 'De-escalation', escalation: 'Escalated', human: 'Human takeover' }[mode] || 'AI support';

  return (
    <div className="admin-support">
      <div className="admin-support-heading">
        <div><p>Operations · Customer Care</p><h2>Support inbox</h2></div>
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="open">Open</option><option value="pending">Pending</option><option value="resolved">Resolved</option><option value="all">All conversations</option></select>
      </div>
      {error && <div className="admin-support-error" role="alert">{error}</div>}
      <div className="admin-support-layout">
        <aside className="admin-support-list">
          <div className="admin-support-list-title"><span>Conversations</span><small>{rows.length} shown</small></div>
          {loading && <p className="admin-support-list-empty">Loading inbox…</p>}
          {!loading && !rows.length && <p className="admin-support-list-empty">No conversations in this view.</p>}
          {rows.map((row) => {
            const rowMode = row.mode || (row.escalated ? 'escalation' : 'normal');
            return <button type="button" key={row._id} className={selectedId === row._id ? 'selected' : ''} onClick={() => openConversation(row._id)}>
              <div className="admin-support-userline"><strong>{row.user?.name || 'User'}</strong>{row.unreadCount ? <b>{row.unreadCount}</b> : null}</div>
              <span>{row.user?.email}</span><small>{row.lastMessage?.text || (row.lastMessage?.attachment ? 'Attachment' : 'No messages')}</small>
              <div className="admin-support-row-meta"><i className={`mode-dot ${rowMode}`} /> {rowMode === 'deescalation' ? 'de-escalation' : rowMode} · {row.priority}</div>
            </button>;
          })}
          <div className="admin-support-paging"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Prev</button><span>{page}/{pages}</span><button disabled={page >= pages} onClick={() => setPage((value) => Math.min(pages, value + 1))}>Next</button></div>
        </aside>

        <section className="admin-support-thread">
          {!conversation ? <div className="admin-support-empty"><FiMessageCircle /><strong>Select a conversation</strong><span>Choose a customer from the inbox to view the secure thread.</span></div> : <>
            <div className="admin-support-thread-head">
              <div className="admin-support-customer"><div className="admin-support-avatar"><FiUser /></div><div><strong>{conversation.user?.name || 'User'}</strong><span>{conversation.user?.email}</span></div></div>
              <div className={`admin-support-mode ${mode}`}><i /> {modeLabel}</div>
              <label>Status<select disabled={busy} value={conversation.status} onChange={(event) => updateConversation({ status: event.target.value })}><option value="open">Open</option><option value="pending">Pending</option><option value="resolved">Resolved</option></select></label>
              <label>Priority<select disabled={busy} value={conversation.priority} onChange={(event) => updateConversation({ priority: event.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
            </div>

            <div className="admin-support-controlbar">
              <span><FiShield /> Secure customer conversation</span>
              <div>
                <button type="button" className={mode === 'deescalation' ? 'active' : ''} disabled={busy} onClick={() => updateConversation({ mode: 'deescalation' })}><FiCheckCircle /> De-escalation</button>
                <button type="button" className={mode === 'escalation' ? 'active danger' : 'danger'} disabled={busy} onClick={() => updateConversation({ mode: 'escalation', escalated: true })}><FiAlertTriangle /> Escalate</button>
                <button type="button" className={mode === 'human' ? 'active' : ''} disabled={busy} onClick={() => updateConversation({ mode: 'human', escalated: false })}><FiUser /> Human takeover</button>
                <button type="button" className={mode === 'normal' ? 'active' : ''} disabled={busy} onClick={() => updateConversation({ mode: 'normal', escalated: false })}>Return to AI</button>
              </div>
            </div>

            <div className="admin-support-messages">
              {(conversation.messages || []).map((item) => <article className={item.senderRole === 'user' ? 'user' : 'agent'} key={item._id}>
                <span>{item.senderRole === 'user' ? 'Customer' : 'Support'} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</span>
                {item.text && <p>{item.text}</p>}
                {item.attachment?.storagePath && <Attachment conversationId={conversation._id} messageId={item._id} attachment={item.attachment} />}
              </article>)}
              <div ref={bottomRef} />
            </div>

            {file && <div className="admin-support-file-preview"><FiPaperclip /><span>{file.name}</span><small>{Math.round(file.size / 1024)} KB</small><button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }}><FiX /></button></div>}
            <div className="admin-support-composer-wrap">
              <form onSubmit={sendReply} className="admin-support-composer">
                <input ref={fileRef} type="file" accept={SUPPORT_ATTACHMENT_ACCEPT} hidden onChange={handleFileChange} />
                <button type="button" className="admin-support-attach" onClick={() => fileRef.current?.click()} title="Attach screenshot or file"><FiPaperclip /></button>
                <textarea value={reply} onChange={(event) => setReply(event.target.value)} onKeyDown={onKeyDown} maxLength={4000} rows={2} placeholder="Write a secure reply to the customer…" />
                <button className="admin-support-send" disabled={busy || (!reply.trim() && !file)}>{busy ? 'Sending…' : <><FiSend /> Send</>}</button>
              </form>
              <small>Enter to send · Shift + Enter for a new line · Images and documents up to 8 MB</small>
            </div>
          </>}
        </section>
      </div>
    </div>
  );
};

export default AdminSupport;
