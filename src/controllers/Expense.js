// controllers/ExpenseController.js
const ExpenseService = require('../services/Expense');
const { getCurrentEntity } = require('../middleware/auth');
const { ApiResponse, ErrorResponse } = require('../utils/response');
const Pagination = require('../utils/pagination');

class ExpenseController {
  /**
   * GET /api/expenses
   * Get all expenses with pagination and filters
   */
  getExpenses = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const {
        branch_id,
        search,
        category,
        status,
        payment_method,
        vendor,
        start_date,
        end_date,
        page = 1,
        limit = 10,
        sort_by = 'created_at',
        sort_order = 'desc',
      } = req.query;

      const filters = {
        entity_id: entityId, // From header
        branch_id, // Optional - if not provided, returns all branches
        search,
        category,
        status,
        payment_method,
        vendor,
        start_date,
        end_date,
      };

      const pagination = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort_by,
        sort_order,
      };

      const result = await ExpenseService.getExpenses(filters, pagination);

      const baseUrl = `${req.protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
      const paginationLinks = Pagination.generatePaginationResponse(
        result.expenses,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query
      );

      const response = new ApiResponse(
        result.expenses,
        "Expenses retrieved successfully",
        paginationLinks
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/expenses/:id
   * Get expense by ID
   */
  getExpenseById = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const expense = await ExpenseService.getExpenseById(id, entityId);

      const response = new ApiResponse(expense, "Expense retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/expenses
   * Create a new expense
   * Frontend sends: X-Entity header + { branch_id, title, amount, category, ... }
   */
  createExpense = async (req, res) => {
    try {
      const { body, user } = req;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      // Validate branch_id is provided
      if (!body.branch_id) {
        throw new Error('BRANCH_ID_REQUIRED');
      }

      const expense = await ExpenseService.createExpense({
        ...body,
        entity_id: entityId // Add entity_id from header
      }, user);

      const response = new ApiResponse(expense, "Expense created successfully");
      return res.status(201).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PUT /api/expenses/:id
   * Update expense
   */
  updateExpense = async (req, res) => {
    try {
      const { id } = req.params;
      const { body, user } = req;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const expense = await ExpenseService.updateExpense(id, body, user, entityId);

      const response = new ApiResponse(expense, "Expense updated successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/expenses/:id/pay
   * Mark expense as paid
   */
  markExpenseAsPaid = async (req, res) => {
    try {
      const { id } = req.params;
      const { user } = req;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const expense = await ExpenseService.markExpenseAsPaid(id, user, entityId);

      const response = new ApiResponse(expense, "Expense marked as paid successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/expenses/:id
   * Delete expense (only pending)
   */
  deleteExpense = async (req, res) => {
    try {
      const { id } = req.params;
      const { user } = req;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const result = await ExpenseService.deleteExpense(id, user, entityId);

      const response = new ApiResponse(null, result.message || "Expense deleted successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/expenses/stats
   * Get expense statistics
   */
  getExpenseStats = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { branch_id, start_date, end_date } = req.query;

      const filters = {
        entity_id: entityId,
        branch_id,
        start_date,
        end_date,
      };

      const stats = await ExpenseService.getExpenseStats(filters);

      const response = new ApiResponse(stats, "Expense statistics retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/expenses/stats/categories
   * Get expense category breakdown
   */
  getExpenseCategoryBreakdown = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { branch_id, start_date, end_date } = req.query;

      const filters = {
        entity_id: entityId,
        branch_id,
        start_date,
        end_date,
      };

      const breakdown = await ExpenseService.getExpenseCategoryBreakdown(filters);

      const response = new ApiResponse(breakdown, "Expense category breakdown retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/expenses/stats/status
   * Get expense status breakdown
   */
  getExpenseStatusBreakdown = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { branch_id, start_date, end_date } = req.query;

      const filters = {
        entity_id: entityId,
        branch_id,
        start_date,
        end_date,
      };

      const breakdown = await ExpenseService.getExpenseStatusBreakdown(filters);

      const response = new ApiResponse(breakdown, "Expense status breakdown retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/expenses/options
   * Get expense options (categories, statuses, payment methods)
   */
  getExpenseOptions = async (req, res) => {
    try {
      const options = await ExpenseService.getExpenseOptions();

      const response = new ApiResponse(options, "Expense options retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * Handle errors
   */
  handleError(error, res) {
    console.error('Expense Controller Error:', error);

    const errorMap = {
      'ENTITY_ID_REQUIRED': { status: 400, message: 'Entity ID is required. Please provide X-Entity header' },
      'BRANCH_ID_REQUIRED': { status: 400, message: 'Branch ID is required' },
      'TITLE_REQUIRED': { status: 400, message: 'Title is required' },
      'AMOUNT_REQUIRED': { status: 400, message: 'Amount is required and must be greater than 0' },
      'CATEGORY_REQUIRED': { status: 400, message: 'Category is required' },
      'EXPENSE_NOT_FOUND': { status: 404, message: 'Expense not found' },
      'EXPENSE_NOT_EDITABLE': { status: 400, message: 'Expense cannot be edited in its current status' },
      'EXPENSE_NOT_PAYABLE': { status: 400, message: 'Expense cannot be marked as paid in its current status' },
      'EXPENSE_NOT_DELETABLE': { status: 400, message: 'Expense cannot be deleted in its current status' },
      'INVALID_STATUS_TRANSITION': { status: 400, message: 'Invalid status transition. Only pending -> paid is allowed' },
    };

    // Check for MongoDB validation error
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      const errorResponse = new ErrorResponse('Validation error: ' + messages.join(', '));
      return res.status(400).json(errorResponse);
    }

    // Check for MongoDB duplicate key error
    if (error.code === 11000) {
      const errorResponse = new ErrorResponse('Duplicate entry detected');
      return res.status(409).json(errorResponse);
    }

    const errorConfig = errorMap[error.message] || {
      status: error.status || 500,
      message: error.message || 'Internal server error'
    };

    const errorResponse = new ErrorResponse(errorConfig.message);
    return res.status(errorConfig.status).json(errorResponse);
  }
}

module.exports = new ExpenseController();