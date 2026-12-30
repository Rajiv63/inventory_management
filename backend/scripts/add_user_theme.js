const { query } = require('../config/db');

async function addThemeCol() {
  try {
    const cols = await query("SHOW COLUMNS FROM users LIKE 'theme'");
    if (cols.length === 0) {
      await query("ALTER TABLE users ADD COLUMN theme VARCHAR(20) DEFAULT 'light'");
      console.log('Added theme column to users table.');
    } else {
      console.log('theme column already exists.');
    }
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

addThemeCol();
