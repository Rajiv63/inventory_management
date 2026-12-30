const { query } = require('../config/db');

/**
 * Idempotency Middleware for stock-altering endpoints
 * Supports 'Idempotency-Key' and 'X-Idempotency-Key' HTTP headers.
 * If a repeated request is detected:
 *   - Returns the cached response payload and HTTP status code immediately.
 *   - Prevents duplicate deductions or side effects.
 */
function idempotency() {
  return async (req, res, next) => {
    const rawKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
    if (!rawKey) {
      return next();
    }

    const idempotencyKey = String(rawKey).trim();
    if (!idempotencyKey) {
      return next();
    }

    try {
      // 1. Check if this key was already processed
      const existing = await query(
        'SELECT response_status, response_body FROM idempotency_keys WHERE idempotency_key = ? LIMIT 1',
        [idempotencyKey]
      );

      if (existing && existing.length > 0) {
        const saved = existing[0];
        const body = typeof saved.response_body === 'string'
          ? JSON.parse(saved.response_body)
          : saved.response_body;
        res.setHeader('X-Cache-Lookup', 'IDEMPOTENT_HIT');
        res.setHeader('X-Idempotent-Replay', 'true');
        return res.status(saved.response_status).json(body);
      }

      // 2. Intercept response to record upon completion
      const originalJson = res.json.bind(res);
      const originalSend = res.send.bind(res);

      let savedPayload = null;

      res.json = (body) => {
        savedPayload = body;
        return originalJson(body);
      };

      res.send = (body) => {
        if (!savedPayload) {
          try {
            savedPayload = typeof body === 'string' ? JSON.parse(body) : body;
          } catch (_) {
            savedPayload = { message: String(body) };
          }
        }
        return originalSend(body);
      };

      res.on('finish', async () => {
        // Record all non-5xx responses (2xx success and 4xx client errors)
        if (res.statusCode < 500 && savedPayload !== null) {
          try {
            const userId = req.user ? req.user.id : null;
            const routePath = req.originalUrl || req.path;
            const payloadJson = typeof savedPayload === 'string' ? savedPayload : JSON.stringify(savedPayload);

            await query(
              `INSERT INTO idempotency_keys (idempotency_key, route_path, user_id, response_status, response_body)
               VALUES (?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE response_status = VALUES(response_status), response_body = VALUES(response_body)`,
              [idempotencyKey, routePath, userId, res.statusCode, payloadJson]
            );
          } catch (err) {
            console.error('[Idempotency Store Error]', err.message);
          }
        }
      });

      next();
    } catch (err) {
      console.error('[Idempotency Check Error]', err.message);
      next(err);
    }
  };
}

module.exports = { idempotency };
