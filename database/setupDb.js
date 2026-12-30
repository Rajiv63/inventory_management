const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../backend/.env') });

async function setupDatabase() {
  console.log('====================================================');
  console.log('  ARAIYA WELLNESS DATABASE INITIALIZATION           ');
  console.log('====================================================');

  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || 'admin';
  const dbName = process.env.DB_NAME || 'araiya_inventory';

  console.log(`Connecting to MySQL Server at ${host}:${port} as user '${user}'...`);

  let connection;
  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      multipleStatements: true
    });
    console.log('Connected to MySQL server successfully.');

    // Read schema.sql
    const schemaPath = path.join(__dirname, 'schema.sql');
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`schema.sql not found at ${schemaPath}`);
    }

    const sql = fs.readFileSync(schemaPath, 'utf8');
    console.log(`Executing schema.sql (${sql.length} bytes)...`);

    await connection.query(sql);
    console.log('Schema executed successfully. Database & tables created.');

    await connection.end();

    // Optional product import from CSV (only if SEED_PRODUCTS=true)
    if (process.env.SEED_PRODUCTS === 'true') {
      console.log('\nStarting Product CSV Master Import...');
      const { importProductsFromCsv } = require('../backend/scripts/importProducts');
      const importStats = await importProductsFromCsv();
      console.log(`Product import finished:`, importStats);
    } else {
      console.log('\nProducts table initialized clean and empty (Production Ready).');
    }

    // Verify setup
    const verifyConn = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database: dbName
    });

    const [tables] = await verifyConn.query('SHOW TABLES;');
    console.log(`\nVerified database '${dbName}': ${tables.length} tables present.`);

    const [productCount] = await verifyConn.query('SELECT COUNT(*) as count FROM products;');
    console.log(`Products table record count: ${productCount[0].count}`);

    const [userCount] = await verifyConn.query('SELECT COUNT(*) as count FROM users;');
    console.log(`Users table record count: ${userCount[0].count}`);

    await verifyConn.end();
    console.log('\nDatabase setup complete!');
    process.exit(0);
  } catch (err) {
    console.error('Database setup failed:', err);
    if (connection) await connection.end().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  setupDatabase();
}

module.exports = { setupDatabase };
