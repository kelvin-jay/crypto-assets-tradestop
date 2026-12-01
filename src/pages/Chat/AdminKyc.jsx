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
  const [actionLoading, setActionLoading] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [clearingReviewed, setClearingReviewed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const openDocument = async (kyc, field) => {
    try {
      const response = await fetch(`${API_BASE}/api/admin/kyc/${kyc._id}/document/${field}`, {
        headers: authHeaders(),
      });
      if (!response.ok) throw new Error('Unable to open document.');
      const objectUrl = URL.createObjectURL(await response.blob());
      window.open(objectUrl, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (requestError) {
      setError(requestError.message || 'Unable to open document.');
    }
  };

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
    const message =
      status === 'rejected' ? prompt('Enter rejection reason:') : 'Your KYC has been verified!';
    if (message === null) return;
    if (!window.confirm(`${status === 'verified' ? 'Approve' : 'Reject'} KYC for ${kyc.email}?`))
      return;
    setActionLoading((prev) => ({ ...prev, [kyc.email]: true }));
    setError('');
    setNotice('');
    try {
      const res = await fetch(`${API_BASE}/api/admin/kyc/${kyc._id}/review`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, message }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'KYC review failed.');
      setKycList(await fetchKYCList());
      setNotice(`KYC for ${kyc.email} was ${status}.`);
    } catch (requestError) {
      setError(requestError.message || 'KYC review failed.');
    } finally {
      setActionLoading((prev) => ({ ...prev, [kyc.email]: false }));
    }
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
                        onClick={() => openDocument(kyc, 'identity')}
                      >
                        View document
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
                        onClick={() => openDocument(kyc, 'secondary')}
                      >
                        View document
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
                        onClick={() => handleKYCAction(kyc, 'rejected')}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {kyc.kycStatus !== 'pending' && (
                    <div className="kyc-admin-reviewed-actions">
                      <span>
                        <b>Admin Message:</b> {kyc.kycMessage}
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
    </div>
  );
};

export default AdminKYC;
