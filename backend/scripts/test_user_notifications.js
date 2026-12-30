const { query } = require('../config/db');
const notificationService = require('../services/notification.service');

async function testUserNotifications() {
  try {
    console.log('--- TESTING ROLE-BASED & USER-ISOLATED NOTIFICATIONS ---');

    // Fetch users
    const [admin] = await query("SELECT * FROM users WHERE role = 'admin' LIMIT 1");
    const [chemist] = await query("SELECT * FROM users WHERE role = 'chemist' LIMIT 1");
    const [storeManager] = await query("SELECT * FROM users WHERE role = 'store_manager' LIMIT 1");
    const [founder] = await query("SELECT * FROM users WHERE role = 'founder' LIMIT 1");

    console.log(`Testing with:
  Admin: ${admin.email} (ID: ${admin.id})
  Chemist: ${chemist.email} (ID: ${chemist.id})
  Store Manager: ${storeManager.email} (ID: ${storeManager.id})
  Founder: ${founder.email} (ID: ${founder.id})`);

    // 1. Check Chemist notifications (should see PRODUCTION notifications)
    const chemistNotifs = await notificationService.getNotifications({
      userId: chemist.id,
      role: chemist.role
    });
    console.log(`Chemist Notifications count: ${chemistNotifs.items.length}, unread: ${chemistNotifs.unreadCount}`);

    // 2. Check Store Manager notifications (PRODUCTION batch notifications should NOT appear here)
    const storeNotifs = await notificationService.getNotifications({
      userId: storeManager.id,
      role: storeManager.role
    });
    console.log(`Store Manager Notifications count: ${storeNotifs.items.length}, unread: ${storeNotifs.unreadCount}`);
    const storeHasProduction = storeNotifs.items.some(n => n.type === 'PRODUCTION');
    console.log(`Store Manager sees PRODUCTION notifications? ${storeHasProduction ? 'YES (UNEXPECTED)' : 'NO (CORRECT! Filtered out)'}`);

    // 3. Check Admin notifications (sees everything)
    const adminNotifs = await notificationService.getNotifications({
      userId: admin.id,
      role: admin.role
    });
    console.log(`Admin Notifications count: ${adminNotifs.items.length}, unread: ${adminNotifs.unreadCount}`);

    // 4. Test User Isolation: Mark all as read for Chemist
    console.log('\nTesting User Isolation: Calling markAllAsRead for Chemist...');
    await notificationService.markAllAsRead(chemist.id, chemist.role);

    const chemistAfterRead = await notificationService.getNotifications({
      userId: chemist.id,
      role: chemist.role
    });
    console.log(`Chemist unreadCount after markAllAsRead: ${chemistAfterRead.unreadCount} (Expected: 0)`);

    const adminAfterChemistRead = await notificationService.getNotifications({
      userId: admin.id,
      role: admin.role
    });
    console.log(`Admin unreadCount after Chemist markAllAsRead: ${adminAfterChemistRead.unreadCount} (Expected: still unread for Admin)`);

    if (chemistAfterRead.unreadCount === 0 && adminAfterChemistRead.unreadCount > 0) {
      console.log('\nSUCCESS! User-Isolated Read Status verified perfectly!');
    } else {
      console.log('\nFAILED to verify isolation.');
    }

    process.exit(0);
  } catch (err) {
    console.error('Test error:', err);
    process.exit(1);
  }
}

testUserNotifications();
