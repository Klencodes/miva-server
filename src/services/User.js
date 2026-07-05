// services/UserService.js
const { User, UserRoles, defaultPermissionsForRole } = require("../models/User");
const { Entity, Branch } = require("../models/Entity");
const { logActivity, ActivityActions } = require("../utils/activityLogger");

class UserService {
  /**
   * Get all users with pagination and filtering
   */
  async getUsers(filters = {}, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const query = {};

    // Apply filters
    if (filters.search) {
      query.$or = [
        { name: { $regex: filters.search, $options: "i" } },
        { email: { $regex: filters.search, $options: "i" } },
      ];
    }

    if (filters.role) {
      query.role = filters.role;
    }

    if (filters.is_active !== undefined) {
      query.is_active = filters.is_active === "true" || filters.is_active === true;
    }

    if (filters.entity_id) {
      query["entities.entity_id"] = filters.entity_id;
    }

    if (filters.branch_id) {
      query["entities.branch_id"] = filters.branch_id;
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select("-password -reset_password_token -reset_password_expires")
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(query),
    ]);

    return {
      users: users.map((u) => this.sanitizeUser(u)),
      count: total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get user by ID
   */
  async getUserById(id) {
    const user = await User.findOne({ id }).select(
      "-password -reset_password_token -reset_password_expires"
    );
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }
    return this.sanitizeUser(user);
  }

  /**
   * Get user by email
   */
  async getUserByEmail(email) {
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "-password -reset_password_token -reset_password_expires"
    );
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }
    return this.sanitizeUser(user);
  }

  /**
   * Create a new user with entity and/or branch assignments
   */
  async createUser(userData, req) {
    const {
      first_name,
      last_name,
      email,
      password,
      role,
      phone,
      address,
      entity_id,
      branch_id,
      permissions = {},
      is_active = true,
      verified = false,
    } = userData;

    // Validate required fields
    if (!first_name || !last_name || !email || !password) {
      throw new Error("MISSING_REQUIRED_FIELDS");
    }

    if (password.length < 8) {
      throw new Error("PASSWORD_TOO_SHORT");
    }

    // Check if email already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      throw new Error("EMAIL_ALREADY_EXISTS");
    }

    // Validate role
    const userRole = role || UserRoles.VIEWER;
    if (!Object.values(UserRoles).includes(userRole)) {
      throw new Error("INVALID_ROLE");
    }

    // Build entity associations
    const entities = await this.buildEntityAssociations(
      entity_id,
      branch_id,
      userRole
    );

    // Create user
    const user = new User({
      first_name,
      last_name,
      name: `${first_name} ${last_name}`,
      email: email.toLowerCase(),
      password,
      role: userRole,
      phone: phone || "",
      address: address || "",
      is_active: is_active !== undefined ? is_active : true,
      verified: verified || false,
      permissions: permissions || defaultPermissionsForRole(userRole),
      created_by: req.user?.id || null,
      updated_by: req.user?.id || null,
      entities: entities,
      primary_entity_id: entities.length > 0 ? entities[0].entity_id : null,
      primary_branch_id: entities.length > 0 ? entities[0].branch_id : null,
    });

    await user.save();

    // Log user creation
    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.USER_CREATED || "user_created",
      description: `User created: ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        email: user.email,
        role: user.role,
        entity_ids: entity_id,
        branch_ids: branch_id,
        entity_count: entities.length,
        created_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return this.sanitizeUser(user);
  }

  /**
   * Update user with entity and/or branch assignments
   */
  async updateUser(id, updateData, req) {
    const {
      first_name,
      last_name,
      email,
      phone,
      address,
      role,
      permissions,
      entity_id,
      branch_id,
      is_active,
      verified,
    } = updateData;

    // Find user
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    // Check email uniqueness if being updated
    if (email && email.toLowerCase() !== user.email) {
      const existingUser = await User.findOne({
        email: email.toLowerCase(),
        _id: { $ne: user._id },
      });
      if (existingUser) {
        throw new Error("EMAIL_ALREADY_EXISTS");
      }
    }

    // Update basic fields
    if (first_name) user.first_name = first_name;
    if (last_name) user.last_name = last_name;
    if (email) user.email = email.toLowerCase();
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) user.address = address;
    if (is_active !== undefined) user.is_active = is_active;
    if (verified !== undefined) user.verified = verified;

    if (role) {
      if (!Object.values(UserRoles).includes(role)) {
        throw new Error("INVALID_ROLE");
      }
      user.role = role;
    }

    if (permissions) {
      user.permissions = { ...user.permissions, ...permissions };
    }

    // Update entities if entity_id or branch_id provided
    if (entity_id !== undefined || branch_id !== undefined) {
      const newEntities = await this.buildEntityAssociations(
        entity_id,
        branch_id,
        user.role
      );

      if (newEntities.length > 0) {
        user.entities = newEntities;
        user.primary_entity_id = newEntities[0].entity_id;
        user.primary_branch_id = newEntities[0].branch_id;
      } else {
        user.entities = [];
        user.primary_entity_id = null;
        user.primary_branch_id = null;
      }
    }

    // Update name if first_name or last_name changed
    if (first_name || last_name) {
      user.name = `${user.first_name} ${user.last_name}`;
    }

    user.updated_by = req.user?.id || null;
    await user.save();

    // Log user update
    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.USER_UPDATED || "user_updated",
      description: `User updated: ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        updated_fields: Object.keys(updateData),
        entity_count: user.entities.length,
        updated_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return this.sanitizeUser(user);
  }

  /**
   * Build entity associations from entity_id and/or branch_id
   */
  async buildEntityAssociations(entityIds, branchIds, role = UserRoles.VIEWER) {
    const entities = [];
    const processedOrgIds = new Set();
    const processedBranchIds = new Set();

    const orgIds = Array.isArray(entityIds) 
      ? entityIds 
      : entityIds 
        ? [entityIds] 
        : [];
    
    const brIds = Array.isArray(branchIds) 
      ? branchIds 
      : branchIds 
        ? [branchIds] 
        : [];

    // Assign by Entity
    if (orgIds.length > 0) {
      for (const orgId of orgIds) {
        if (processedOrgIds.has(orgId)) continue;
        processedOrgIds.add(orgId);

        const entity = await Entity.findOne({ id: orgId });
        if (!entity) {
          console.warn(`Entity not found: ${orgId}`);
          continue;
        }

        const branches = await Branch.find({ 
          entity_id: entity.id,
          is_active: true 
        });

        if (branches.length === 0) {
          entities.push({
            entity_id: entity.id,
            name: entity.name,
            branch_id: null,
            branch_name: "No branches available",
            role: role,
            permissions: defaultPermissionsForRole(role),
            joined_at: new Date(),
            is_primary: entities.length === 0,
            is_active: true,
          });
        } else {
          for (const branch of branches) {
            const branchId = branch.id;
            if (processedBranchIds.has(branchId)) continue;
            processedBranchIds.add(branchId);

            const exists = entities.some(e => e.branch_id === branchId);
            if (!exists) {
              entities.push({
                entity_id: entity.id,
                name: entity.name,
                branch_id: branch.id,
                branch_name: branch.name,
                role: role,
                permissions: defaultPermissionsForRole(role),
                joined_at: new Date(),
                is_primary: entities.length === 0,
                is_active: true,
              });
            }
          }
        }
      }
    }

    // Assign by Branch
    if (brIds.length > 0) {
      for (const brId of brIds) {
        if (processedBranchIds.has(brId)) continue;
        processedBranchIds.add(brId);

        const branch = await Branch.findOne({ id: brId, is_active: true });
        if (!branch) {
          console.warn(`Branch not found or inactive: ${brId}`);
          continue;
        }

        const entity = await Entity.findOne({ id: branch.entity_id });
        if (!entity) {
          console.warn(`Entity not found for branch: ${brId}`);
          continue;
        }

        const exists = entities.some(e => e.branch_id === branch.id);
        if (!exists) {
          entities.push({
            entity_id: entity.id,
            name: entity.name,
            branch_id: branch.id,
            branch_name: branch.name,
            role: role,
            permissions: defaultPermissionsForRole(role),
            joined_at: new Date(),
            is_primary: entities.length === 0,
            is_active: true,
          });
        }
      }
    }

    if (entities.length === 0) {
      throw new Error("NO_VALID_ENTITIES_FOUND");
    }

    if (entities.length > 0) {
      entities[0].is_primary = true;
    }

    return entities;
  }

  /**
   * Assign entity(s) to user
   */
  async assignEntityToUser(id, entityId, role = UserRoles.VIEWER, req) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    const entity = await Entity.findOne({ id: entityId });
    if (!entity) {
      throw new Error("ENTITY_NOT_FOUND");
    }

    const branches = await Branch.find({ 
      entity_id: entity.id,
      is_active: true 
    });

    if (branches.length === 0) {
      throw new Error("ENTITY_HAS_NO_BRANCHES");
    }

    let addedCount = 0;
    const addedBranches = [];

    for (const branch of branches) {
      const exists = user.entities.some(e => e.branch_id === branch.id);
      if (exists) continue;

      user.entities.push({
        entity_id: entity.id,
        name: entity.name,
        branch_id: branch.id,
        branch_name: branch.name,
        role: role || user.role,
        permissions: defaultPermissionsForRole(role || user.role),
        joined_at: new Date(),
        is_primary: false,
        is_active: true,
      });

      addedCount++;
      addedBranches.push(branch.name);
    }

    if (addedCount === 0) {
      throw new Error("ALL_BRANCHES_ALREADY_ASSIGNED");
    }

    if (user.entities.length === addedCount) {
      user.entities[0].is_primary = true;
      user.primary_entity_id = entity.id;
      user.primary_branch_id = user.entities[0].branch_id;
    }

    user.updated_by = req.user?.id || null;
    await user.save();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.ENTITY_ASSIGNED || "entity_assigned",
      description: `Entity ${entity.name} (${addedCount} branches) assigned to user ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        entity_id: entity.id,
        entity_name: entity.name,
        branches_added: addedBranches,
        branch_count: addedCount,
        role: role || user.role,
        assigned_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return {
      ...this.sanitizeUser(user),
      assigned_branches: addedBranches,
      branch_count: addedCount,
    };
  }

  /**
   * Assign branch(es) to user
   */
  async assignBranchToUser(id, branchId, role = UserRoles.VIEWER, req) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    const branchIds = Array.isArray(branchId) ? branchId : [branchId];
    
    let addedCount = 0;
    const addedBranches = [];

    for (const bId of branchIds) {
      const branch = await Branch.findOne({ id: bId, is_active: true });
      if (!branch) {
        console.warn(`Branch not found or inactive: ${bId}`);
        continue;
      }

      const exists = user.entities.some(e => e.branch_id === branch.id);
      if (exists) continue;

      const entity = await Entity.findOne({ id: branch.entity_id });
      if (!entity) {
        console.warn(`Entity not found for branch: ${bId}`);
        continue;
      }

      user.entities.push({
        entity_id: entity.id,
        name: entity.name,
        branch_id: branch.id,
        branch_name: branch.name,
        role: role || user.role,
        permissions: defaultPermissionsForRole(role || user.role),
        joined_at: new Date(),
        is_primary: false,
        is_active: true,
      });

      addedCount++;
      addedBranches.push(branch.name);
    }

    if (addedCount === 0) {
      throw new Error("NO_BRANCHES_ADDED");
    }

    if (user.entities.length === addedCount) {
      user.entities[0].is_primary = true;
      user.primary_entity_id = user.entities[0].entity_id;
      user.primary_branch_id = user.entities[0].branch_id;
    }

    user.updated_by = req.user?.id || null;
    await user.save();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.ENTITY_ASSIGNED || "entity_assigned",
      description: `${addedCount} branch(es) assigned to user ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        branch_ids: branchIds,
        branches_added: addedBranches,
        branch_count: addedCount,
        role: role || user.role,
        assigned_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return {
      ...this.sanitizeUser(user),
      assigned_branches: addedBranches,
      branch_count: addedCount,
    };
  }

  /**
   * Remove entity from user
   */
  async removeEntityFromUser(id, entityId, req) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    const entityIndex = user.entities.findIndex(
      e => e.entity_id === entityId || e.branch_id === entityId
    );
    
    if (entityIndex === -1) {
      throw new Error("ENTITY_NOT_FOUND_IN_USER");
    }

    const removedEntity = user.entities[entityIndex];
    user.entities.splice(entityIndex, 1);

    if (user.primary_entity_id === removedEntity.entity_id || 
        user.primary_branch_id === removedEntity.branch_id) {
      if (user.entities.length > 0) {
        user.entities[0].is_primary = true;
        user.primary_entity_id = user.entities[0].entity_id;
        user.primary_branch_id = user.entities[0].branch_id;
      } else {
        user.primary_entity_id = null;
        user.primary_branch_id = null;
      }
    }

    user.updated_by = req.user?.id || null;
    await user.save();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.ENTITY_REMOVED || "entity_removed",
      description: `Entity removed from user ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        entity_id: removedEntity.entity_id,
        branch_id: removedEntity.branch_id,
        removed_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return this.sanitizeUser(user);
  }

  /**
   * Toggle user active status
   */
  async toggleUserActive(id, is_active, req) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    if (req.user && req.user.id === id) {
      throw new Error("CANNOT_DEACTIVATE_SELF");
    }

    user.is_active = is_active;
    user.updated_by = req.user?.id || null;
    await user.save();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.USER_UPDATED || "user_updated",
      description: `User ${is_active ? "activated" : "deactivated"}: ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        is_active,
        updated_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return this.sanitizeUser(user);
  }

  /**
   * Delete user (soft delete)
   */
  async deleteUser(id, req) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    if (req.user && req.user.id === id) {
      throw new Error("CANNOT_DELETE_SELF");
    }

    user.is_active = false;
    user.updated_by = req.user?.id || null;
    await user.save();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.USER_DELETED || "user_deleted",
      description: `User deactivated: ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        deleted_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return {
      message: "User deactivated successfully",
      user: this.sanitizeUser(user),
    };
  }

  /**
   * Permanently delete user
   */
  async permanentlyDeleteUser(id, req) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    if (req.user && req.user.id === id) {
      throw new Error("CANNOT_DELETE_SELF");
    }

    await user.deleteOne();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.USER_DELETED || "user_deleted",
      description: `User permanently deleted: ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        deleted_by: req.user?.email || "system",
        permanent: true,
      },
      req,
      status: "success",
    });

    return { message: "User permanently deleted successfully" };
  }

  /**
   * Update user password
   */
  async updateUserPassword(id, new_password, confirm_password, req) {
    if (new_password !== confirm_password) {
      throw new Error("PASSWORD_MISMATCH");
    }

    if (new_password.length < 8) {
      throw new Error("PASSWORD_TOO_SHORT");
    }

    const user = await User.findOne({ id }).select("+password");
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    user.password = new_password;
    await user.save();

    await logActivity({
      user_id: req.user?.id || null,
      user_name: req.user?.name || "system",
      user_role: req.user?.role || "system",
      action: ActivityActions.USER_UPDATED || "user_updated",
      description: `Password updated for user: ${user.name}`,
      metadata: {
        user_id: user.id,
        user_name: user.name,
        updated_by: req.user?.email || "system",
      },
      req,
      status: "success",
    });

    return { message: "Password updated successfully" };
  }

  /**
   * Get user's entitys with their branches
   * Returns full entity objects with nested branches
   */
  async getUserEntities(id) {
    const user = await User.findOne({ id });
    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    // Get all entity IDs from user's entities
    const orgIds = [...new Set(user.entities.map(e => e.entity_id))];
    
    // Get all entitys
    const entitys = await Entity.find({ 
      id: { $in: orgIds } 
    }).lean();

    // Get all branches for these entitys
    const branches = await Branch.find({
      entity_id: { $in: orgIds }
    }).lean();

    // Group branches by entity
    const branchesByOrg = branches.reduce((acc, branch) => {
      if (!acc[branch.entity_id]) {
        acc[branch.entity_id] = [];
      }
      acc[branch.entity_id].push(branch);
      return acc;
    }, {});

    // Map user's role for each entity and branch
    const userEntityMap = user.entities.reduce((acc, entity) => {
      acc[entity.entity_id] = {
        role: entity.role,
        is_primary: entity.is_primary,
        joined_at: entity.joined_at,
        branch_id: entity.branch_id,
        branch_role: entity.role,
        branch_is_primary: entity.is_primary,
      };
      return acc;
    }, {});

    // Build the response with entitys and their branches
    const result = entitys.map(org => {
      const orgBranches = branchesByOrg[org.id] || [];
      const userOrgData = userEntityMap[org.id] || {};

      return {
        id: org.id,
        name: org.name,
        registration_number: org.registration_number,
        tax_id: org.tax_id,
        is_active: org.is_active,
        currency: org.currency,
        created_at: org.created_at,
        updated_at: org.updated_at,
        // User's role for this entity
        user_role: userOrgData.role || 'viewer',
        is_primary: userOrgData.is_primary || false,
        joined_at: userOrgData.joined_at,
        branches: orgBranches.map(branch => {
          // Find user's data for this specific branch
          const userBranchData = user.entities.find(
            e => e.branch_id === branch.id
          ) || {};
          
          return {
            entity_id: branch.entity_id,
            id: branch.id,
            name: branch.name,
            email: branch.email,
            phone: branch.phone,
            website: branch.website,
            address: branch.address,
            city: branch.city,
            state: branch.state,
            country: branch.country,
            zip_code: branch.zip_code,
            currency: branch.currency,
            is_headquarters: branch.is_headquarters || false,
            is_active: branch.is_active,
            created_at: branch.created_at,
            updated_at: branch.updated_at,
            // User's role for this specific branch
            user_role: userBranchData.role || userOrgData.role || 'viewer',
            is_primary: userBranchData.is_primary || false,
            joined_at: userBranchData.joined_at || userOrgData.joined_at,
          };
        }),
      };
    });

    // Sort entitys by name
    result.sort((a, b) => a.name.localeCompare(b.name));

    // Sort branches within each entity (headquarters first)
    result.forEach(org => {
      org.branches.sort((a, b) => {
        if (a.is_headquarters && !b.is_headquarters) return -1;
        if (!a.is_headquarters && b.is_headquarters) return 1;
        return a.name.localeCompare(b.name);
      });
    });

    return result;
  }

  /**
   * Sanitize user object
   */
  sanitizeUser(user) {
    const userObj = user.toObject ? user.toObject() : user;
    const sanitized = {
      id: userObj.id,
      name: userObj.name,
      first_name: userObj.first_name,
      last_name: userObj.last_name,
      email: userObj.email,
      phone: userObj.phone || "",
      address: userObj.address || "",
      role: userObj.role,
      is_active: userObj.is_active,
      verified: userObj.verified,
      permissions: userObj.permissions || {},
      created_at: userObj.created_at,
      updated_at: userObj.updated_at,
    };
    return sanitized;
  }
}

module.exports = new UserService();