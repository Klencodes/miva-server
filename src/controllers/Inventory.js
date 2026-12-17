// controllers/InventoryController.js
const InventoryService = require("../services/Inventory");
const { getCurrentEntity } = require("../middleware/auth");
const { ApiResponse, ErrorResponse } = require("../utils/response");
const Pagination = require("../utils/pagination");

class InventoryController {
  /**
   * GET /api/inventory
   * Get all inventory items with pagination and filters
   */
  getItems = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const {
        page = 1,
        limit = 10,
        search,
        type,
        branch_id,
        min_quantity,
        max_quantity,
        min_price,
        max_price,
        stock_status,
        supplier,
        category,
      } = req.query;

      const filters = {
        branch_id,
        search,
        type,
        category,
        min_quantity: min_quantity ? parseInt(min_quantity) : undefined,
        max_quantity: max_quantity ? parseInt(max_quantity) : undefined,
        min_price: min_price ? parseFloat(min_price) : undefined,
        max_price: max_price ? parseFloat(max_price) : undefined,
        stock_status,
        supplier,
      };

      const result = await InventoryService.getItems(
        entityId,
        filters,
        parseInt(page),
        parseInt(limit),
      );

      const baseUrl = `${req.protocol}://${req.get("host")}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.items,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query,
      );
      const itemsWithStockStatus = result.items.map((item) => ({
        ...item,
        stock_status:
          item.quantity <= 0
            ? "out_of_stock"
            : item.quantity <= item.reorder_threshold
              ? "low_stock"
              : "in_stock",
      }));
      const response = new ApiResponse(
        itemsWithStockStatus,
        "Inventory items retrieved successfully",
        pagination,
      );
      return res.status(200).json(response);
    } catch (error) {
      console.error("Error in getItems:", error);
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/inventory/:id
   * Get inventory item by ID
   */
  getItem = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const item = await InventoryService.getItemById(entityId, id);

      const response = new ApiResponse(
        item,
        "Inventory item retrieved successfully",
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/inventory/part-number/:partNumber
   * Get inventory item by part number
   */
  getItemByPartNumber = async (req, res) => {
    try {
      const { partNumber } = req.params;
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const item = await InventoryService.getItemByPartNumber(
        entityId,
        partNumber,
      );

      const response = new ApiResponse(
        item,
        "Inventory item retrieved successfully",
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/inventory/low-stock
   * Get low stock items
   */
  getLowStockItems = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const { page = 1, limit = 10, branch_id } = req.query;

      const result = await InventoryService.getLowStockItems(
        entityId,
        branch_id,
        parseInt(page),
        parseInt(limit),
      );

      const baseUrl = `${req.protocol}://${req.get("host")}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.items,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query,
      );

      const response = new ApiResponse(
        result.items,
        "Low stock items retrieved successfully",
        pagination,
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/inventory/stats
   * Get inventory statistics
   */
  getInventoryStats = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const { branch_id } = req.query;

      const stats = await InventoryService.getInventoryStats(
        entityId,
        branch_id,
      );

      const response = new ApiResponse(
        stats,
        "Inventory statistics retrieved successfully",
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/inventory
   * Create a new inventory item
   */
  createItem = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const itemData = req.body;

      // Validate branch_id
      if (!itemData.branch_id) {
        throw new Error("BRANCH_ID_REQUIRED");
      }

      const item = await InventoryService.createItem(
        entityId,
        itemData,
        req.user,
      );

      const response = new ApiResponse(
        item,
        "Inventory item created successfully",
      );
      return res.status(201).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/inventory/bulk
   * Bulk create inventory items
   */
  bulkCreateItems = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const { items } = req.body;

      if (!items || !Array.isArray(items) || items.length === 0) {
        throw new Error("ITEMS_ARRAY_REQUIRED");
      }

      const result = await InventoryService.bulkCreateItems(
        entityId,
        items,
        req.user,
      );

      const response = new ApiResponse(
        result,
        "Bulk inventory creation completed",
      );
      return res.status(201).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PUT /api/inventory/:id
   * Update inventory item
   */
  updateItem = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const updateData = req.body;

      const item = await InventoryService.updateItem(
        entityId,
        id,
        updateData,
        req.user,
      );

      const response = new ApiResponse(
        item,
        "Inventory item updated successfully",
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/inventory/:id/stock
   * Adjust stock quantity
   */
  adjustStock = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const adjustmentData = req.body;

      if (adjustmentData.quantity === undefined) {
        throw new Error("QUANTITY_REQUIRED");
      }

      const item = await InventoryService.adjustStock(
        entityId,
        id,
        adjustmentData,
        req.user,
      );

      const response = new ApiResponse(item, "Stock adjusted successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/inventory/:id
   * Delete inventory item
   */
  deleteItem = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);

      if (!entityId) {
        throw new Error("ENTITY_ID_REQUIRED");
      }

      const result = await InventoryService.deleteItem(entityId, id, req.user);

      const response = new ApiResponse(null, result.message);
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * Handle errors
   */
  handleError(error, res) {
    console.error("Inventory Controller Error:", error);

    const errorMap = {
      ENTITY_ID_REQUIRED: {
        status: 400,
        message: "Entity ID is required. Please provide X-Entity header",
      },
      BRANCH_ID_REQUIRED: { status: 400, message: "Branch ID is required" },
      NAME_REQUIRED: { status: 400, message: "Item name is required" },
      PART_NUMBER_ALREADY_EXISTS: {
        status: 409,
        message: "Part number already exists",
      },
      INVENTORY_ITEM_NOT_FOUND: {
        status: 404,
        message: "Inventory item not found",
      },
      QUANTITY_REQUIRED: {
        status: 400,
        message: "Quantity is required for stock adjustment",
      },
      INSUFFICIENT_STOCK: {
        status: 400,
        message: "Insufficient stock for this operation",
      },
      PERMISSION_DENIED_STOCK_ADJUSTMENT: {
        status: 403,
        message: "You do not have permission to adjust stock",
      },
      PERMISSION_DENIED_PRICE_ADJUSTMENT: {
        status: 403,
        message: "You do not have permission to adjust inventory prices",
      },
      ITEMS_ARRAY_REQUIRED: {
        status: 400,
        message: "Items array is required for bulk creation",
      },
      INVALID_ITEM_DATA: { status: 400, message: "Invalid item data" },
    };

    // Check for MongoDB duplicate key error
    if (error.code === 11000) {
      const errorResponse = new ErrorResponse("Duplicate entry detected");
      return res.status(409).json(errorResponse);
    }

    // Check for validation error
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((err) => err.message);
      const errorResponse = new ErrorResponse(
        "Validation error: " + messages.join(", "),
      );
      return res.status(400).json(errorResponse);
    }

    const errorConfig = errorMap[error.message] || {
      status: error.status || 500,
      message: error.message || "Internal server error",
    };

    const errorResponse = new ErrorResponse(errorConfig.message);
    return res.status(errorConfig.status).json(errorResponse);
  }
}

module.exports = new InventoryController();
