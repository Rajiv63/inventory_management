const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

// 1. Force load .env.test
const testEnvPath = path.join(__dirname, '../.env.test');
if (!fs.existsSync(testEnvPath)) {
  console.error(`[ERROR] .env.test not found at ${testEnvPath}`);
  process.exit(1);
}
require('dotenv').config({ path: testEnvPath, override: true });

// 2. Invariant Check: DB_NAME must end with _test
const dbName = process.env.DB_NAME;
if (!dbName || !dbName.endsWith('_test')) {
  console.error(`[FATAL] Safety Invariant Violation: DB_NAME must end with '_test' (got '${dbName}'). Aborting.`);
  process.exit(1);
}

async function setupTestDatabase() {
  console.log('====================================================');
  console.log(`  INITIALIZING DEDICATED TEST DATABASE: ${dbName}   `);
  console.log('====================================================');

  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || 'admin';

  let connection;
  try {
    // Connect to server without selecting database
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      multipleStatements: true
    });

    console.log(`Connected to MySQL server at ${host}:${port}.`);
    console.log(`Dropping & recreating test database '${dbName}'...`);
    await connection.query(`DROP DATABASE IF EXISTS \`${dbName}\`;`);
    await connection.query(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);

    // Read schema.sql and adapt database name
    const schemaPath = path.join(__dirname, '../../database/schema.sql');
    let sql = fs.readFileSync(schemaPath, 'utf8');
    sql = sql.replace(/araiya_inventory/g, dbName);

    console.log(`Applying schema (${sql.length} bytes) to '${dbName}'...`);
    await connection.query(sql);

    // Apply all migrations (001, 002, 003, etc.) to the test database
    const migrationsDir = path.join(__dirname, '../../database/migrations');
    if (fs.existsSync(migrationsDir)) {
      const migrationFiles = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql'))
        .sort();

      for (const file of migrationFiles) {
        let migSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        migSql = migSql.replace(/araiya_inventory/g, dbName);
        try {
          await connection.query(`USE \`${dbName}\`;`);
          await connection.query(migSql);
          console.log(`Applied migration ${file} successfully.`);
        } catch (migErr) {
          console.log(`Migration ${file} skipped or already represented: ${migErr.message}`);
        }
      }
    }

    await connection.end();

    // Run product CSV import into test DB
    console.log(`Importing products CSV into '${dbName}'...`);
    const { importProductsFromCsv } = require('./importProducts');
    const stats = await importProductsFromCsv();
    console.log('Test DB Product Import Stats:', stats);

    // Verify test database
    const verifyConn = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database: dbName
    });

    const [tables] = await verifyConn.query('SHOW TABLES;');
    const [products] = await verifyConn.query('SELECT COUNT(*) as c FROM products;');
    const [users] = await verifyConn.query('SELECT COUNT(*) as c FROM users;');
    const [idemp] = await verifyConn.query("SHOW TABLES LIKE 'idempotency_keys';");

    console.log(`\nVerification of '${dbName}':`);
    console.log(`- Tables: ${tables.length}`);
    console.log(`- Products: ${products[0].c}`);
    console.log(`- Users: ${users[0].c}`);
    console.log(`- Idempotency table present: ${idemp.length > 0 ? 'YES' : 'NO'}`);

    await verifyConn.end();
    console.log(`\nDedicated test database '${dbName}' is ready!\n`);
    return true;
  } catch (err) {
    console.error('Failed to setup test database:', err);
    if (connection) await connection.end().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  setupTestDatabase().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = { setupTestDatabase };
