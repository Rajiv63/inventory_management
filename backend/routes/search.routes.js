const express = require('express');
const router = express.Router();
const searchController = require('../controllers/search.controller');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, searchController.search);

module.exports = router;
