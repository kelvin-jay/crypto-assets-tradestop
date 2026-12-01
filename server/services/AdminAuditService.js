import AdminAuditLog from '../models/AdminAuditLog.js';

export const writeAdminAuditLog = (req, entry, session) => {
  const auditEntry = {
    admin: req.user.role === 'admin' ? req.user._id : null,
    actor: req.user._id,
    actorType: req.user.role === 'admin' ? 'admin' : 'user',
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: String(entry.resourceId),
    previousState: entry.previousState ?? null,
    newState: entry.newState ?? null,
    ipAddress: req.ip || '',
    userAgent: String(req.get('user-agent') || '').slice(0, 500),
  };

  return session
    ? AdminAuditLog.create([auditEntry], { session }).then(([record]) => record)
    : AdminAuditLog.create(auditEntry);
};
