const { query } = require('../config/db');

async function migrate() {
  try {
    // 1. Add target_role column to notifications if not present
    const cols = await query("SHOW COLUMNS FROM notifications LIKE 'target_role'");
    if (cols.length === 0) {
      await query("ALTER TABLE notifications ADD COLUMN target_role VARCHAR(50) DEFAULT 'ALL' AFTER type");
      console.log('Added target_role column to notifications table.');
    } else {
      console.log('target_role column already exists.');
    }

    // 2. Create notification_reads table
    await query(`
      CREATE TABLE IF NOT EXISTS notification_reads (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        notification_id INT NOT NULL,
        read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_user_notif (user_id, notification_id),
        CONSTRAINT fk_notif_reads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_notif_reads_notif FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('Created or verified notification_reads table.');

    // 3. Populate target_role for existing data based on type
    await query("UPDATE notifications SET target_role = 'chemist' WHERE type = 'PRODUCTION'");
    await query("UPDATE notifications SET target_role = 'store_manager' WHERE type IN ('STOCK', 'STOCK_ALERT', 'MATERIAL_EXPIRY')");
    console.log('Updated legacy notification target roles.');

    console.log('MIGRATION_SUCCESS');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
}

migrate();
