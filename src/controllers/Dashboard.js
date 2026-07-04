// controllers/dashboardController.js
const DashboardService = require('../services/Dashboard');
const { getCurrentEntity } = require('../middleware/auth');
const { ApiResponse, ErrorResponse } = require('../utils/response');

class DashboardController {
  /**
   * GET /api/dashboard/stats
   * Get dashboard statistics
   * X-Entity header can be:
   *   - Specific entity ID: returns stats for that entity
   *   - 'ALL_ENTITIES': returns stats for all entities (admin only)
   */
  getDashboardStats = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { date_from, date_to, branch_id } = req.query;
      
      // Build filters object
      const filters = {};
      if (date_from) filters.date_from = date_from;
      if (date_to) filters.date_to = date_to;
      if (branch_id) filters.branch_id = branch_id;

      // Check if ALL_ENTITIES
      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      // Only admin can see ALL_ENTITIES
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const stats = await DashboardService.getDashboardStats(
        isAllEntities ? null : entityId,
        filters,
        req.user
      );
      
      const response = new ApiResponse(
        stats,
        "Dashboard statistics retrieved successfully"
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/dashboard/weekly-sales
   * Get weekly sales data
   */
  getWeeklySales = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { date_from, date_to, branch_id } = req.query;
      
      const filters = {};
      if (date_from) filters.date_from = date_from;
      if (date_to) filters.date_to = date_to;
      if (branch_id) filters.branch_id = branch_id;

      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const data = await DashboardService.getWeeklySales(
        isAllEntities ? null : entityId,
        filters
      );
      
      const response = new ApiResponse(data, "Weekly sales retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/dashboard/top-selling
   * Get top selling items
   */
  getTopSelling = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { limit = 5, date_from, date_to, branch_id } = req.query;
      
      const filters = {};
      if (date_from) filters.date_from = date_from;
      if (date_to) filters.date_to = date_to;
      if (branch_id) filters.branch_id = branch_id;

      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const data = await DashboardService.getTopSellingItems(
        isAllEntities ? null : entityId,
        parseInt(limit),
        filters
      );
      
      const response = new ApiResponse(data, "Top selling items retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/dashboard/inventory-by-type
   * Get inventory breakdown by type
   */
  getInventoryByType = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { branch_id } = req.query;
      
      const filters = {};
      if (branch_id) filters.branch_id = branch_id;

      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const data = await DashboardService.getInventoryByType(
        isAllEntities ? null : entityId,
        filters
      );
      
      const response = new ApiResponse(data, "Inventory by type retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/dashboard/low-stock
   * Get low stock count
   */
  getLowStock = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { branch_id } = req.query;
      
      const filters = {};
      if (branch_id) filters.branch_id = branch_id;

      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const data = await DashboardService.getLowStockCount(
        isAllEntities ? null : entityId,
        filters
      );
      
      const response = new ApiResponse(data, "Low stock count retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/dashboard/monthly-revenue
   * Get monthly revenue trend
   */
  getMonthlyRevenue = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { months = 12, date_from, date_to, branch_id } = req.query;
      
      const filters = {};
      if (date_from) filters.date_from = date_from;
      if (date_to) filters.date_to = date_to;
      if (branch_id) filters.branch_id = branch_id;

      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const data = await DashboardService.getMonthlyRevenue(
        isAllEntities ? null : entityId,
        parseInt(months),
        filters
      );
      
      const response = new ApiResponse(data, "Monthly revenue retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/dashboard/customer-stats
   * Get customer statistics
   */
  getCustomerStats = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { date_from, date_to, branch_id } = req.query;
      
      const filters = {};
      if (date_from) filters.date_from = date_from;
      if (date_to) filters.date_to = date_to;
      if (branch_id) filters.branch_id = branch_id;

      const isAllEntities = entityId === 'ALL_ENTITIES';
      const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
      
      if (isAllEntities && !isAdmin) {
        throw new Error('UNAUTHORIZED_ALL_ENTITIES');
      }

      const data = await DashboardService.getCustomerStats(
        isAllEntities ? null : entityId,
        filters
      );
      
      const response = new ApiResponse(data, "Customer statistics retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  handleError(error, res) {
    console.error('Dashboard Controller Error:', error);
    
    const errorMap = {
      'ENTITY_ID_REQUIRED': { status: 400, message: 'Entity ID is required' },
      'UNAUTHORIZED_ALL_ENTITIES': { 
        status: 403, 
        message: 'You do not have permission to view all entities' 
      },
    };
    
    const errorConfig = errorMap[error.message] || {
      status: error.status || 500,
      message: error.message || 'Internal server error'
    };
    
    const errorResponse = new ErrorResponse(errorConfig.message);
    return res.status(errorConfig.status).json(errorResponse);
  }
}

module.exports = new DashboardController();