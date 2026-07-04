// ==================== CONTROLLERS/ENTITY.CONTROLLER.JS ====================
const EntityService = require("../services/Entity");
const { ApiResponse, ErrorResponse } = require("../utils/response");
const Pagination = require("../utils/pagination");

class EntityController {
  /**
   * Create entity with headquarters branch
   * POST /api/entities
   */
  static async create(req, res) {
    try {
      const { body, user } = req;

      // Validate required fields
      if (!body.name) {
        return res.status(400).json(new ErrorResponse("Entity name is required"));
      }
      if (!body.email) {
        return res.status(400).json(new ErrorResponse("Branch email is required"));
      }

      const result = await EntityService.createEntity(
        body,
        user.id,
        { name: user.name, role: user.role }
      );

      return res.status(201).json(
        new ApiResponse(
          result,
          "Entity created successfully with headquarters branch"
        )
      );
    } catch (error) {
      console.error("Create entity error:", error);
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to create entity")
      );
    }
  }

  /**
   * Get all entities with their branches (grouped)
   * GET /api/entities
   */
  static async list(req, res) {
    try {
      const { page, limit, skip } = Pagination.getPaginationParams(req);
      const { search, is_active, ...filters } = req.query;

      // Build filter
      const filter = { ...filters };
      if (is_active !== undefined) {
        filter.is_active = is_active === "true";
      }
      if (search) {
        filter.name = { $regex: search, $options: "i" };
      }

      const { results, pagination } = await EntityService.listEntitiesGrouped(
        filter,
        page,
        limit
      );

      const baseUrl = `${req.protocol}://${req.get("host")}${req.baseUrl}${req.path}`;
      const paginationLinks = Pagination.generatePaginationResponse(
        results,
        pagination.count,
        page,
        limit,
        baseUrl,
        req.query
      );

      return res.status(200).json(
        new ApiResponse(
          results,
          "Entities retrieved successfully",
          paginationLinks
        )
      );
    } catch (error) {
      console.error("List entities error:", error);
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to retrieve entities")
      );
    }
  }

  /**
   * Get single entity or branch by ID
   * GET /api/entities/:id
   */
  static async getById(req, res) {
    try {
      const { id } = req.params;

      const entity = await EntityService.getEntityById(id);

      if (!entity) {
        return res.status(404).json(new ErrorResponse("Entity not found"));
      }

      return res.status(200).json(
        new ApiResponse(entity, "Entity retrieved successfully")
      );
    } catch (error) {
      console.error("Get entity error:", error);
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to retrieve entity")
      );
    }
  }

  /**
   * Update entity
   * PUT /api/entities/:id
   */
  static async update(req, res) {
    try {
      const { id } = req.params;
      const { body, user } = req;

      const updated = await EntityService.updateEntity(
        id,
        body,
        user.id,
        { name: user.name, role: user.role }
      );

      return res.status(200).json(
        new ApiResponse(updated, "Entity updated successfully")
      );
    } catch (error) {
      console.error("Update entity error:", error);
      if (error.message === "Entity not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to update entity")
      );
    }
  }

  /**
   * Delete entity (cascades to branches)
   * DELETE /api/entities/:id
   */
  static async delete(req, res) {
    try {
      const { id } = req.params;
      const { user } = req;

      const deleted = await EntityService.deleteEntity(
        id,
        user.id,
        { name: user.name, role: user.role }
      );

      if (!deleted) {
        return res.status(404).json(new ErrorResponse("Entity not found"));
      }

      return res.status(200).json(
        new ApiResponse(null, "Entity deleted successfully")
      );
    } catch (error) {
      console.error("Delete entity error:", error);
      if (error.message === "Entity not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to delete entity")
      );
    }
  }

  /**
   * Toggle entity status
   * PATCH /api/entities/:id/toggle-status
   */
  static async toggleStatus(req, res) {
    try {
      const { id } = req.params;
      const { user } = req;

      const updated = await EntityService.toggleEntityStatus(
        id,
        user.id,
        { name: user.name, role: user.role }
      );

      return res.status(200).json(
        new ApiResponse(
          updated,
          `Entity ${updated.is_active ? 'activated' : 'deactivated'} successfully`
        )
      );
    } catch (error) {
      console.error("Toggle entity status error:", error);
      if (error.message === "Entity not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to toggle entity status")
      );
    }
  }

  /**
   * Get branches for an entity
   * GET /api/entities/:id/branches
   */
  static async getBranches(req, res) {
    try {
      const { id } = req.params;
      const { is_active } = req.query;

      const filter = {};
      if (is_active !== undefined) {
        filter.is_active = is_active === "true";
      }

      const branches = await EntityService.getEntityBranches(id, filter);

      return res.status(200).json(
        new ApiResponse(branches, "Branches retrieved successfully")
      );
    } catch (error) {
      console.error("Get branches error:", error);
      if (error.message === "Entity not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to retrieve branches")
      );
    }
  }

  /**
   * Create branch
   * POST /api/entities/:id/branches
   */
  static async createBranch(req, res) {
    try {
      const { id } = req.params;
      const { body, user } = req;

      // Validate required fields
      if (!body.name) {
        return res.status(400).json(new ErrorResponse("Branch name is required"));
      }
      if (!body.email) {
        return res.status(400).json(new ErrorResponse("Branch email is required"));
      }

      const branch = await EntityService.createBranch(
        id,
        body,
        user.id,
        { name: user.name, role: user.role }
      );

      return res.status(201).json(
        new ApiResponse(branch, "Branch created successfully")
      );
    } catch (error) {
      console.error("Create branch error:", error);
      if (error.message === "Entity not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      if (error.message === "Branch with this email already exists") {
        return res.status(409).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to create branch")
      );
    }
  }

  /**
   * Update branch
   * PUT /api/branches/:id
   */
  static async updateBranch(req, res) {
    try {
      const { id } = req.params;
      const { body, user } = req;

      const updated = await EntityService.updateBranch(
        id,
        body,
        user.id,
        { name: user.name, role: user.role }
      );

      return res.status(200).json(
        new ApiResponse(updated, "Branch updated successfully")
      );
    } catch (error) {
      console.error("Update branch error:", error);
      if (error.message === "Branch not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      if (error.message.includes("Cannot change headquarters flag")) {
        return res.status(400).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to update branch")
      );
    }
  }

  /**
   * Delete branch
   * DELETE /api/branches/:id
   */
  static async deleteBranch(req, res) {
    try {
      const { id } = req.params;
      const { user } = req;

      const deleted = await EntityService.deleteBranch(
        id,
        user.id,
        { name: user.name, role: user.role }
      );

      if (!deleted) {
        return res.status(404).json(new ErrorResponse("Branch not found"));
      }

      return res.status(200).json(
        new ApiResponse(null, "Branch deleted successfully")
      );
    } catch (error) {
      console.error("Delete branch error:", error);
      if (error.message === "Branch not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      if (error.message.includes("Cannot delete headquarters branch")) {
        return res.status(400).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to delete branch")
      );
    }
  }

  /**
   * Toggle branch status
   * PATCH /api/branches/:id/toggle-status
   */
  static async toggleBranchStatus(req, res) {
    try {
      const { id } = req.params;
      const { user } = req;

      const updated = await EntityService.toggleBranchStatus(
        id,
        user.id,
        { name: user.name, role: user.role }
      );

      return res.status(200).json(
        new ApiResponse(
          updated,
          `Branch ${updated.is_active ? 'activated' : 'deactivated'} successfully`
        )
      );
    } catch (error) {
      console.error("Toggle branch status error:", error);
      if (error.message === "Branch not found") {
        return res.status(404).json(new ErrorResponse(error.message));
      }
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to toggle branch status")
      );
    }
  }

  /**
   * Search entities and branches
   * GET /api/entities/search
   */
  static async search(req, res) {
    try {
      const { q } = req.query;
      const { page, limit } = Pagination.getPaginationParams(req);

      if (!q || q.trim().length < 2) {
        return res.status(400).json(
          new ErrorResponse("Search query must be at least 2 characters")
        );
      }

      const results = await EntityService.search(q, page, limit);

      return res.status(200).json(
        new ApiResponse(results, "Search completed successfully")
      );
    } catch (error) {
      console.error("Search error:", error);
      return res.status(500).json(
        new ErrorResponse(error.message || "Failed to perform search")
      );
    }
  }
}

module.exports = EntityController;