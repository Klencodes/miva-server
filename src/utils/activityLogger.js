const { ActivityLog, ActivityActions } = require('../models/ActivityLog');

const logActivity = async ({
  user_id,
  user_name,
  user_role,
  action,
  resource,
  resource_id,
  description,
  metadata,
  req,
  status = 'success',
}) => {
  try {
    const ip_address = req
      ? req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress
      : undefined;
    const user_agent = req ? req.headers['user-agent'] : undefined;

    await ActivityLog.create({
      user_id,
      user_name,
      user_role,
      action,
      resource,
      resource_id: resource_id?.toString(),
      description,
      metadata,
      entity_id: (req?.entityId && req.entityId !== 'ALL_ENTITIES')
        || (req?.headers?.['x-entity'] && req.headers['x-entity'] !== 'ALL_ENTITIES')
        || metadata?.entity_id
        || undefined,
      ip_address,
      user_agent,
      status,
    });
  } catch (err) {
    // Never let logging crash the app
    console.error('⚠️  Activity log write failed:', err.message);
  }
};

/**
 * Express middleware to auto-log a request after it completes.
 * Usage: router.post('/invoices', authMiddleware, autoLog('INVOICE_CREATED', 'Invoice'), handler)
 */
const autoLog = (action, resource) => (req, res, next) => {
  const originalJson = res.json.bind(res);

  res.json = (body) => {
    if (res.statusCode < 400 && req.user) {
      logActivity({
        user_id: req.user.id,
        user_name: req.user.name,
        user_role: req.user.role,
        action,
        resource,
        resource_id: body?.data?._id || body?.id,
        description: `${req.user.name} performed ${action}`,
        req,
      });
    }
    return originalJson(body);
  };

  next();
};

module.exports = { logActivity, autoLog, ActivityActions };