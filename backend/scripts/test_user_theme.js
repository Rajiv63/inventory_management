const { query } = require('../config/db');
const authService = require('../services/auth.service');

async function testTheme() {
  try {
    console.log('--- TESTING PER-USER THEME ISOLATION ---');

    // Set Admin theme to dark
    await authService.updateUserTheme(1, 'dark');
    // Set Store Manager theme to light
    await authService.updateUserTheme(3, 'light');

    const admin = await authService.getUserById(1);
    const manager = await authService.getUserById(3);

    console.log(`Admin (ID 1) Theme: ${admin.theme} (Expected: dark)`);
    console.log(`Store Manager (ID 3) Theme: ${manager.theme} (Expected: light)`);

    if (admin.theme === 'dark' && manager.theme === 'light') {
      console.log('SUCCESS: User theme preference is isolated per user in database!');
    } else {
      console.log('FAILED: Theme not isolated.');
    }
    process.exit(0);
  } catch (err) {
    console.error('Test error:', err);
    process.exit(1);
  }
}

testTheme();
