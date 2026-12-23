const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

const CustomerWalletTransactionSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, default: () => randomUUID(), immutable: true },
    entity_id: { type: String, required: true, index: true },
    customer_id: { type: String, required: true, index: true },
    wallet_id: { type: String, required: true, index: true },
    type: { type: String, enum: ['fund', 'invoice_payment', 'invoice_refund'], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    balance_after: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ['Cash', 'MoMo', 'Bank', 'Wallet'], required: true },
    reference: { type: String, trim: true },
    invoice_id: { type: String, index: true },
    invoice_number: { type: String },
    related_transaction_id: { type: String },
    notes: { type: String, trim: true },
    created_by: { type: String },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } },
);

CustomerWalletTransactionSchema.index({ entity_id: 1, customer_id: 1, created_at: -1 });
CustomerWalletTransactionSchema.index({ related_transaction_id: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('CustomerWalletTransaction', CustomerWalletTransactionSchema);
