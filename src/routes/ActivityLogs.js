const express = require('express');
const { ActivityLog } = require('../models/ActivityLog');
const { User } = require('../models/User');
const { Entity } = require('../models/Entity');
const EmailService = require('../services/Email');
const { authenticate, requirePermission, requireEntity } = require('../middleware/auth');

const router = express.Router();

// All activity log routes require authentication + the can_view_activity_logs permission
router.use(authenticate);
router.use(requirePermission('can_view_activity_logs'));
router.use(requireEntity);

const entityScope = (req) => req.entityId === 'ALL_ENTITIES'
  ? {}
  : { $or: [{ entity_id: req.entityId }, { 'metadata.entity_id': req.entityId }] };

const userLogFilter = (req, id) => {
  const userId = String(req.user.id);
  const scopes = [
    { $or: [{ recipient_ids: { $exists: false } }, { recipient_ids: { $size: 0 } }, { recipient_ids: userId }] },
  ];
  if (req.entityId !== 'ALL_ENTITIES') {
    scopes.push({ $or: [{ entity_id: req.entityId }, { 'metadata.entity_id': req.entityId }] });
  }
  return {
    ...(id ? { _id: id } : {}),
    deleted_by: { $ne: userId },
    $and: scopes,
  };
};

router.post('/notifications', requirePermission('can_manage_users'), async (req, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const message = String(req.body.message || '').trim();
    const channels = [...new Set(Array.isArray(req.body.channels) ? req.body.channels : [])];
    if (!title || title.length > 120 || !message || message.length > 4000) {
      return res.status(400).json({ success: false, message: 'A title (1–120 chars) and message (1–4000 chars) are required.' });
    }
    if (!channels.length || channels.some((channel) => !['in_app', 'email'].includes(channel))) {
      return res.status(400).json({ success: false, message: 'Choose in-app, email, or both delivery channels.' });
    }
    if (req.entityId === 'ALL_ENTITIES') {
      return res.status(400).json({ success: false, message: 'Select one organisation before sending a notification.' });
    }

    const recipients = await User.find({
      is_active: true,
      entities: { $elemMatch: { entity_id: req.entityId } },
    }).select('id name email').lean();
    if (!recipients.length) {
      return res.status(400).json({ success: false, message: 'There are no active users in this organisation to notify.' });
    }

    const results = { in_app: null, email: null };
    if (channels.includes('in_app')) {
      const log = await ActivityLog.create({
        user_id: req.user._id,
        user_name: req.user.name,
        user_role: req.user.role,
        action: 'NOTIFICATION_SENT',
        resource: 'Notification',
        description: message,
        metadata: { notification_title: title, recipients_count: recipients.length },
        recipient_ids: recipients.map((recipient) => String(recipient.id)),
        entity_id: req.entityId,
        status: 'success',
      });
      results.in_app = { success: true, id: log.id, recipient_count: recipients.length };
    }

    if (channels.includes('email')) {
      const entity = await Entity.findOne({ id: req.entityId }).select('name').lean();
      results.email = await EmailService.sendNotificationEmail(
        recipients.map((recipient) => recipient.email),
        title,
        message,
        entity?.name || 'MIVA',
      );
    }

    const succeeded = Boolean(results.in_app?.success || results.email?.success);
    return res.status(succeeded ? 201 : 502).json({
      success: succeeded,
      message: succeeded ? 'Notification delivery completed.' : 'Notification could not be delivered.',
      results,
    });
  } catch (error) {
    console.error('Notification creation error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create notification.' });
  }
});

router.get('/unread-count', async (req, res) => {
  try {
    const userId = String(req.user.id);
    const count = await ActivityLog.countDocuments({
      ...userLogFilter(req),
      read_by: { $ne: userId },
      archived_by: { $ne: userId },
    });
    return res.json({ success: true, results: { count } });
  } catch (error) {
    console.error('Unread notification count error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch unread notifications.' });
  }
});

/**
 * GET /api/activity-logs
 * Query params:
 *   - page         (default: 1)
 *   - limit        (default: 20, max: 100)
 *   - user_id      filter by specific user
 *   - action       filter by action type
 *   - resource     filter by resource (e.g. 'Invoice')
 *   - status       'success' | 'failure'
 *   - from         ISO date string (start of range)
 *   - to           ISO date string (end of range)
 */
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = userLogFilter(req);

    if (req.query.user_id) filter.user_id = req.query.user_id;
    if (req.query.resource) filter.resource = req.query.resource;
    if (req.query.status) filter.status = req.query.status;

    const actionCategory = req.query.category || req.query.type;
    const categoryPatterns = {
      login: ['^LOGIN', '^LOGOUT', '^SESSION_EXPIRED'],
      user: ['^USER_', '^PASSWORD_CHANGED'],
      supplier: ['^SUPPLIER_'],
      email: ['^EMAIL_', '^PASSWORD_RESET'],
      invoice: ['^INVOICE_'],
      payment: ['^INVOICE_PAYMENT_', '^INVOICE_MARKED_PAID'],
      entity: ['^ENTITY_', '^BRANCH_'],
      alert: ['^ALERT'],
      system: ['^SYSTEM_', '^SETTINGS_', '^DASHBOARD_', '^NOTIFICATION_'],
    };
    if (actionCategory && actionCategory !== 'all' && categoryPatterns[actionCategory]) {
      filter.action = { $regex: `(${categoryPatterns[actionCategory].join('|')})`, $options: 'i' };
    } else if (req.query.action) {
      filter.action = req.query.action;
    }

    const dateFrom = req.query.date_from || req.query.from;
    const dateTo = req.query.date_to || req.query.to;
    if (dateFrom || dateTo) {
      filter.created_at = {};
      if (dateFrom) filter.created_at.$gte = new Date(dateFrom);
      if (dateTo) filter.created_at.$lte = new Date(dateTo);
    }

    if (req.query.search) {
      const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escaped, 'i');
      filter.$and.push({ $or: [{ description: searchRegex }, { user_name: searchRegex }, { action: searchRegex }] });
    }

    if (req.query.read === 'true') filter.read_by = String(req.user.id);
    if (req.query.read === 'false') filter.read_by = { $ne: String(req.user.id) };
    if (req.query.archived === 'true') filter.archived_by = String(req.user.id);
    if (req.query.archived === 'false') filter.archived_by = { $ne: String(req.user.id) };

    const [rawLogs, total] = await Promise.all([
      ActivityLog.find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);

    const userId = String(req.user.id);
    const logs = rawLogs.map((log) => ({
      ...log,
      read: (log.read_by || []).includes(userId),
      archived: (log.archived_by || []).includes(userId),
    }));

    res.json({
      success: true,
      results: logs,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Activity log fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch activity logs' });
  }
});

/**
 * GET /api/activity-logs/summary
 * Returns action counts grouped by type for a dashboard widget.
 */
router.get('/summary', async (req, res) => {
  try {
    const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const to = req.query.to ? new Date(req.query.to) : new Date();

    const summary = await ActivityLog.aggregate([
      { $match: { ...entityScope(req), created_at: { $gte: from, $lte: to } } },
      { $group: { _id: '$action', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    res.json({ data: summary, period: { from, to } });
  } catch (error) {
    console.error('Activity summary error:', error);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

/**
 * PATCH /api/activity-logs/:id/read
 * Marks a specific activity log as read.
 */
router.patch('/:id/read', async (req, res) => {
  await ActivityLog.updateOne(userLogFilter(req, req.params.id), { $addToSet: { read_by: String(req.user.id) } });
  res.json({ success: true, results: { id: req.params.id, read: true } });
});

/**
 * PATCH /api/activity-logs/:id/unread
 * Marks a specific activity log as unread.
 */
router.patch('/:id/unread', async (req, res) => {
  await ActivityLog.updateOne(userLogFilter(req, req.params.id), { $pull: { read_by: String(req.user.id) } });
  res.json({ success: true, results: { id: req.params.id, read: false } });
});

/**
 * PATCH /api/activity-logs/:id/archive
 * Archives a specific activity log.
 */
router.patch('/:id/archive', async (req, res) => {
  await ActivityLog.updateOne(userLogFilter(req, req.params.id), { $addToSet: { archived_by: String(req.user.id) } });
  res.json({ success: true, results: { id: req.params.id, archived: true } });
});

/**
 * PATCH /api/activity-logs/:id/unarchive
 * Unarchives a specific activity log.
 */
router.patch('/:id/unarchive', async (req, res) => {
  await ActivityLog.updateOne(userLogFilter(req, req.params.id), { $pull: { archived_by: String(req.user.id) } });
  res.json({ success: true, results: { id: req.params.id, archived: false } });
});

/**
 * DELETE /api/activity-logs/:id
 * Soft deletes a specific activity log.
 */
router.delete('/:id', async (req, res) => {
  await ActivityLog.updateOne(userLogFilter(req, req.params.id), { $addToSet: { deleted_by: String(req.user.id) } });
  res.json({ success: true, results: { id: req.params.id, deleted: true } });
});

/**
 * POST /api/activity-logs/mark-all-read
 * Marks all activity logs as read for the user.
 */
router.post('/mark-all-read', async (req, res) => {
  await ActivityLog.updateMany(userLogFilter(req), { $addToSet: { read_by: String(req.user.id) } });
  res.json({ success: true, results: { read: true } });
});

module.exports = router;