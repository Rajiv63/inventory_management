const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'admin',
  database: process.env.DB_NAME || 'araiya_inventory',
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: '+00:00',
  multipleStatements: true,
  dateStrings: true
};

const pool = mysql.createPool(dbConfig);

// Helper query function
async function query(sql, params = []) {
  const [results] = await pool.query(sql, params);
  return results;
}

// Transaction execution helper with automatic deadlock retry (MySQL 1213 ER_LOCK_DEADLOCK)
async function executeTransaction(callback, maxRetries = 2) {
  let attempt = 0;
  while (true) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (error) {
      try {
        await connection.rollback();
      } catch (rbError) {
        // Rollback error if connection died
      }
      
      const isDeadlock = error && (error.errno === 1213 || error.code === 'ER_LOCK_DEADLOCK');
      if (isDeadlock && attempt < maxRetries) {
        attempt++;
        const backoffMs = Math.floor(25 + Math.random() * 50); // 25ms - 75ms random jitter
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }
      throw error;
    } finally {
      connection.release();
    }
  }
}

// Quick health check helper
async function testConnection() {
  try {
    const [rows] = await pool.query('SELECT 1 as ok');
    return rows && rows[0] && rows[0].ok === 1;
  } catch (err) {
    console.error('Database connection failed:', err.message);
    return false;
  }
}

module.exports = {
  pool,
  query,
  executeTransaction,
  testConnection,
  dbConfig
};
