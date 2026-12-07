import { useCallback, useEffect, useState } from 'react';
import { getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminKYC.css';

const API_BASE = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');
const authHeaders = () => ({ Authorization: `Bearer ${getStoredAuthToken()}` });

const statusColors = {
  pending: '#ffc107',
  verified: '#28a745',
  rejected: '#dc3545',
};

const AdminKYC = () => {
  const [kycList, setKycList] = useState({});
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [noteInput, setNoteInput] = useState({});
  const [rejectingEmail, setRejectingEmail] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [resubmissionInstructions, setResubmissionInstructions] = useState('');
  const [actionLoading, setActionLoading] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [clearingReviewed, setClearingReviewed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [documentLoading, setDocumentLoading] = useState('');
  const [documentPreview, setDocumentPreview] = useState(null);

  const openDocument = async (kyc, field) => {
    setDocumentLoading(`${kyc._id}:${field}`);
    try {
      const response = await fetch(`${API_BASE}/api/admin/kyc/${kyc._id}/document/${field}`, {
        headers: authHeaders(),
      });
      if (!response.ok) throw new Error('Unable to open document.');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const mimeType = blob.type || response.headers.get('Content-Type') || 'application/octet-stream';
      const extensionByMimeType = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
      };
      const extension = extensionByMimeType[mimeType] || 'file';
      setDocumentPreview({
        url: objectUrl,
        name: `${kyc.fullName || kyc.email} - ${field === 'identity' ? 'Identity document' : 'Proof of address'}.${extension}`,
        mimeType,
      });
    } catch (requestError) {
      setError(requestError.message || 'Unable to open document.');
    } finally {
      setDocumentLoading('');
    }
  };

  useEffect(() => {
    const objectUrl = documentPreview?.url;
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [documentPreview?.url]);

  useEffect(() => {
    if (!documentPreview) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setDocumentPreview(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [documentPreview]);

  // Fetch all KYC submissions
  const fetchKYCList = useCallback(async () => {
    const res = await fetch(`${API_BASE}/api/admin/kyc`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to load KYC submissions.');
    return Object.fromEntries(
      (data.submissions || []).map((submission) => [submission.email, submission])
    );
  }, []);

  useEffect(() => {
    fetchKYCList()
      .then(setKycList)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [fetchKYCList]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      setKycList(await fetchKYCList());
    } catch (requestError) {
      setError(requestError.message || 'Unable to refresh KYC submissions.');
    } finally {
      setRefreshing(false);
    }
  };

  // Approve or reject KYC
  const handleKYCAction = async (kyc, status) => {
    if (
      status === 'rejected' &&
      (!rejectionReason.trim() || !resubmissionInstructions.trim())
    ) {
      setError('Add a rejection reason and resubmission instructions before rejecting this case.');
      return false;
    }
    if (status === 'verified' && !window.confirm(`Approve KYC for ${kyc.email}?`)) return false;
    if (status === 'rejected' && !window.confirm(`Reject KYC for ${kyc.email} and send the guidance below?`))
      return false;
    setActionLoading((prev) => ({ ...prev, [kyc.email]: true }));
    setError('');
    setNotice('');
    try {
      const res = await fetch(`${API_BASE}/api/admin/kyc/${kyc._id}/review`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          message: status === 'verified' ? 'Your identity verification was approved.' : undefined,
          rejectionReason: status === 'rejected' ? rejectionReason.trim() : undefined,
          resubmissionInstructions:
            status === 'rejected' ? resubmissionInstructions.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'KYC review failed.');
      setKycList(await fetchKYCList());
      setNotice(
        data.warning
          ? `KYC for ${kyc.email} was ${status}. ${data.warning}`
          : `KYC for ${kyc.email} was ${status}.`
      );
      setRejectingEmail('');
      setRejectionReason('');
      setResubmissionInstructions('');
      return true;
    } catch (requestError) {
      setError(requestError.message || 'KYC review failed.');
      return false;
    } finally {
      setActionLoading((prev) => ({ ...prev, [kyc.email]: false }));
    }
  };

  const handleRejectSubmit = async (event, kyc) => {
    event.preventDefault();
    if (!rejectionReason.trim() || !resubmissionInstructions.trim()) {
      setError('Provide both the reason for rejection and the steps needed to complete verification.');
      return;
    }
    await handleKYCAction(kyc, 'rejected');
  };

  // Save admin note
  const handleNoteSave = async (kyc) => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/kyc/${kyc._id}/note`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteInput[kyc.email] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save note.');
      setKycList(await fetchKYCList());
      setNoteInput((prev) => ({ ...prev, [kyc.email]: '' }));
    } catch (requestError) {
      setError(requestError.message || 'Unable to save note.');
    }
  };

  // Delete KYC record and files
  const handleDelete = async (kyc) => {
    if (
      !window.confirm(`Permanently delete the KYC submission for ${kyc.email} and its documents?`)
    )
      return;
    setActionLoading((prev) => ({ ...prev, [kyc.email]: true }));
    setError('');
    setNotice('');
    try {
      const res = await fetch(`${API_BASE}/api/admin/kyc/${kyc._id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to delete KYC submission.');
      setKycList(await fetchKYCList());
      setNotice(
        data.cleanupWarnings?.length
          ? `The record was deleted, but ${data.cleanupWarnings.length} document cleanup warning(s) need attention.`
          : `The reviewed KYC record for ${kyc.email} was deleted.`
      );
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete KYC submission.');
    } finally {
      setActionLoading((prev) => ({ ...prev, [kyc.email]: false }));
    }
  };

  const reviewedCount = Object.values(kycList).filter(
    (kyc) => ['verified', 'rejected'].includes(kyc.kycStatus)
  ).length;
  const hasActiveAction = Object.values(actionLoading).some(Boolean);

  const handleClearReviewed = async () => {
    if (!reviewedCount) return;
    if (
      !window.confirm(
        `Permanently delete ${reviewedCount} approved or rejected KYC record(s) and their uploaded documents? Pending submissions will remain.`
      )
    ) {
      return;
    }

    setClearingReviewed(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`${API_BASE}/api/admin/kyc/reviewed`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to clear reviewed submissions.');
      setKycList(await fetchKYCList());
      setNotice(
        data.cleanupWarnings?.length
          ? `${data.deletedCount} reviewed record(s) deleted. ${data.cleanupWarnings.length} document cleanup warning(s) need attention.`
          : `${data.deletedCount} reviewed record(s) deleted.`
      );
    } catch (requestError) {
      setError(requestError.message || 'Unable to clear reviewed submissions.');
    } finally {
      setClearingReviewed(false);
    }
  };

  const submissions = Object.values(kycList);
  const counts = {
    all: submissions.length,
    pending: submissions.filter((kyc) => kyc.kycStatus === 'pending').length,
    verified: submissions.filter((kyc) => kyc.kycStatus === 'verified').length,
    rejected: submissions.filter((kyc) => kyc.kycStatus === 'rejected').length,
  };
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = submissions.filter((kyc) => {
    const matchesStatus = statusFilter === 'all' || kyc.kycStatus === statusFilter;
    const matchesSearch = [kyc.fullName, kyc.email, kyc.kycStatus].some((value) =>
      String(value || '').toLowerCase().includes(normalizedSearch)
    );
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="kyc-admin-outer">
      <header className="kyc-admin-heading">
        <div>
          <span className="kyc-admin-eyebrow">COMPLIANCE WORKSPACE</span>
          <h2 className="kyc-admin-title">KYC Review</h2>
          <p>Review identity checks, manage decisions, and securely clear completed cases.</p>
        </div>
        <div className="kyc-admin-heading-actions">
          <button
            type="button"
            className="kyc-admin-btn refresh"
            onClick={handleRefresh}
            disabled={refreshing || loading}
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            className="kyc-admin-btn clear-reviewed"
            onClick={handleClearReviewed}
            disabled={!reviewedCount || clearingReviewed || hasActiveAction}
          >
            {clearingReviewed ? 'Clearing…' : `Clear reviewed (${reviewedCount})`}
          </button>
        </div>
      </header>
      <div className="kyc-admin-summary" aria-label="KYC submission totals">
        <div><span>Total cases</span><strong>{counts.all}</strong></div>
        <div><span>Awaiting review</span><strong>{counts.pending}</strong></div>
        <div><span>Approved</span><strong>{counts.verified}</strong></div>
        <div><span>Declined</span><strong>{counts.rejected}</strong></div>
      </div>
      {error && (
        <div className="kyc-admin-error" role="alert">
          {error}
        </div>
      )}
      {notice && <div className="kyc-admin-notice" role="status">{notice}</div>}
      <div className="kyc-admin-toolbar">
        <input
          className="kyc-admin-search"
          type="search"
          placeholder="Search name, email, or status"
          aria-label="Search KYC submissions"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="kyc-admin-filter"
          aria-label="Filter submissions by status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="all">All statuses ({counts.all})</option>
          <option value="pending">Awaiting review ({counts.pending})</option>
          <option value="verified">Approved ({counts.verified})</option>
          <option value="rejected">Declined ({counts.rejected})</option>
        </select>
      </div>
      {loading ? (
        <div className="kyc-admin-loading" role="status">Loading submissions…</div>
      ) : filtered.length === 0 ? (
        <div className="kyc-admin-empty">
          <strong>No matching submissions</strong>
          <span>Try changing the status filter or search terms.</span>
        </div>
      ) : (
        filtered.map((kyc) => (
          <div
            key={kyc.email}
            className={`kyc-admin-card ${expanded[kyc.email] ? 'expanded' : ''}`}
          >
            <button
              type="button"
              className="kyc-admin-card-header"
              aria-expanded={Boolean(expanded[kyc.email])}
              aria-label={`Toggle details for ${kyc.fullName || kyc.email}`}
              onClick={() =>
                setExpanded((prev) => ({
                  ...prev,
                  [kyc.email]: !prev[kyc.email],
                }))
              }
            >
              <div>
                <span className="kyc-admin-name">{kyc.fullName}</span>
                <span className="kyc-admin-email">&lt;{kyc.email}&gt;</span>
              </div>
              <span
                className="kyc-admin-status"
                style={{
                  background: statusColors[kyc.kycStatus] || '#888',
                  color: '#fff',
                }}
              >
                {kyc.kycStatus}
              </span>
            </button>
            {expanded[kyc.email] && (
              <div className="kyc-admin-card-body">
                <div className="kyc-admin-fields">
                  <div>
                    <b>Phone:</b> {kyc.phone}
                  </div>
                  <div>
                    <b>DOB:</b> {kyc.dob}
                  </div>
                  <div>
                    <b>Country:</b> {kyc.country || 'Not provided'}
                  </div>
                  <div>
                    <b>Address:</b> {kyc.address}
                  </div>
                  <div>
                    <b>Submitted:</b> {kyc.date && new Date(kyc.date).toLocaleString()}
                  </div>
                </div>
                <div className="kyc-admin-docs">
                  <div>
                    <b>Identity document ({kyc.identityDocumentType || 'legacy'}):</b>{' '}
                    {kyc.hasIdentityDocument ? (
                      <button
                        type="button"
                        className="kyc-admin-btn"
                        disabled={Boolean(documentLoading)}
                        onClick={() => openDocument(kyc, 'identity')}
                      >
                        {documentLoading === `${kyc._id}:identity` ? 'Opening…' : 'View document'}
                      </button>
                    ) : (
                      <span style={{ color: '#888' }}>Not uploaded</span>
                    )}
                  </div>
                  <div>
                    <b>
                      {kyc.documentWorkflowVersion >= 2
                        ? 'Proof of address:'
                        : 'Secondary document (legacy):'}{' '}
                    </b>
                    {kyc.hasSecondaryDocument ? (
                      <button
                        type="button"
                        className="kyc-admin-btn"
                        disabled={Boolean(documentLoading)}
                        onClick={() => openDocument(kyc, 'secondary')}
                      >
                        {documentLoading === `${kyc._id}:secondary` ? 'Opening…' : 'View document'}
                      </button>
                    ) : (
                      <span style={{ color: '#888' }}>Not uploaded</span>
                    )}
                  </div>
                </div>
                <div className="kyc-admin-actions">
                  {kyc.kycStatus === 'pending' && (
                    <>
                      <button
                        className="kyc-admin-btn verify"
                        disabled={actionLoading[kyc.email] || clearingReviewed}
                        onClick={() => handleKYCAction(kyc, 'verified')}
                      >
                        {actionLoading[kyc.email] ? 'Processing...' : 'Verify'}
                      </button>
                      <button
                        className="kyc-admin-btn reject"
                        disabled={actionLoading[kyc.email] || clearingReviewed}
                        aria-expanded={rejectingEmail === kyc.email}
                        onClick={() => {
                          setError('');
                          setRejectingEmail((current) =>
                            current === kyc.email ? '' : kyc.email
                          );
                          setRejectionReason('');
                          setResubmissionInstructions('');
                        }}
                      >
                        {rejectingEmail === kyc.email ? 'Cancel' : 'Reject'}
                      </button>
                    </>
                  )}
                  {rejectingEmail === kyc.email && kyc.kycStatus === 'pending' && (
                    <form
                      className="kyc-rejection-form"
                      onSubmit={(event) => handleRejectSubmit(event, kyc)}
                    >
                      <div>
                        <strong>Send clear review feedback</strong>
                        <p>
                          The applicant will see both fields on their dashboard and verification
                          page.
                        </p>
                      </div>
                      <label>
                        Reason for rejection
                        <textarea
                          value={rejectionReason}
                          onChange={(event) => setRejectionReason(event.target.value)}
                          maxLength={300}
                          rows={3}
                          placeholder="Explain what could not be verified."
                          required
                        />
                        <small>{rejectionReason.length}/300</small>
                      </label>
                      <label>
                        What to do next
                        <textarea
                          value={resubmissionInstructions}
                          onChange={(event) => setResubmissionInstructions(event.target.value)}
                          maxLength={600}
                          rows={3}
                          placeholder="List the document or corrections needed to complete verification."
                          required
                        />
                        <small>{resubmissionInstructions.length}/600</small>
                      </label>
                      <button
                        type="submit"
                        className="kyc-admin-btn reject-submit"
                        disabled={actionLoading[kyc.email] || clearingReviewed}
                      >
                        {actionLoading[kyc.email] ? 'Sending guidance…' : 'Reject and notify user'}
                      </button>
                    </form>
                  )}
                  {kyc.kycStatus !== 'pending' && (
                    <div className="kyc-admin-reviewed-actions">
                      <span>
                        <b>Message sent to applicant:</b>
                        <span className="kyc-admin-review-message">
                          {kyc.kycMessage || 'No review message was recorded.'}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="kyc-admin-btn delete-record"
                        disabled={actionLoading[kyc.email] || clearingReviewed}
                        onClick={() => handleDelete(kyc)}
                      >
                        {actionLoading[kyc.email] ? 'Deleting…' : 'Delete record'}
                      </button>
                    </div>
                  )}
                </div>
                <div className="kyc-admin-note">
                  <b>Admin Note:</b>{' '}
                  <span style={{ color: '#007bff' }}>{kyc.adminNote || 'None'}</span>
                  <div style={{ marginTop: 6 }}>
                    <input
                      className="kyc-admin-note-input"
                      placeholder="Add note..."
                      value={noteInput[kyc.email] || ''}
                      onChange={(e) =>
                        setNoteInput((prev) => ({
                          ...prev,
                          [kyc.email]: e.target.value,
                        }))
                      }
                    />
                    <button className="kyc-admin-btn note" onClick={() => handleNoteSave(kyc)}>
                      Save Note
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))
      )}
      {documentPreview && (
        <div
          className="kyc-document-modal"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDocumentPreview(null);
          }}
        >
          <section className="kyc-document-dialog" role="dialog" aria-modal="true" aria-label={documentPreview.name}>
            <header>
              <strong>{documentPreview.name}</strong>
              <div>
                <a href={documentPreview.url} download={documentPreview.name}>
                  Download
                </a>
                <button type="button" onClick={() => setDocumentPreview(null)} aria-label="Close document preview">
                  Close
                </button>
              </div>
            </header>
            <div className="kyc-document-preview">
              {documentPreview.mimeType.startsWith('image/') ? (
                <img src={documentPreview.url} alt={documentPreview.name} />
              ) : documentPreview.mimeType === 'application/pdf' ? (
                <iframe src={documentPreview.url} title={documentPreview.name} />
              ) : (
                <p>
                  This document type cannot be previewed in the browser. Use Download to view it.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminKYC;
