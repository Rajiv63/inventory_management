const searchService = require('../services/search.service');
const { success } = require('../utils/response');

async function search(req, res, next) {
  try {
    const q = req.query.q || '';
    const results = await searchService.globalSearch(q);
    return success(res, results);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  search
};
