const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../backend/.env') });

async function runMigration() {
  console.log('--- Starting Araiya ERP Database Migration ---');
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || 'admin';
  const database = process.env.DB_NAME || 'araiya_inventory';

  let connection;
  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database,
      multipleStatements: true
    });
    console.log(`Connected to MySQL database '${database}'`);

    const migrationsDir = path.join(__dirname, 'migrations');
    const migrationFiles = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of migrationFiles) {
      console.log(`Executing migration ${file}...`);
      const sqlPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(sqlPath, 'utf8');
      await connection.query(sql);
      console.log(`Migration ${file} executed successfully!`);
    }

    // Verify newly added tables
    const [tables] = await connection.query('SHOW TABLES;');
    const tableNames = tables.map(t => Object.values(t)[0]);
    console.log('Total tables present:', tableNames.length);
    console.log('Verified tables:', {
      formulations: tableNames.includes('formulations'),
      formulation_items: tableNames.includes('formulation_items'),
      batch_qa: tableNames.includes('batch_qa'),
      dispatch_orders: tableNames.includes('dispatch_orders'),
      dispatch_order_items: tableNames.includes('dispatch_order_items'),
      idempotency_keys: tableNames.includes('idempotency_keys')
    });

    // Verify check constraints
    const [constraints] = await connection.query(
      `SELECT CONSTRAINT_NAME, TABLE_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = ? AND CONSTRAINT_NAME LIKE 'chk_%'`,
      [database]
    );
    console.log(`Check constraints verified (${constraints.length} constraints):`, constraints.map(c => `${c.TABLE_NAME}.${c.CONSTRAINT_NAME}`));

    const [users] = await connection.query('SELECT email, role FROM users');
    console.log(`Users verified (${users.length} accounts):`, users.map(u => `${u.email} (${u.role})`));

    await connection.end();
    console.log('--- Migration Finished Successfully ---');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    if (connection) await connection.end().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  runMigration();
}

module.exports = { runMigration };
