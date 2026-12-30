const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { authenticateToken } = require('../middleware/auth');
const { validateBody } = require('../middleware/validation');

router.post('/login', validateBody(['email', 'password']), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticateToken, authController.getMe);
router.put('/theme', authenticateToken, authController.updateTheme);

module.exports = router;
