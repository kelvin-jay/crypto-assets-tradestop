import React, { useEffect, useState } from 'react';
import { apiRequest, getStoredAuthToken } from '../../lib/mongoCompat/shared';
import './AdminAudit.css';

const AdminAudit = () => {
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(`/api/admin/audit-logs?page=${page}&limit=50`, {
      headers: { Authorization: `Bearer ${getStoredAuthToken()}` },
    })
      .then((data) => {
        if (!active) return;
        setLogs(data.logs || []);
        setPages(data.pages || 1);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Could not load audit logs.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <div className="admin-audit">
      <p className="admin-audit-eyebrow">Security and accountability</p>
      <h2>Audit Logs</h2>
      {error && (
        <div className="admin-audit-error" role="alert">
          {error}
        </div>
      )}
      <div className="admin-audit-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Resource</th>
              <th>Change</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="admin-audit-empty">
                  Loading audit events...
                </td>
              </tr>
            )}
            {!loading && logs.length === 0 && (
              <tr>
                <td colSpan={6} className="admin-audit-empty">
                  No events recorded.
                </td>
              </tr>
            )}
            {!loading &&
              logs.map((entry) => (
                <tr key={entry._id}>
                  <td>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : '-'}</td>
                  <td>
                    {entry.actor?.email || entry.admin?.email || 'Unknown actor'}
                    <span>{entry.actorType || (entry.admin ? 'admin' : 'system')}</span>
                  </td>
                  <td>{entry.action}</td>
                  <td>
                    {entry.resourceType}: {entry.resourceId}
                  </td>
                  <td>
                    <details>
                      <summary>Details</summary>
                      <pre>
                        {JSON.stringify(
                          { previous: entry.previousState, next: entry.newState },
                          null,
                          2
                        )}
                      </pre>
                    </details>
                  </td>
                  <td>{entry.ipAddress || '-'}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="admin-audit-pagination">
        <span>
          Page {page} of {pages}
        </span>
        <div>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= pages || loading}
            onClick={() => setPage((value) => Math.min(pages, value + 1))}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminAudit;
