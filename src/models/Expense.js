// src/models/Expense.js

const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

const expenseSchema = new mongoose.Schema({
  id: {
    type: String,
    unique: true,
    default: () => randomUUID(),
    immutable: true,
  },
  // Entity reference
  entity_id: {
    type: String,
    required: true,
    index: true,
  },
  // Branch reference
  branch_id: {
    type: String,
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  description: {
    type: String,
    trim: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  category: {
    type: String,
    required: true,
    enum: [
      'Office Supplies',
      'Utilities',
      'Rent',
      'Salaries',
      'Marketing',
      'Transport',
      'Equipment',
      'Food & Drinks',
      'Software',
      'Maintenance',
      'Insurance',
      'Travel',
      'Training',
      'Other',
    ],
  },
  sub_category: {
    type: String,
    trim: true,
  },
  payment_method: {
    type: String,
    required: true,
    enum: ['cash', 'bank', 'mobile_money', 'credit_card'],
    default: 'cash',
  },
  status: {
    type: String,
    required: true,
    enum: ['pending', 'paid'],
    default: 'pending',
  },
  vendor: {
    type: String,
    trim: true,
  },
  vendor_contact: {
    type: String,
    trim: true,
  },
  receipt_url: {
    type: String,
    trim: true,
  },
  created_by: {
    type: String,
    required: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});

// Indexes
expenseSchema.index({ branch_id: 1, date: -1 });
expenseSchema.index({ branch_id: 1, category: 1 });
expenseSchema.index({ branch_id: 1, status: 1 });
expenseSchema.index({ entity_id: 1, branch_id: 1 });

// Pre-save hook
expenseSchema.pre('save', function(next) {
  this.updated_at = new Date();
  next();
});

// Virtuals
expenseSchema.virtual('formatted_amount').get(function() {
  return `GHC ${this.amount.toFixed(2)}`;
});

expenseSchema.virtual('status_label').get(function() {
  const labels = {
    pending: 'Pending',
    paid: 'Paid',
  };
  return labels[this.status] || this.status;
});

// Static methods
expenseSchema.statics.getCategories = function() {
  return [
    'Office Supplies',
    'Utilities',
    'Rent',
    'Salaries',
    'Marketing',
    'Transport',
    'Equipment',
    'Food & Drinks',
    'Software',
    'Maintenance',
    'Insurance',
    'Travel',
    'Training',
    'Other',
  ];
};

expenseSchema.statics.getStatusOptions = function() {
  return ['pending', 'paid'];
};

expenseSchema.statics.getPaymentMethods = function() {
  return ['cash', 'bank', 'mobile_money', 'credit_card'];
};

// Check if expense can be edited
expenseSchema.methods.canEdit = function() {
  return this.status === 'pending';
};

// Check if expense can be paid
expenseSchema.methods.canPay = function() {
  return this.status === 'pending';
};

const Expense = mongoose.model('Expense', expenseSchema);

module.exports = Expense;