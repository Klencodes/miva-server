const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

const CustomerWalletSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, default: () => randomUUID(), immutable: true },
    entity_id: { type: String, required: true, index: true },
    customer_id: { type: String, required: true, index: true },
    balance: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

CustomerWalletSchema.index({ entity_id: 1, customer_id: 1 }, { unique: true });

module.exports = mongoose.model('CustomerWallet', CustomerWalletSchema);
