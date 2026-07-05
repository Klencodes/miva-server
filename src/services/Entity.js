// ==================== SERVICES/ENTITY.SERVICE.JS ====================
const { Entity, Branch } = require("../models/Entity");
const { User, defaultPermissionsForRole } = require("../models/User");
const { logActivity, ActivityActions } = require("../utils/activityLogger");
const { ApiResponse, ErrorResponse } = require("../utils/response");
const Pagination = require("../utils/pagination");

class EntityService {

/**
 * Create an entity and its default "Head Quarters" branch in one step
 * Also adds the entity and branch to the user's entities
 */
static async createEntity(payload, userId, userInfo = {}) {
  try {
    const { name, registration_number, tax_id, ...branchFields } = payload;

    if(!name || !registration_number || !tax_id) {
      throw new Error("Missing required fields: name, registration_number, tax_id");
    }
    if(!branchFields.email || !branchFields.phone) {
      throw new Error("Missing required branch fields: email, phone");
    }
    
    // Check if entity with same registration number exists
    const existingOrg = await Entity.findOne({ registration_number });
    if (existingOrg) {
      throw new Error("Entity with this registration number already exists");
    }
    //check if branch with same email exists
    const existingBranch = await Branch.findOne({ email: branchFields.email });
    if (existingBranch) {
      throw new Error("Branch with this email already exists");
    }

    // Create entity
    const entity = await Entity.create({
      name,
      registration_number,
      tax_id,
      created_by: userId,
      updated_by: userId,
    });

    // Create headquarters branch
    const hq = await Branch.create({
      entity_id: entity.id,
      name: branchFields.branch_name || "Head Quarters",
      is_headquarters: true,
      email: branchFields.email,
      phone: branchFields.phone,
      website: branchFields.website,
      address: branchFields.address,
      city: branchFields.city,
      state: branchFields.state,
      country: branchFields.country,
      zip_code: branchFields.zip_code,
      currency: branchFields.currency || "GHS",
      created_by: userId,
      updated_by: userId,
    });

    // ========== ADD ENTITY AND BRANCH TO USER'S ENTITIES ==========
    // Find the user
    const user = await User.findOne({ id: userId });
    if (user) {
      // Check if entity already exists in user's entities
      const orgExists = user.entities.some(e => e.entity_id === entity.id);
      
      if (!orgExists) {
        // Add the entity and branch to user's entities
        user.entities.push({
          entity_id: entity.id,
          branch_id: hq.id,
          is_primary: user.entities.length === 0, // Make primary if first entity
        });

        // If this is the user's first entity, set as primary
        if (user.entities.length === 1) {
          user.primary_entity_id = entity.id;
          user.primary_branch_id = hq.id;
        }

        user.updated_by = userId;
        await user.save();

        // Log activity for entity assignment
        await logActivity({
          user_id: userId,
          user_name: userInfo.name || "System",
          user_role: userInfo.role || "admin",
          action: ActivityActions.ENTITY_ASSIGNED || "entity_assigned",
          resource: "User",
          resource_id: user.id,
          description: `Entity ${entity.name} and branch ${hq.name} assigned to user ${user.name}`,
          metadata: {
            user_id: user.id,
            user_name: user.name,
            entity_id: entity.id,
            entity_name: entity.name,
            branch_id: hq.id,
            branch_name: hq.name,
            assigned_by: userId,
          },
        });
      }
    }

    // Log activity for entity creation
    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.ENTITY_CREATED,
      resource: "Entity",
      resource_id: entity.id,
      description: `Created entity: ${entity.name} with headquarters branch`,
      metadata: { 
        entity_id: entity.id, 
        branch_id: hq.id,
        branch_name: hq.name,
      },
    });

    return {
      ...entity.toSafeObject(),
      branches: [hq.toSafeObject()],
    };
  } catch (error) {
    console.error('Error creating entity:', error);
    throw error;
  }
}

  /**
   * Create a new branch for an existing entity
   */
  static async createBranch(parentId, payload, userId, userInfo = {}) {
    // Check if entity exists
    const org = await Entity.findOne({ id: parentId });
    if (!org) {
      throw new Error("Entity not found");
    }

    // Check if branch with same email exists
    const existingBranch = await Branch.findOne({ email: payload.email });
    if (existingBranch) {
      throw new Error("Branch with this email already exists");
    }

    const branch = await Branch.create({
      ...payload,
      entity_id: parentId,
      is_headquarters: false,
      created_by: userId,
      updated_by: userId,
    });

    // Log activity
    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.BRANCH_CREATED,
      resource: "Branch",
      resource_id: branch.id,
      description: `Created branch: ${branch.name} for entity: ${org.name}`,
      metadata: { entity_id: parentId, branch_id: branch.id },
    });

    return branch.toSafeObject();
  }

  /**
   * Get all entitys with their branches (grouped)
   */
  static async listEntitiesGrouped(filter = {}, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    // Get entitys with pagination
    const [orgs, totalCount] = await Promise.all([
      Entity.find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Entity.countDocuments(filter),
    ]);

    if (orgs.length === 0) {
      return {
        results: [],
        pagination: {
          count: 0,
          total_pages: 0,
          current_page: page,
          limit: limit,
        },
      };
    }

    const orgIds = orgs.map((o) => o.id);

    // Get all branches for these entitys
    const branches = await Branch.find({ entity_id: { $in: orgIds } }).lean();

    // Group branches by entity
    const branchesByOrg = branches.reduce((acc, b) => {
      if (!acc[b.entity_id]) acc[b.entity_id] = [];
      acc[b.entity_id].push(b);
      return acc;
    }, {});

    const results = orgs.map((org) => ({
      ...org,
      branches: branchesByOrg[org.id] || [],
    }));

    const totalPages = Math.ceil(totalCount / limit);

    return {
      results,
      pagination: {
        count: totalCount,
        total_pages: totalPages,
        current_page: page,
        limit: limit,
        has_next: page < totalPages,
        has_previous: page > 1,
      },
    };
  }

  /**
   * Get a single entity (entity or branch) by ID
   */
  static async getEntityById(id) {
    // Try entity first
    const org = await Entity.findOne({ id }).lean();
    if (org) {
      const branches = await Branch.find({ entity_id: org.id }).lean();
      return {
        type: "entity",
        data: org,
        branches: branches,
      };
    }

    // Try branch
    const branch = await Branch.findOne({ id }).lean();
    if (branch) {
      // Get parent entity info
      const parentOrg = await Entity.findOne({ id: branch.entity_id }).lean();
      return {
        type: "branch",
        data: branch,
        parent_entity: parentOrg,
      };
    }

    return null;
  }

  /**
   * Update entity
   */
  static async updateEntity(id, payload, userId, userInfo = {}) {
    const entity = await Entity.findOne({ id });
    if (!entity) {
      throw new Error("Entity not found");
    }
    console.log('Payload:', payload);
    console.log('Metadata:', payload.metadata);

    const updated = await Entity.findOneAndUpdate(
      { id },
      { ...payload, updated_by: userId },
      { new: true, runValidators: true }
    );
      console.log('Update result:', updated);

    // Log activity
    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.ENTITY_UPDATED,
      resource: "Entity",
      resource_id: id,
      description: `Updated entity: ${entity.name}`,
      metadata: { changes: payload },
    });

    return updated.toSafeObject();
  }

  /**
   * Update branch
   */
  static async updateBranch(id, payload, userId, userInfo = {}) {
    const branch = await Branch.findOne({ id });
    if (!branch) {
      throw new Error("Branch not found");
    }

    // Prevent changing headquarters flag if it's the HQ
    if (branch.is_headquarters && payload.is_headquarters === false) {
      throw new Error("Cannot change headquarters flag. Delete the entity instead.");
    }

    const updated = await Branch.findOneAndUpdate(
      { id },
      { ...payload, updated_by: userId },
      { new: true, runValidators: true }
    );

    // Log activity
    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.BRANCH_UPDATED,
      resource: "Branch",
      resource_id: id,
      description: `Updated branch: ${branch.name}`,
      metadata: { changes: payload },
    });

    return updated.toSafeObject();
  }

  /**
   * Delete entity (cascades to branches)
   */
  static async deleteEntity(id, userId, userInfo = {}) {
    const entity = await Entity.findOne({ id });
    if (!entity) {
      throw new Error("Entity not found");
    }

    // Delete all branches
    await Branch.deleteMany({ entity_id: id });

    // Delete entity
    const result = await Entity.deleteOne({ id });

    // Log activity
    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.ENTITY_DELETED,
      resource: "Entity",
      resource_id: id,
      description: `Deleted entity: ${entity.name} with all branches`,
      metadata: { entity_name: entity.name },
    });

    return result.deletedCount > 0;
  }

  /**
   * Delete branch (prevent deletion of headquarters)
   */
  static async deleteBranch(id, userId, userInfo = {}) {
    const branch = await Branch.findOne({ id });
    if (!branch) {
      throw new Error("Branch not found");
    }

    if (branch.is_headquarters) {
      throw new Error("Cannot delete headquarters branch. Delete the entity instead.");
    }

    const result = await Branch.deleteOne({ id });

    // Log activity
    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.BRANCH_DELETED,
      resource: "Branch",
      resource_id: id,
      description: `Deleted branch: ${branch.name}`,
      metadata: { branch_name: branch.name, entity_id: branch.entity_id },
    });

    return result.deletedCount > 0;
  }

  /**
   * Toggle entity status
   */
  static async toggleEntityStatus(id, userId, userInfo = {}) {
    const entity = await Entity.findOne({ id });
    if (!entity) {
      throw new Error("Entity not found");
    }

    const updated = await Entity.findOneAndUpdate(
      { id },
      { is_active: !entity.is_active, updated_by: userId },
      { new: true }
    );

    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.ENTITY_UPDATED,
      resource: "Entity",
      resource_id: id,
      description: `${entity.is_active ? 'Deactivated' : 'Activated'} entity: ${entity.name}`,
      metadata: { new_status: updated.is_active },
    });

    return updated.toSafeObject();
  }

  /**
   * Toggle branch status
   */
  static async toggleBranchStatus(id, userId, userInfo = {}) {
    const branch = await Branch.findOne({ id });
    if (!branch) {
      throw new Error("Branch not found");
    }

    const updated = await Branch.findOneAndUpdate(
      { id },
      { is_active: !branch.is_active, updated_by: userId },
      { new: true }
    );

    await logActivity({
      user_id: userId,
      user_name: userInfo.name || "System",
      user_role: userInfo.role || "admin",
      action: ActivityActions.BRANCH_UPDATED,
      resource: "Branch",
      resource_id: id,
      description: `${branch.is_active ? 'Deactivated' : 'Activated'} branch: ${branch.name}`,
      metadata: { new_status: updated.is_active },
    });

    return updated.toSafeObject();
  }

  /**
   * Get all branches for an entity
   */
  static async getEntityBranches(entityId, filter = {}) {
    const entity = await Entity.findOne({ id: entityId });
    if (!entity) {
      throw new Error("Entity not found");
    }

    const branches = await Branch.find({
      entity_id: entityId,
      ...filter,
    }).sort({ is_headquarters: -1, created_at: 1 });

    return branches.map((b) => b.toSafeObject());
  }

  /**
   * Search entitys and branches
   */
  static async search(query, page = 1, limit = 10) {
    const searchRegex = new RegExp(query, "i");
    const skip = (page - 1) * limit;

    const [entitys, branches] = await Promise.all([
      Entity.find({
        $or: [{ name: searchRegex }, { registration_number: searchRegex }],
      })
        .skip(skip)
        .limit(limit)
        .lean(),
      Branch.find({
        $or: [{ name: searchRegex }, { email: searchRegex }, { city: searchRegex }],
      })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      entitys,
      branches,
      total: entitys.length + branches.length,
    };
  }
}

module.exports = EntityService;