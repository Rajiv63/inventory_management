const { error } = require('../utils/response');
const { hasPermission } = require('../config/permissions');

/**
 * Authorize by specific permission from centralized matrix.
 * Example: authorizePermission('formulations.edit')
 */
function authorizePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return error(res, 'Unauthorized. Authentication required.', 401);
    }

    // Admin has superuser bypass
    if (req.user.role === 'admin') {
      return next();
    }

    if (!hasPermission(req.user.role, permission)) {
      return error(
        res,
        `Access denied. Role '${req.user.role}' lacks permission '${permission}'.`,
        403,
        { required_permission: permission, current_role: req.user.role }
      );
    }

    next();
  };
}

/**
 * Authorize by role list.
 * Admin always has superuser bypass.
 */
function authorizeRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return error(res, 'Unauthorized. Authentication required.', 401);
    }

    if (req.user.role === 'admin') {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return error(
        res,
        `Access denied. Role '${req.user.role}' is not authorized for this endpoint.`,
        403,
        { allowed_roles: allowedRoles, current_role: req.user.role }
      );
    }

    next();
  };
}

module.exports = {
  authorizePermission,
  authorizeRole,
  authorize: authorizeRole // Backwards compatibility
};
