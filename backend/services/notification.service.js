const { query } = require('../config/db');

/**
 * Create a new notification targeted to specific role or ALL
 */
async function createNotification(connOrPool, { type = 'SYSTEM', target_role = 'ALL', title, message, link = null }) {
  const sql = `
    INSERT INTO notifications (type, target_role, title, message, link, is_read)
    VALUES (?, ?, ?, ?, ?, FALSE);
  `;
  const executor = connOrPool || { query };
  await executor.query(sql, [type, target_role || 'ALL', title, message, link]);
}

/**
 * Get notifications tailored to user role with user-specific read/unread tracking
 */
async function getNotifications({ userId, role, limit = 20, unreadOnly = false }) {
  let roleCondition = '';
  const params = [];

  // Admins see all notifications. Other roles see their targeted domain or 'ALL'.
  if (role && role !== 'admin') {
    if (role === 'chemist') {
      roleCondition = `AND (n.target_role IN ('chemist', 'ALL') OR n.type IN ('PRODUCTION', 'FORMULATION', 'SYSTEM'))`;
    } else if (role === 'store_manager') {
      roleCondition = `AND (n.target_role IN ('store_manager', 'ALL') OR n.type IN ('STOCK', 'STOCK_ALERT', 'MATERIAL_EXPIRY', 'PROCUREMENT', 'SYSTEM'))`;
    } else if (role === 'founder') {
      roleCondition = `AND (n.target_role IN ('founder', 'ALL') OR n.type IN ('APPROVAL', 'FINANCE', 'DISPATCH', 'SYSTEM'))`;
    } else {
      roleCondition = `AND (n.target_role IN (?, 'ALL') OR n.type = 'SYSTEM')`;
      params.push(role);
    }
  }

  const userParam = userId || 0;
  const readJoin = `LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = ?`;
  const whereClause = unreadOnly ? `WHERE nr.id IS NULL ${roleCondition}` : `WHERE 1=1 ${roleCondition}`;

  const sql = `
    SELECT 
      n.id, 
      n.type, 
      n.target_role, 
      n.title, 
      n.message, 
      n.link, 
      n.created_at,
      CASE WHEN nr.id IS NOT NULL THEN 1 ELSE 0 END AS is_read
    FROM notifications n
    ${readJoin}
    ${whereClause}
    ORDER BY n.created_at DESC
    LIMIT ?
  `;

  const queryParams = [userParam, ...params, parseInt(limit, 10) || 20];
  const items = await query(sql, queryParams);

  // Unread count specifically for this user
  const countSql = `
    SELECT COUNT(*) as unreadCount 
    FROM notifications n
    ${readJoin}
    WHERE nr.id IS NULL ${roleCondition}
  `;
  const countParams = [userParam, ...params];
  const [countRes] = await query(countSql, countParams);
  const unreadCount = countRes ? countRes.unreadCount : 0;

  return {
    items,
    unreadCount
  };
}

/**
 * Mark a single notification as read for a specific user
 */
async function markAsRead(id, userId) {
  if (userId) {
    await query(
      `INSERT INTO notification_reads (user_id, notification_id, read_at) 
       VALUES (?, ?, NOW()) 
       ON DUPLICATE KEY UPDATE read_at = NOW()`,
      [userId, id]
    );
  } else {
    await query('UPDATE notifications SET is_read = TRUE WHERE id = ?', [id]);
  }
  return { id, is_read: true };
}

/**
 * Mark all notifications as read for a specific user
 */
async function markAllAsRead(userId, role) {
  if (userId) {
    let roleCondition = '';
    const params = [];
    if (role && role !== 'admin') {
      if (role === 'chemist') {
        roleCondition = `AND (n.target_role IN ('chemist', 'ALL') OR n.type IN ('PRODUCTION', 'FORMULATION', 'SYSTEM'))`;
      } else if (role === 'store_manager') {
        roleCondition = `AND (n.target_role IN ('store_manager', 'ALL') OR n.type IN ('STOCK', 'STOCK_ALERT', 'MATERIAL_EXPIRY', 'PROCUREMENT', 'SYSTEM'))`;
      } else if (role === 'founder') {
        roleCondition = `AND (n.target_role IN ('founder', 'ALL') OR n.type IN ('APPROVAL', 'FINANCE', 'DISPATCH', 'SYSTEM'))`;
      } else {
        roleCondition = `AND (n.target_role IN (?, 'ALL') OR n.type = 'SYSTEM')`;
        params.push(role);
      }
    }

    const insertSql = `
      INSERT IGNORE INTO notification_reads (user_id, notification_id, read_at)
      SELECT ?, n.id, NOW()
      FROM notifications n
      LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = ?
      WHERE nr.id IS NULL ${roleCondition}
    `;
    await query(insertSql, [userId, userId, ...params]);
  } else {
    await query('UPDATE notifications SET is_read = TRUE WHERE is_read = FALSE');
  }
  return { success: true };
}

module.exports = {
  createNotification,
  getNotifications,
  markAsRead,
  markAllAsRead
};
