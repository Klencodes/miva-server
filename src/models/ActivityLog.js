const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

const ActivityActions = {
  // Auth
  LOGIN: 'LOGIN',
  LOGOUT: 'LOGOUT',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  PASSWORD_CHANGED: 'PASSWORD_CHANGED',
  EMAIL_VERIFIED: 'EMAIL_VERIFIED',
  EMAIL_SENT: 'EMAIL_SENT',
  PASSWORD_RESET: 'PASSWORD_RESET',
  NOTIFICATION_SENT: 'NOTIFICATION_SENT',
  // User management
  USER_CREATED: 'USER_CREATED',
  USER_UPDATED: 'USER_UPDATED',
  USER_DEACTIVATED: 'USER_DEACTIVATED',
  USER_DELETED: 'USER_DELETED',
  USER_ROLE_CHANGED: 'USER_ROLE_CHANGED',

  // Suppliers
  SUPPLIER_CREATED: 'SUPPLIER_CREATED',
  SUPPLIER_UPDATED: 'SUPPLIER_UPDATED',
  SUPPLIER_DELETED: 'SUPPLIER_DELETED',
  
  //Expenses
  EXPENSE_CREATED: 'EXPENSE_CREATED',
  EXPENSE_UPDATED: 'EXPENSE_UPDATED',
  EXPENSE_DELETED: 'EXPENSE_DELETED',
  EXPENSE_PAID: 'EXPENSE_PAID',

  // Inventory
  INVENTORY_CREATED: 'INVENTORY_CREATED',
  INVENTORY_UPDATED: 'INVENTORY_UPDATED',
  INVENTORY_DELETED: 'INVENTORY_DELETED',

  // Invoice
  INVOICE_CREATED: 'INVOICE_CREATED',
  INVOICE_UPDATED: 'INVOICE_UPDATED',
  INVOICE_DELETED: 'INVOICE_DELETED',
  INVOICE_SENT: 'INVOICE_SENT',
  INVOICE_PAYMENT_ADDED: 'INVOICE_PAYMENT_ADDED',
  INVOICE_MARKED_PAID: 'INVOICE_MARKED_PAID',

  // Customer
  CUSTOMER_CREATED: 'CUSTOMER_CREATED',
  CUSTOMER_UPDATED: 'CUSTOMER_UPDATED',
  CUSTOMER_DELETED: 'CUSTOMER_DELETED',

  // Assembly
  ASSEMBLY_BUILT: 'ASSEMBLY_BUILT',

  // Settings
  SETTINGS_UPDATED: 'SETTINGS_UPDATED',

  DASHBOARD_VIEW: 'DASHBOARD_VIEW',
  
  ENTITY_CREATED: 'ENTITY_CREATED',
  ENTITY_ASSIGNED: 'ENTITY_ASSIGNED',
  ENTITY_UPDATED: 'ENTITY_UPDATED',
  ENTITY_DELETED: 'ENTITY_DELETED',
  BRANCH_CREATED: 'BRANCH_CREATED',
  BRANCH_UPDATED: 'BRANCH_UPDATED',
  BRANCH_DELETED: 'BRANCH_DELETED',
};

const ActivityLogSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    user_name: { type: String }, // denormalized for fast reads
    user_role: { type: String },
    id: { type: String, unique: true, default: () => randomUUID() },
    action: {
      type: String,
      enum: Object.values(ActivityActions),
      required: true,
      index: true,
    },
    resource: { type: String }, // e.g. 'Invoice', 'User', 'InventoryItem'
    resource_id: { type: String }, // the affected document's id
    description: { type: String }, // human-readable summary
    metadata: { type: mongoose.Schema.Types.Mixed }, // any extra structured data
    recipient_ids: { type: [String], default: undefined, index: true },
    ip_address: { type: String },
    user_agent: { type: String },
    status: { type: String, enum: ['success', 'failure'], default: 'success' },
    entity_id: { type: String, index: true },
    read_by: { type: [String], default: [] },
    archived_by: { type: [String], default: [] },
    deleted_by: { type: [String], default: [] },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    // TTL: auto-delete logs older than 1 year
    expireAfterSeconds: 365 * 24 * 60 * 60,
  }
);

// Compound index for dashboard queries: "all actions by user in date range"
ActivityLogSchema.index({ user_id: 1, created_at: -1 });
ActivityLogSchema.index({ action: 1, created_at: -1 });

const ActivityLog = mongoose.model('ActivityLog', ActivityLogSchema);

module.exports = { ActivityLog, ActivityActions };