// controllers/UserController.js
const UserService = require("../services/User");
const { User } = require("../models/User");
const { ApiResponse, ErrorResponse } = require("../utils/response");
const Pagination = require("../utils/pagination");

class UserController {
  /**
   * GET /api/users
   * Get all users with pagination and filtering
   */
  getUsers = async (req, res) => {
    try {
      const { page = 1, limit = 10, search, role, is_active, entity_id, branch_id } = req.query;

      const result = await UserService.getUsers(
        { search, role, is_active, entity_id, branch_id },
        parseInt(page),
        parseInt(limit),
      );

      const baseUrl = `${req.protocol}://${req.get("host")}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.users,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query,
      );

      const response = new ApiResponse(
        result.users,
        "Users retrieved successfully",
        pagination,
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/users/:id
   * Get user by ID
   */
  getUser = async (req, res) => {
    try {
      const { id } = req.params;
      const user = await UserService.getUserById(id);

      const response = new ApiResponse(user, "User retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/users/me
   * Get current user
   */
  getCurrentUser = async (req, res) => {
    try {
      if (!req.user) {
        throw new Error("UNAUTHORIZED");
      }

      const user = await UserService.getUserById(req.user.id);
      const response = new ApiResponse(user, "Current user retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/users
   * Create a new user with entity/branch assignments
   */
  createUser = async (req, res) => {
    try {
      const userData = req.body;
      const user = await UserService.createUser(userData, req);

      const response = new ApiResponse(user, "User created successfully");
      return res.status(201).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PUT /api/users/:id
   * Update user
   */
  updateUser = async (req, res) => {
    try {
      const { id } = req.params;
      const updateData = req.body;

      const user = await UserService.updateUser(id, updateData, req);

      const response = new ApiResponse(user, "User updated successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/users/:id/active
   * Toggle user active status
   */
  toggleUserActive = async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;

      if (is_active === undefined) {
        throw { message: "MISSING_ACTIVE_STATUS", status: 400 };
      }

      const user = await UserService.toggleUserActive(id, is_active, req);

      const message = is_active
        ? "User activated successfully"
        : "User deactivated successfully";
      const response = new ApiResponse(user, message);
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/users/:id/password
   * Update user password (admin only)
   */
  updateUserPassword = async (req, res) => {
    try {
      const { id } = req.params;
      const { new_password, confirm_password } = req.body;

      if (!new_password || !confirm_password) {
        throw { message: "MISSING_FIELDS", status: 400 };
      }

      const result = await UserService.updateUserPassword(
        id,
        new_password,
        confirm_password,
        req,
      );

      const response = new ApiResponse(null, result.message);
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/users/me/password
   * Change own password
   */
  changeMyPassword = async (req, res) => {
    try {
      if (!req.user) {
        throw { message: "UNAUTHORIZED", status: 401 };
      }

      const { current_password, new_password, confirm_password } = req.body;

      if (!current_password || !new_password || !confirm_password) {
        throw { message: "MISSING_PASSWORD_FIELDS", status: 400 };
      }

      // Verify current password
      const user = await User.findOne({ id: req.user.id }).select("+password");
      if (!user) {
        throw { message: "USER_NOT_FOUND", status: 404 };
      }

      const isMatch = await user.comparePassword(current_password);
      if (!isMatch) {
        throw { message: "INVALID_CURRENT_PASSWORD", status: 401 };
      }

      if (new_password !== confirm_password) {
        throw { message: "PASSWORD_MISMATCH", status: 400 };
      }

      if (new_password.length < 8) {
        throw { message: "PASSWORD_TOO_SHORT", status: 400 };
      }

      user.password = new_password;
      await user.save();

      const response = new ApiResponse(null, "Password updated successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/users/:id
   * Soft delete user (deactivate)
   */
  deleteUser = async (req, res) => {
    try {
      const { id } = req.params;
      const result = await UserService.deleteUser(id, req);

      const response = new ApiResponse(result.user, result.message);
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/users/:id/permanent
   * Permanently delete user
   */
  permanentDeleteUser = async (req, res) => {
    try {
      const { id } = req.params;
      const result = await UserService.permanentlyDeleteUser(id, req);

      const response = new ApiResponse(null, result.message);
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  // ==================== ENTITY ASSIGNMENT ====================

  /**
   * POST /api/users/:id/entities
   * Assign entity to user (auto-assigns all branches)
   */
  assignEntityToUser = async (req, res) => {
    try {
      const { id } = req.params;
      const { entity_id, role = "viewer" } = req.body;

      if (!entity_id) {
        throw { message: "ENTITY_ID_REQUIRED", status: 400 };
      }

      const result = await UserService.assignEntityToUser(
        id,
        entity_id,
        role,
        req,
      );

      const response = new ApiResponse(
        result,
        `Entity assigned with ${result.branch_count} branches`
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/users/:id/branches
   * Assign specific branch(es) to user
   */
  assignBranchToUser = async (req, res) => {
    try {
      const { id } = req.params;
      const { branch_id, role = "viewer" } = req.body;

      if (!branch_id) {
        throw { message: "BRANCH_ID_REQUIRED", status: 400 };
      }

      const result = await UserService.assignBranchToUser(
        id,
        branch_id,
        role,
        req,
      );

      const response = new ApiResponse(
        result,
        `${result.branch_count} branch(es) assigned successfully`
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/users/:id/entities/:entityId
   * Remove entity (entity or branch) from user
   */
  removeEntityFromUser = async (req, res) => {
    try {
      const { id, entityId } = req.params;

      const user = await UserService.removeEntityFromUser(id, entityId, req);

      const response = new ApiResponse(user, "Entity removed successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/users/:id/entities/:entityId/primary
   * Set primary entity
   */
  setPrimaryEntity = async (req, res) => {
    try {
      const { id, entityId } = req.params;

      // Get user and update primary entity
      const user = await User.findOne({ id });
      if (!user) {
        throw { message: "USER_NOT_FOUND", status: 404 };
      }

      // Check if entity exists in user's entities
      const entityExists = user.entities.some(
        e => e.entity_id === entityId || e.branch_id === entityId
      );
      if (!entityExists) {
        throw { message: "ENTITY_NOT_FOUND_IN_USER", status: 404 };
      }

      // Update primary
      user.entities.forEach(e => {
        e.is_primary = (e.entity_id === entityId || e.branch_id === entityId);
      });
      
      const primaryEntity = user.entities.find(
        e => e.entity_id === entityId || e.branch_id === entityId
      );
      
      if (primaryEntity) {
        user.primary_entity_id = primaryEntity.entity_id;
        user.primary_branch_id = primaryEntity.branch_id;
      }

      user.updated_by = req.user?.id || null;
      await user.save();

      const response = new ApiResponse(
        UserService.sanitizeUser(user),
        "Primary entity updated successfully"
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/users/:id/entities
   * Get user's entities with details
   */
  getUserEntities = async (req, res) => {
    try {
      const { id } = req.params;

      const result = await UserService.getUserEntities(id);

      const response = new ApiResponse(result, "User entities retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  // ==================== CURRENT USER ROUTES ====================

  /**
   * GET /api/users/me/entities
   * Get current user's entities
   */
  getMyEntities = async (req, res) => {
    try {
      if (!req.user) {
        throw { message: "UNAUTHORIZED", status: 401 };
      }

      const result = await UserService.getUserEntities(req.user.id);

      const response = new ApiResponse(result, "Your entities retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/users/me/permissions
   * Get current user's permissions
   */
  getMyPermissions = async (req, res) => {
    try {
      if (!req.user) {
        throw { message: "UNAUTHORIZED", status: 401 };
      }

      const user = await UserService.getUserById(req.user.id);

      const permissionsArray = user.permissions
        ? Object.keys(user.permissions).filter(key => user.permissions[key])
        : [];

      const response = new ApiResponse(
        {
          role: user.role,
          permissions: user.permissions || {},
          permissions_array: permissionsArray,
          entities: user.entities.map(e => ({
            entity_id: e.entity_id,
            branch_id: e.branch_id,
            role: e.role,
            is_primary: e.is_primary,
            permissions: e.permissions || {},
          })),
        },
        "User permissions retrieved successfully"
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  // ==================== ERROR HANDLER ====================

  /**
   * Handle errors
   */
  handleError(error, res) {
    console.error("User Controller Error:", error);

    const errorMap = {
      MISSING_REQUIRED_FIELDS: {
        status: 400,
        message: "First name, last name, email, and password are required",
      },
      PASSWORD_MISMATCH: { status: 400, message: "Passwords do not match" },
      PASSWORD_TOO_SHORT: {
        status: 400,
        message: "Password must be at least 8 characters long",
      },
      EMAIL_ALREADY_EXISTS: {
        status: 409,
        message: "Email already registered",
      },
      USER_NOT_FOUND: { status: 404, message: "User not found" },
      INVALID_ROLE: { status: 400, message: "Invalid role specified" },
      INSUFFICIENT_PRIVILEGE: {
        status: 403,
        message: "You cannot assign roles or permissions that exceed your own authority",
      },
      MISSING_ACTIVE_STATUS: {
        status: 400,
        message: "Active status (is_active) is required",
      },
      CANNOT_DELETE_SELF: {
        status: 403,
        message: "You cannot delete your own account",
      },
      CANNOT_DEACTIVATE_SELF: {
        status: 403,
        message: "You cannot deactivate your own account",
      },
      ENTITY_ID_REQUIRED: {
        status: 400,
        message: "Entity ID is required",
      },
      BRANCH_ID_REQUIRED: {
        status: 400,
        message: "Branch ID is required",
      },
      ENTITY_NOT_FOUND: {
        status: 404,
        message: "Entity not found",
      },
      ENTITY_HAS_NO_BRANCHES: {
        status: 400,
        message: "Entity has no branches to assign",
      },
      ALL_BRANCHES_ALREADY_ASSIGNED: {
        status: 409,
        message: "All branches are already assigned to this user",
      },
      NO_BRANCHES_ADDED: {
        status: 400,
        message: "No valid branches were added",
      },
      NO_VALID_ENTITIES_FOUND: {
        status: 400,
        message: "No valid entities found to assign",
      },
      ENTITY_NOT_FOUND_IN_USER: {
        status: 404,
        message: "Entity not found in user's assignments",
      },
      ENTITY_ALREADY_ASSIGNED: {
        status: 409,
        message: "Entity is already assigned to this user",
      },
      MISSING_FIELDS: {
        status: 400,
        message: "New password and confirm password are required",
      },
      MISSING_PASSWORD_FIELDS: {
        status: 400,
        message: "Current password, new password, and confirm password are required",
      },
      INVALID_CURRENT_PASSWORD: {
        status: 401,
        message: "Current password is incorrect",
      },
      UNAUTHORIZED: { status: 401, message: "Authentication required" },
      FORBIDDEN: {
        status: 403,
        message: "You do not have permission to perform this action",
      },
      DATABASE_ERROR: { status: 500, message: "Database operation failed" },
    };

    // Handle mongoose validation errors
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((err) => err.message);
      const errorResponse = new ErrorResponse(
        "Validation error: " + messages.join(", ")
      );
      return res.status(400).json(errorResponse);
    }

    // Handle duplicate key errors (MongoDB)
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      const errorResponse = new ErrorResponse(
        `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`
      );
      return res.status(409).json(errorResponse);
    }

    const errorConfig = errorMap[error.message] || {
      status: error.status || 500,
      message: error.message || "Internal server error",
    };

    const errorResponse = new ErrorResponse(errorConfig.message);
    return res.status(errorConfig.status).json(errorResponse);
  }
}

module.exports = new UserController();