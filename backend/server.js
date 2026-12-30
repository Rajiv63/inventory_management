const http = require('http');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = require('./app');
const { testConnection, dbConfig } = require('./config/db');

const PORT = parseInt(process.env.PORT, 10) || 3000;

async function startServer() {
  console.log('====================================================');
  console.log('  ARAIYA WELLNESS INVENTORY & PRODUCTION SYSTEM     ');
  console.log('  Node.js + Express + MySQL 8.0 Full-Stack Engine   ');
  console.log('====================================================');

  console.log(`Connecting to MySQL database '${dbConfig.database}' on ${dbConfig.host}:${dbConfig.port}...`);
  const dbOk = await testConnection();

  if (!dbOk) {
    console.error('CRITICAL: Unable to verify MySQL database connection.');
    console.error('Please verify MySQL service is running and credentials in backend/.env are correct.');
  } else {
    console.log('MySQL Database connection verified and active.');
  }

  const server = http.createServer(app);

  server.listen(PORT, () => {
    console.log(`\nAraiya Server running at: http://localhost:${PORT}`);
    console.log(`REST API base URL:       http://localhost:${PORT}/api`);
    console.log(`Frontend Application:    http://localhost:${PORT}/index.html`);
    console.log('====================================================\n');
  });

  // Graceful shutdown handling
  const shutdown = () => {
    console.log('\nGracefully shutting down server...');
    server.close(() => {
      console.log('Server stopped.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
