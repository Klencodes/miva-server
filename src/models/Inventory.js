const mongoose = require("mongoose");
const { randomUUID } = require('crypto');

const InventorySchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    part_number: {
      type: String,
      trim: true,
      index: true,
    },
    sku: {
      type: String,
      trim: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["hose", "fitting", "ferrule", "assembly", "adapter", "coupling", "other"],
      required: true,
      default: "other",
    },
    category: {
      type: String,
      trim: true,
    },
    unit: {
      type: String,
      enum: ["meters", "feet", "pieces"],
      required: true,
      default: "pieces",
    },
    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    reorder_threshold: {
      type: Number,
      required: true,
      default: 5,
      min: 0,
    },
    cost: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    price: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    supplier: {
      type: String,
      trim: true,
    },
    supplier_contact: {
      type: String,
      trim: true,
    },
    image_url: {
      type: String,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    created_by: { 
      type: String,
    },
    updated_by: { 
      type: String,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// ==================== VIRTUALS ====================

// Virtual for stock status
InventorySchema.virtual("stock_status").get(function () {
  if (this.quantity <= 0) return "out_of_stock";
  if (this.quantity <= this.reorder_threshold) return "low_stock";
  return "in_stock";
});

// Virtual for total value (cost)
InventorySchema.virtual("total_value").get(function () {
  return this.quantity * this.cost;
});

// Virtual for total price value
InventorySchema.virtual("total_price_value").get(function () {
  return this.quantity * this.price;
});

// ==================== INDEXES ====================

// Primary indexes
InventorySchema.index({ entity_id: 1, branch_id: 1 });
InventorySchema.index({ entity_id: 1, branch_id: 1, name: 1 });
InventorySchema.index({ entity_id: 1, branch_id: 1, part_number: 1 });
InventorySchema.index({ entity_id: 1, branch_id: 1, type: 1 });
InventorySchema.index({ entity_id: 1, branch_id: 1, category: 1 });
InventorySchema.index({ entity_id: 1, branch_id: 1, supplier: 1 });
InventorySchema.index({ entity_id: 1, branch_id: 1, quantity: 1 });

// Compound indexes for common queries
InventorySchema.index({ branch_id: 1, quantity: 1 });
InventorySchema.index({ branch_id: 1, stock_status: 1 });
InventorySchema.index({ branch_id: 1, created_at: -1 });

// Metadata index
InventorySchema.index({ entity_id: 1, branch_id: 1, "metadata.$**": 1 });

// ==================== PRE-SAVE HOOKS ====================

InventorySchema.pre("save", function (next) {
  // Trim strings
  if (this.name) this.name = this.name.trim();
  if (this.part_number) this.part_number = this.part_number.trim();
  if (this.sku) this.sku = this.sku.trim();
  if (this.category) this.category = this.category.trim();
  if (this.supplier) this.supplier = this.supplier.trim();
  if (this.supplier_contact) this.supplier_contact = this.supplier_contact.trim();
  if (this.image_url) this.image_url = this.image_url.trim();
  // Ensure cost and price are formatted
  if (this.cost) this.cost = Math.round(this.cost * 100) / 100;
  if (this.price) this.price = Math.round(this.price * 100) / 100;
  
  next();
});

// ==================== INSTANCE METHODS ====================

InventorySchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

InventorySchema.methods.hasStock = function (quantity = 1) {
  return this.quantity >= quantity;
};

InventorySchema.methods.reduceStock = function (quantity) {
  if (!this.hasStock(quantity)) {
    throw new Error("INSUFFICIENT_STOCK");
  }
  this.quantity -= quantity;
  return this;
};

InventorySchema.methods.increaseStock = function (quantity) {
  this.quantity += quantity;
  return this;
};

// Check if item is low stock
InventorySchema.methods.isLowStock = function () {
  return this.quantity <= this.reorder_threshold && this.quantity > 0;
};

// Check if item is out of stock
InventorySchema.methods.isOutOfStock = function () {
  return this.quantity <= 0;
};

// ==================== STATIC METHODS ====================

// Get stock summary by branch
InventorySchema.statics.getStockSummary = async function (entityId, branchId = null) {
  const matchQuery = { entity_id: entityId };
  if (branchId) {
    matchQuery.branch_id = branchId;
  }

  return this.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: "$type",
        total_items: { $sum: 1 },
        total_quantity: { $sum: "$quantity" },
        total_cost_value: { $sum: { $multiply: ["$quantity", "$cost"] } },
        total_price_value: { $sum: { $multiply: ["$quantity", "$price"] } },
        avg_cost: { $avg: "$cost" },
        avg_price: { $avg: "$price" },
      },
    },
  ]);
};

// Get low stock items
InventorySchema.statics.getLowStockItems = async function (entityId, branchId = null, limit = 10) {
  const query = { 
    entity_id: entityId,
    $expr: { $lte: ['$quantity', '$reorder_threshold'] }
  };
  if (branchId) {
    query.branch_id = branchId;
  }

  return this.find(query)
    .sort({ quantity: 1 })
    .limit(limit);
};

// Get inventory by branch
InventorySchema.statics.getByBranch = async function (branchId, filters = {}) {
  const query = { branch_id: branchId };
  
  if (filters.category) query.category = filters.category;
  if (filters.type) query.type = filters.type;
  if (filters.status) {
    switch (filters.status) {
      case 'in_stock':
        query.quantity = { $gt: 0 };
        break;
      case 'low_stock':
        query.$expr = { $lte: ['$quantity', '$reorder_threshold'] };
        query.quantity = { $gt: 0 };
        break;
      case 'out_of_stock':
        query.quantity = 0;
        break;
    }
  }

  return this.find(query).sort({ created_at: -1 });
};

// Search inventory
InventorySchema.statics.search = async function (entityId, searchTerm, branchId = null) {
  const query = { 
    entity_id: entityId,
    $or: [
      { name: { $regex: searchTerm, $options: 'i' } },
      { description: { $regex: searchTerm, $options: 'i' } },
      { part_number: { $regex: searchTerm, $options: 'i' } },
      { sku: { $regex: searchTerm, $options: 'i' } },
      { supplier: { $regex: searchTerm, $options: 'i' } },
      { category: { $regex: searchTerm, $options: 'i' } },
    ]
  };
  if (branchId) {
    query.branch_id = branchId;
  }

  return this.find(query).sort({ name: 1 });
};

// Get branch inventory summary
InventorySchema.statics.getBranchSummary = async function (branchId) {
  return this.aggregate([
    { $match: { branch_id: branchId } },
    {
      $group: {
        _id: null,
        total_items: { $sum: 1 },
        total_quantity: { $sum: "$quantity" },
        total_value: { $sum: { $multiply: ["$quantity", "$cost"] } },
        low_stock_count: {
          $sum: { $cond: [{ $lte: ['$quantity', '$reorder_threshold'] }, 1, 0] }
        },
        out_of_stock_count: {
          $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] }
        },
      },
    },
  ]);
};

const Inventory = mongoose.model("Inventory", InventorySchema);

module.exports = Inventory;