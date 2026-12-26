const mongoose = require("mongoose");
const { randomUUID } = require('crypto');

const InvoiceSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      unique: true,
      default: () => randomUUID(),
      immutable: true,
    },
    entity_id: {
      type: String,
      required: true,
      index: true,
    },
    branch_id: {
      type: String,
      required: true,
      index: true,
    },
    number: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    due_date: {
      type: Date,
    },
    customer: {
      name: { type: String, required: true, trim: true },
      email: { type: String, trim: true, lowercase: true },
      phone: { type: String, trim: true },
      address: { type: String, trim: true },
      tax_id: { type: String, trim: true },
    },
    customer_id: { type: String, index: true },
    items: [{
      id: { type: String, required: true },
      name: { type: String, required: true },
      part_number: { type: String, trim: true, default: '' },
      type: { 
        type: String, 
        enum: ['hose', 'fitting', 'ferrule', 'assembly', 'adapter', 'coupling', 'other'],
        default: 'other'
      },
      unit: { 
        type: String, 
        enum: ['meters', 'feet', 'pieces'],
        default: 'pieces'
      },
      quantity: { type: Number, required: true, min: 0 },
      cost: { type: Number, default: 0 },
      price: { type: Number, required: true, min: 0 },
      supplier: String,
      supplier_contact: String,
      image: String,
    }],
    subtotal: {
      type: Number,
      required: true,
      default: 0,
    },
    discount_total: {
      type: Number,
      default: 0,
    },
    discount_type: {
      type: String,
      enum: ['percentage', 'fixed'],
      default: 'percentage',
    },
    discount_rate: {
      type: Number,
      default: 0,
    },
    vat: {
      type: Number,
      default: 0,
    },
    vat_enabled: {
      type: Boolean,
      default: false,
    },
    vat_rate: {
      type: Number,
      default: 0,
    },
    nhil: {
      type: Number,
      default: 0,
    },
    nhil_enabled: {
      type: Boolean,
      default: false,
    },
    nhil_rate: {
      type: Number,
      default: 0,
    },
    getfund: {
      type: Number,
      default: 0,
    },
    getfund_enabled: {
      type: Boolean,
      default: false,
    },
    getfund_rate: {
      type: Number,
      default: 0,
    },
    covid_levy: {
      type: Number,
      default: 0,
    },
    covid_levy_enabled: {
      type: Boolean,
      default: false,
    },
    covid_levy_rate: {
      type: Number,
      default: 0,
    },
    total: {
      type: Number,
      required: true,
      default: 0,
    },
    amount_paid: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['proforma', 'quoted', 'invoiced', 'cancelled'],
      default: 'proforma',
    },
    payment_status: {
      type: String,
      enum: ['unpaid', 'paid', 'overdue', 'partially'],
      default: 'unpaid',
    },
    notes: {
      type: String,
      trim: true,
    },
    terms: {
      type: String,
      trim: true,
    },
    currency: {
      type: String,
      default: 'GHS',
    },
    payment_method: {
      type: String,
      enum: ['Cash', 'MoMo', 'Bank', 'Credit', 'Wallet'],
    },
    payments: [{
      payment_id: { type: String },
      amount: { type: Number, required: true },
      method: {
        type: String,
        enum: ['Cash', 'MoMo', 'Bank', 'Credit', 'Wallet'],
        required: true,
      },
      reference: String,
      bank_branch: String,
      date: { type: Date, default: Date.now },
      notes: String,
    }],
    created_by: { type: String },
    updated_by: { type: String },
  },
  { 
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ==================== VIRTUALS ====================

InvoiceSchema.virtual('remaining_balance').get(function() {
  return this.total - (this.amount_paid || 0);
});

InvoiceSchema.virtual('payment_status_display').get(function() {
  return this.payment_status || 'unpaid';
});

// ==================== INDEXES ====================

InvoiceSchema.index({ entity_id: 1, branch_id: 1 });
InvoiceSchema.index({ entity_id: 1, branch_id: 1, number: 1 });
InvoiceSchema.index({ entity_id: 1, branch_id: 1, status: 1 });
InvoiceSchema.index({ entity_id: 1, branch_id: 1, payment_status: 1 });
InvoiceSchema.index({ entity_id: 1, branch_id: 1, date: -1 });
InvoiceSchema.index({ branch_id: 1, date: -1 });
InvoiceSchema.index({ 'customer.email': 1 });
InvoiceSchema.index({ 'customer.phone': 1 });

// ==================== PRE-SAVE HOOK ====================

InvoiceSchema.pre('save', function(next) {
  // Skip recalculation if we're only updating payments
  // This prevents the number validation issue
  if (this._skipRecalculation) {
    return next();
  }

  // Calculate subtotal
  this.subtotal = this.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  
  // Calculate discount
  if (this.discount_type === 'percentage') {
    this.discount_total = (this.subtotal * (this.discount_rate || 0)) / 100;
  } else {
    this.discount_total = this.discount_rate || 0;
  }
  
  // Calculate taxes (based on subtotal after discount)
  const taxableAmount = this.subtotal - this.discount_total;
  this.vat = this.vat_enabled ? (taxableAmount * (this.vat_rate || 0)) / 100 : 0;
  this.nhil = this.nhil_enabled ? (taxableAmount * (this.nhil_rate || 0)) / 100 : 0;
  this.getfund = this.getfund_enabled ? (taxableAmount * (this.getfund_rate || 0)) / 100 : 0;
  this.covid_levy = this.covid_levy_enabled ? (taxableAmount * (this.covid_levy_rate || 0)) / 100 : 0;
  
  // Calculate total
  this.total = taxableAmount + this.vat + this.nhil + this.getfund + this.covid_levy;
  
  // Update payment status
  this.updatePaymentStatus();
  
  // Update invoice status
  this.updateInvoiceStatus();
  
  next();
});

// ==================== METHODS ====================

InvoiceSchema.methods.updatePaymentStatus = function() {
  const remaining = this.total - (this.amount_paid || 0);
  const now = new Date();
  const dueDate = this.due_date ? new Date(this.due_date) : null;
  
  if (this.status === 'proforma' || this.status === 'cancelled') {
    this.payment_status = 'unpaid';
    return;
  }
  
  if (remaining <= 0) {
    this.payment_status = 'paid';
    return;
  }
  
  if (this.amount_paid > 0 && remaining > 0) {
    this.payment_status = 'partially';
    return;
  }
  
  if (this.amount_paid === 0 && dueDate && now > dueDate) {
    this.payment_status = 'overdue';
    return;
  }
  
  this.payment_status = 'unpaid';
};

InvoiceSchema.methods.updateInvoiceStatus = function() {
  if (this.status === 'proforma' || this.status === 'cancelled') {
    return;
  }
  
  if (this.status === 'quoted') {
    if (this.payment_status === 'paid' || this.amount_paid >= this.total) {
      this.status = 'invoiced';
    }
    return;
  }
  
  if (!this.status || this.status === '') {
    this.status = 'invoiced';
  }
};

InvoiceSchema.methods.toSafeObject = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

InvoiceSchema.methods.addPayment = function(paymentData) {
  this.payments.push(paymentData);
  this.amount_paid = (this.amount_paid || 0) + paymentData.amount;
  this.updatePaymentStatus();
  this.updateInvoiceStatus();
  return this;
};

InvoiceSchema.methods.addPaymentWithSkip = function(paymentData) {
  // Set flag to skip recalculation in pre-save hook
  this._skipRecalculation = true;
  this.payments.push(paymentData);
  this.amount_paid = (this.amount_paid || 0) + paymentData.amount;
  this.updatePaymentStatus();
  this.updateInvoiceStatus();
  return this;
};

InvoiceSchema.methods.cancel = function() {
  this.status = 'cancelled';
  this.payment_status = 'unpaid';
  return this;
};

InvoiceSchema.methods.markAsPaid = function() {
  this.amount_paid = this.total;
  this.payment_status = 'paid';
  if (this.status !== 'proforma' && this.status !== 'quoted') {
    this.status = 'invoiced';
  }
  return this;
};

const Invoice = mongoose.model("Invoice", InvoiceSchema);

module.exports = Invoice;