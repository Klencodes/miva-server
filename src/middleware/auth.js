// middleware/auth.js
const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { logActivity, ActivityActions } = require('../utils/activityLogger');

const AUTO_LOGOUT_ROLES = ['sales', 'viewer', 'technician'];
const AUTO_LOGOUT_TTL_SECONDS = 60 * 60;

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required', code: 'NO_TOKEN' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });

    if (AUTO_LOGOUT_ROLES.includes(decoded.role)) {
      const tokenAge = Math.floor(Date.now() / 1000) - decoded.iat;
      if (tokenAge > AUTO_LOGOUT_TTL_SECONDS) {
        await logActivity({
          user_id: decoded.id,
          user_name: decoded.name,
          user_role: decoded.role,
          action: ActivityActions.SESSION_EXPIRED,
          description: `Session expired for user: ${decoded.email}`,
          metadata: { email: decoded.email, tokenAge },
          req,
          status: 'failure',
        });
        return res.status(401).json({
          message: 'Session expired. Please log in again.',
          code: 'SESSION_EXPIRED',
          success: false
        });
      }
    }

    // Load current authorization state instead of trusting long-lived JWT claims.
    const user = await User.findOne({ id: decoded.id });
    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'Account is unavailable. Please sign in again.',
        code: 'ACCOUNT_UNAVAILABLE',
      });
    }

    const activeEntities = (user.entities || []).filter((entity) => entity.is_active !== false);

    req.user = {
      _id: user._id,
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      permissions: user.getEffectivePermissions(),
      entities: activeEntities.map((entity) => entity.entity_id),
      primary_entity_id: user.primary_entity_id || null,
    };
    
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token has expired', code: 'TOKEN_EXPIRED' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Invalid token', code: 'INVALID_TOKEN' });
    }
    console.error('Auth middleware error:', error);
    return res.status(500).json({ message: 'Internal server error', code: 'SERVER_ERROR' });
  }
};

const getCurrentEntity = (req) => {
  if (req.entityId) {
    return req.entityId;
  }
  const entityId = req.headers['x-entity'];
  return entityId || null;
};

const requireEntity = (req, res, next) => {
  const entityId = req.headers['x-entity'];

  if (!entityId) {
    return res.status(400).json({
      message: 'x-entity header is required.',
      code: 'MISSING_ENTITY',
    });
  }

  // super_admin and admin can access any entity including ALL_ENTITIES
  if (req.user.role === 'super_admin' || req.user.role === 'admin') {
    req.entityId = entityId;
    return next();
  }

  // ALL_ENTITIES is restricted to super_admin/admin only
  if (entityId === 'ALL_ENTITIES') {
    return res.status(403).json({
      success: false,
      message: 'Access to all entities is not permitted.',
      code: 'ENTITY_ACCESS_DENIED',
    });
  }

  // All other roles must belong to the requested entity
  const userEntities = req.user.entities || [];
  
  // Check if the entityId is in the user's entities array
  if (!userEntities.includes(entityId)) {
    return res.status(403).json({
      success: false,
      message: 'Access to this entity is not permitted.',
      code: 'ENTITY_ACCESS_DENIED',
    });
  }

  req.entityId = entityId;
  next();
};

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated', code: 'NOT_AUTHENTICATED' });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({success: false, message: 'Insufficient permissions', code: 'FORBIDDEN' });
  }
  next();
};

const requirePermission = (permission) => (req, res, next) => {
  const permissions = req.user?.permissions;
  const legacyPermission = {
    can_create_inventory: 'can_edit_inventory',
    can_create_suppliers: 'can_manage_suppliers',
    can_edit_suppliers: 'can_manage_suppliers',
    can_delete_suppliers: 'can_manage_suppliers',
    can_create_users: 'can_manage_users',
    can_edit_users: 'can_manage_users',
    can_delete_users: 'can_manage_users',
  }[permission];
  const explicitGrant = Array.isArray(permissions)
    ? permissions.includes(permission)
    : permissions?.[permission];
  const granted = explicitGrant === undefined && legacyPermission
    ? permissions?.[legacyPermission] === true
    : explicitGrant === true;

  if (!granted) {
    return res.status(403).json({
      success: false,
      message: `Permission denied: ${permission}`,
      code: 'PERMISSION_DENIED',
    });
  }
  next();
};

const requireAnyPermission = (...permissions) => (req, res, next) => {
  const grants = req.user?.permissions;
  const allowed = permissions.some((permission) => (
    Array.isArray(grants)
      ? grants.includes(permission)
      : grants?.[permission] === true
  ));

  if (!allowed) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      code: 'PERMISSION_DENIED',
    });
  }
  next();
};

module.exports = {
  authenticate,
  authorize,
  requirePermission,
  requireAnyPermission,
  requireEntity,
  getCurrentEntity,
};