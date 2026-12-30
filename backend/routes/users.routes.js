const express = require('express');
const router = express.Router();
const usersController = require('../controllers/users.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizeRole } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');

// View Users (Admin, Founder)
router.get('/', authenticateToken, authorizeRole('admin', 'founder'), usersController.getUsers);

// Create User (Admin only - Founder strictly 403)
router.post(
  '/',
  authenticateToken,
  authorizeRole('admin'),
  validateBody(['name', 'email', 'password']),
  usersController.createUser
);

module.exports = router;
