const mongoose = require("mongoose");
const { randomUUID } = require("crypto");

// ==================== ENTITY SCHEMA ====================
const EntitySchema = new mongoose.Schema(
  {
    id: {
      type: String,
      unique: true,
      default: () => randomUUID(),
      immutable: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    registration_number: {
      type: String,
      trim: true,
      unique: false,
      sparse: true,
    },
    tax_id: {
      type: String,
      trim: true,
      unique: false,
      sparse: true,
    },
    currency: { type: String, default: "GHS", trim: true },
    is_active: {
      type: Boolean,
      default: true,
    },
    metadata: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {},
    },
    created_by: { type: String },
    updated_by: { type: String },
  },
  
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

// Fixed index - using 'id' instead of 'id'
EntitySchema.index({ id: 1 });
EntitySchema.index({ name: 1 });
EntitySchema.index({ registration_number: 1 });
EntitySchema.index({ tax_id: 1 });

EntitySchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

const Entity = mongoose.model("Entity", EntitySchema);

// ==================== BRANCH SCHEMA ====================
const BranchSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: true,
      trim: true,
      default: "Head Quarters",
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email format"],
    },
    phone: { type: String, trim: true },
    website: { type: String, trim: true },
    address: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    country: { type: String, trim: true },
    zip_code: { type: String, trim: true },
    is_active: { type: Boolean, default: true },
    is_headquarters: { type: Boolean, default: false },
    metadata: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {},
    },
    created_by: { type: String },
    updated_by: { type: String },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

// Fixed index - using 'id' instead of 'id'
BranchSchema.index({ id: 1 });
BranchSchema.index({ email: 1 });
BranchSchema.index({ entity_id: 1 });

BranchSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

const Branch = mongoose.model("Branch", BranchSchema);

// ==================== EXPORTS ====================
module.exports = {
  Entity,
  Branch
};