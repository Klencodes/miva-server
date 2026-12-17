const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");

// ==================== USER ROLES ====================
const UserRoles = {
  SALES: "sales",
  VIEWER: "viewer",
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
  TECHNICIAN: "technician",
};

// ==================== PERMISSIONS SCHEMA ====================
const PermissionsSchema = new mongoose.Schema(
  {
    can_view_inventory: { type: Boolean, default: undefined },
    can_create_inventory: { type: Boolean, default: undefined },
    can_edit_inventory: { type: Boolean, default: false },
    can_delete_inventory: { type: Boolean, default: false },
    can_view_suppliers: { type: Boolean, default: undefined },
    can_create_suppliers: { type: Boolean, default: undefined },
    can_edit_suppliers: { type: Boolean, default: undefined },
    can_delete_suppliers: { type: Boolean, default: undefined },
    can_view_users: { type: Boolean, default: undefined },
    can_create_users: { type: Boolean, default: undefined },
    can_edit_users: { type: Boolean, default: undefined },
    can_delete_users: { type: Boolean, default: undefined },
    can_view_invoices: { type: Boolean, default: undefined },
    can_create_invoice: { type: Boolean, default: false },
    can_edit_invoice: { type: Boolean, default: false },
    can_delete_invoice: { type: Boolean, default: false },
    can_build_assembly: { type: Boolean, default: false },
    can_manage_users: { type: Boolean, default: false },
    can_manage_suppliers: { type: Boolean, default: false },
    can_manage_customers: { type: Boolean, default: false },
    can_view_reports: { type: Boolean, default: false },
    can_manage_settings: { type: Boolean, default: false },
    can_view_activity_logs: { type: Boolean, default: false },
    can_adjust_stock: { type: Boolean, default: false },
    can_adjust_price: { type: Boolean, default: false },
  },
  { _id: false }
);

// ==================== DEFAULT PERMISSIONS BY ROLE ====================
const defaultPermissionsForRole = (role) => {
  const base = {
    can_view_inventory: false,
    can_create_inventory: false,
    can_edit_inventory: false,
    can_delete_inventory: false,
    can_view_suppliers: false,
    can_create_suppliers: false,
    can_edit_suppliers: false,
    can_delete_suppliers: false,
    can_view_users: false,
    can_create_users: false,
    can_edit_users: false,
    can_delete_users: false,
    can_view_invoices: false,
    can_create_invoice: false,
    can_edit_invoice: false,
    can_delete_invoice: false,
    can_build_assembly: false,
    can_manage_users: false,
    can_manage_suppliers: false,
    can_manage_customers: false,
    can_view_reports: false,
    can_manage_settings: false,
    can_view_activity_logs: false,
    can_adjust_stock: false,
    can_adjust_price: false,
  };

  switch (role) {
    case UserRoles.SUPER_ADMIN:
      return Object.fromEntries(Object.keys(base).map((k) => [k, true]));
    case UserRoles.ADMIN:
      return {
        ...base,
        can_view_inventory: true,
        can_create_inventory: true,
        can_edit_inventory: true,
        can_view_suppliers: true,
        can_create_suppliers: true,
        can_edit_suppliers: true,
        can_delete_suppliers: true,
        can_view_users: true,
        can_create_users: true,
        can_view_invoices: true,
        can_edit_users: true,
        can_delete_users: true,
        can_create_invoice: true,
        can_edit_invoice: true,
        can_build_assembly: true,
        can_view_reports: true,
        can_view_activity_logs: true,
        can_manage_users: true,
        can_manage_suppliers: true,
        can_manage_customers: true,
        can_adjust_stock: true,
        can_adjust_price: true,
      };
    case UserRoles.SALES:
      return {
        ...base,
        can_view_inventory: true,
        can_view_invoices: true,
        can_create_invoice: true,
        can_view_reports: true,
        can_edit_invoice: true,
      };
    case UserRoles.TECHNICIAN:
      return {
        ...base,
        can_view_inventory: true,
        can_edit_inventory: true,
        can_build_assembly: true,
      };
    case UserRoles.VIEWER:
    default:
      return {
        ...base,
        can_view_inventory: true,
        can_view_suppliers: true,
        can_view_invoices: true,
        can_view_reports: true,
      };
  }
};

// ==================== USER SCHEMA ====================
const UserSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      unique: true,
      default: () => randomUUID(),
      immutable: true,
    },
    first_name: {
      type: String,
      required: true,
      trim: true,
    },
    last_name: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email format"],
    },
    password: {
      type: String,
      required: true,
      select: false,
      minlength: 8,
    },
    phone: {
      type: String,
      trim: true,
    },
    address: {
      type: String,
      trim: true,
    },
    role: {
      type: String,
      enum: Object.values(UserRoles),
      default: UserRoles.VIEWER,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    permissions: {
      type: PermissionsSchema,
      default: () => ({}),
    },
    last_login: {
      type: Date,
      default: null,
    },
    reset_password_token: {
      type: String,
      select: false,
    },
    reset_password_expires: {
      type: Date,
      select: false,
    },
    created_by: {
      type: String,
    },
    updated_by: {
      type: String,
    },

    entities: [
      {
        entity_id: {
          type: String,
          required: true,
        },

        branch_id: {
          type: String,
          required: true,
        }
      },
    ],
    primary_entity_id: {
      type: String,
    },
    primary_branch_id: {
      type: String,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

// ==================== PRE-SAVE HOOKS ====================

// Hash password before save
UserSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Set default permissions when role is assigned for the first time
UserSchema.pre("save", function (next) {
  if (this.isNew || this.isModified("role")) {
    // Apply role defaults only when the caller did not explicitly supply grants.
    // Explicit all-false permissions must remain denied (do not promote them).
    if (!this.isModified("permissions")) {
      this.permissions = defaultPermissionsForRole(this.role);
    }
  }
  next();
});

// Set default permissions for entity roles
UserSchema.pre("save", function (next) {
  if (this.entities && this.entities.length > 0) {
    this.entities = this.entities.map((entity) => {
      // If entity has no permissions set, set default permissions based on role
      const hasPermissions = entity.permissions && 
        Object.values(entity.permissions).some(val => val === true);
      
      if (!hasPermissions) {
        entity.permissions = defaultPermissionsForRole(entity.role);
      }
      return entity;
    });
  }
  next();
});

// Set primary entity if not set and has entities
UserSchema.pre("save", function (next) {
  if (this.entities && this.entities.length > 0) {
    // Check if any entity is marked as primary
    const hasPrimary = this.entities.some((e) => e.is_primary === true);

    if (!hasPrimary) {
      // Set first entity as primary
      this.entities[0].is_primary = true;
      this.primary_entity_id = this.entities[0].entity_id;
      this.primary_branch_id = this.entities[0].branch_id;
    } else {
      // Find the primary entity and set the primary_entity_id
      const primary = this.entities.find((e) => e.is_primary === true);
      if (primary) {
        this.primary_entity_id = primary.entity_id;
        this.primary_branch_id = primary.branch_id;
      }
    }
  }
  next();
});

// ==================== INSTANCE METHODS ====================

// Compare password
UserSchema.methods.comparePassword = async function (candidatePassword) {
  if (!candidatePassword) return false;
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    return false;
  }
};

// Get safe object (remove sensitive data)
UserSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.reset_password_token;
  delete obj.reset_password_expires;
  delete obj.__v;
  return obj;
};

// Check if user has a specific permission
UserSchema.methods.hasPermission = function (permission) {
  return this.permissions?.[permission] === true;
};

UserSchema.methods.getEffectivePermissions = function () {
  const stored = this.permissions?.toObject?.() || this.permissions || {};
  const defaults = defaultPermissionsForRole(this.role);
  const legacyGrantFor = {
    can_create_inventory: 'can_edit_inventory',
    can_create_suppliers: 'can_manage_suppliers',
    can_edit_suppliers: 'can_manage_suppliers',
    can_delete_suppliers: 'can_manage_suppliers',
    can_create_users: 'can_manage_users',
    can_edit_users: 'can_manage_users',
    can_delete_users: 'can_manage_users',
  };

  return Object.fromEntries(Object.entries(defaults).map(([key, defaultValue]) => {
    if (stored[key] !== undefined) return [key, stored[key] === true];
    const legacyKey = legacyGrantFor[key];
    if (legacyKey && stored[legacyKey] === true) return [key, true];
    return [key, defaultValue === true];
  }));
};

// Check if user has any of the given permissions
UserSchema.methods.hasAnyPermission = function (permissionList) {
  if (!Array.isArray(permissionList)) return false;
  return permissionList.some((p) => this.permissions?.[p] === true);
};

// Check if user has all of the given permissions
UserSchema.methods.hasAllPermissions = function (permissionList) {
  if (!Array.isArray(permissionList)) return false;
  return permissionList.every((p) => this.permissions?.[p] === true);
};

// Get permissions as array for JWT/frontend
UserSchema.methods.getPermissionsArray = function () {
  const perms = [];
  const permObj = this.permissions?.toObject?.() || this.permissions || {};
  Object.keys(permObj).forEach((key) => {
    if (permObj[key] === true) {
      perms.push(key);
    }
  });
  return perms;
};

// Check if user has access to an entity
UserSchema.methods.hasEntityAccess = function (entityId) {
  if (!entityId) return false;
  if (this.role === UserRoles.SUPER_ADMIN) return true;
  return this.entities.some((e) => e.entity_id === entityId && e.is_active !== false);
};

// Check if user has access to a branch
UserSchema.methods.hasBranchAccess = function (branchId) {
  if (!branchId) return false;
  if (this.role === UserRoles.SUPER_ADMIN) return true;
  return this.entities.some((e) => e.branch_id === branchId && e.is_active !== false);
};

// Get user's entity IDs
UserSchema.methods.getEntityIds = function () {
  if (this.role === UserRoles.SUPER_ADMIN) return null; // Super admin has access to all
  return this.entities
    .filter(e => e.is_active !== false)
    .map((e) => e.entity_id);
};

// Get user's branch IDs
UserSchema.methods.getBranchIds = function () {
  if (this.role === UserRoles.SUPER_ADMIN) return null; // Super admin has access to all
  return this.entities
    .filter(e => e.is_active !== false)
    .map((e) => e.branch_id);
};

// Get user's role for a specific entity
UserSchema.methods.getEntityRole = function (entityId) {
  const entity = this.entities.find((e) => e.entity_id === entityId);
  return entity ? entity.role : null;
};

// Get user's permissions for a specific entity
UserSchema.methods.getEntityPermissions = function (entityId) {
  const entity = this.entities.find((e) => e.entity_id === entityId);
  return entity ? entity.permissions : null;
};

// Check if user has permission within a specific entity
UserSchema.methods.hasEntityPermission = function (entityId, permission) {
  if (this.role === UserRoles.SUPER_ADMIN) return true;
  const entity = this.entities.find((e) => e.entity_id === entityId);
  return entity ? entity.permissions?.[permission] === true : false;
};

// Set primary entity
UserSchema.methods.setPrimaryEntity = function (entityId) {
  if (!entityId) return false;

  let found = false;
  this.entities = this.entities.map((entity) => {
    if (entity.entity_id === entityId) {
      entity.is_primary = true;
      this.primary_entity_id = entityId;
      this.primary_branch_id = entity.branch_id;
      found = true;
    } else {
      entity.is_primary = false;
    }
    return entity;
  });

  return found;
};

// Add entity to user
UserSchema.methods.addEntity = function (entityData) {
  const { entity_id, name, branch_id, branch_name, role, permissions } = entityData;

  // Check if entity already exists
  const exists = this.entities.some((e) => e.entity_id === entity_id);
  if (exists) {
    throw new Error("User already has this entity");
  }

  const newEntity = {
    entity_id,
    name,
    branch_id,
    branch_name,
    role: role || UserRoles.VIEWER,
    permissions: permissions || defaultPermissionsForRole(role || UserRoles.VIEWER),
    joined_at: new Date(),
    is_primary: this.entities.length === 0, // Make primary if first entity
    is_active: true,
  };

  this.entities.push(newEntity);

  // If this is the first entity, set as primary
  if (this.entities.length === 1) {
    this.primary_entity_id = entity_id;
    this.primary_branch_id = branch_id;
  }

  return newEntity;
};

// Remove entity from user
UserSchema.methods.removeEntity = function (entityId) {
  const initialLength = this.entities.length;
  this.entities = this.entities.filter((e) => e.entity_id !== entityId);

  if (this.entities.length === 0) {
    this.primary_entity_id = null;
    this.primary_branch_id = null;
  } else if (this.primary_entity_id === entityId) {
    // If removing primary, set new primary
    this.entities[0].is_primary = true;
    this.primary_entity_id = this.entities[0].entity_id;
    this.primary_branch_id = this.entities[0].branch_id;
  }

  return this.entities.length < initialLength;
};

// Update entity data
UserSchema.methods.updateEntity = function (entityId, updateData) {
  let updated = false;
  this.entities = this.entities.map((entity) => {
    if (entity.entity_id === entityId) {
      Object.assign(entity, updateData);
      updated = true;
    }
    return entity;
  });
  return updated;
};

// ==================== STATIC METHODS ====================

// Find user by email with password
UserSchema.statics.findByEmailWithPassword = function (email) {
  return this.findOne({ email }).select("+password");
};

// Find user by reset token
UserSchema.statics.findByResetToken = function (token) {
  return this.findOne({
    reset_password_token: token,
    reset_password_expires: { $gt: Date.now() },
  }).select("+reset_password_token +reset_password_expires");
};

// Get active users with their entities
UserSchema.statics.getActiveUsersWithEntities = function () {
  return this.find({ is_active: true })
    .select("-password -reset_password_token -reset_password_expires")
    .sort({ created_at: -1 });
};

// ==================== INDEXES ====================
UserSchema.index({ id: 1 });
UserSchema.index({ email: 1 });
UserSchema.index({ role: 1, is_active: 1 });
UserSchema.index({ "entities.entity_id": 1 });
UserSchema.index({ "entities.branch_id": 1 });
UserSchema.index({ primary_entity_id: 1 });

// ==================== EXPORTS ====================
const User = mongoose.model("User", UserSchema);

module.exports = {
  User,
  UserRoles,
  PermissionsSchema,
  defaultPermissionsForRole,
};