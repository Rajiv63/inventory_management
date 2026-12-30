const { query } = require('../config/db');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');

async function logAudit(connOrPool, { userId, action, entityType, entityId, oldValue = null, newValue = null, ipAddress = '127.0.0.1' }) {
  const sql = `
    INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_value, new_value, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?);
  `;
  const executor = connOrPool || { query };
  await executor.query(sql, [
    userId || null,
    action,
    entityType,
    entityId ? String(entityId) : null,
    oldValue ? JSON.stringify(oldValue) : null,
    newValue ? JSON.stringify(newValue) : null,
    ipAddress
  ]);
}

async function getAuditLogs(req) {
  const { page, limit, offset } = getPagination(req, 25);
  const { action, entityType, userId, search } = req.query;

  let whereClauses = [];
  let params = [];

  if (action) {
    whereClauses.push('a.action = ?');
    params.push(action);
  }
  if (entityType) {
    whereClauses.push('a.entity_type = ?');
    params.push(entityType);
  }
  if (userId) {
    whereClauses.push('a.user_id = ?');
    params.push(userId);
  }
  if (search) {
    whereClauses.push('(a.action LIKE ? OR a.entity_type LIKE ? OR a.entity_id LIKE ?)');
    const term = `%${search}%`;
    params.push(term, term, term);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*) as total FROM audit_logs a ${whereSql}`;
  const [countRes] = await query(countSql, params);
  const total = countRes ? countRes.total : 0;

  const dataSql = `
    SELECT 
      a.id,
      a.action,
      a.entity_type,
      a.entity_id,
      a.old_value,
      a.new_value,
      a.ip_address,
      a.created_at,
      u.name as user_name,
      u.email as user_email,
      u.role as user_role
    FROM audit_logs a
    LEFT JOIN users u ON a.user_id = u.id
    ${whereSql}
    ORDER BY a.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const rows = await query(dataSql, [...params, limit, offset]);

  // Parse JSON values safely
  const formatted = rows.map(r => ({
    ...r,
    old_value: r.old_value ? (typeof r.old_value === 'string' ? JSON.parse(r.old_value) : r.old_value) : null,
    new_value: r.new_value ? (typeof r.new_value === 'string' ? JSON.parse(r.new_value) : r.new_value) : null
  }));

  return formatPaginatedResponse(formatted, total, page, limit);
}

module.exports = {
  logAudit,
  getAuditLogs
};
