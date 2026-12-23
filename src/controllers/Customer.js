// controllers/customerController.js
const CustomerService = require('../services/Customer');
const { ApiResponse, ErrorResponse } = require('../utils/response');
const Pagination = require('../utils/pagination'); // Your pagination utility
const { getCurrentEntity } = require('../middleware/auth');

class CustomerController {
  /**
   * GET /api/customers
   * Get all customers with pagination
   */
  getCustomers = async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 10, 
        search, 
        email,
        phone,
        is_active,
        min_balance,
        max_balance,
      } = req.query;

      const result = await CustomerService.getCustomers(
        { search, email, phone, is_active, min_balance, max_balance },
        parseInt(page),
        parseInt(limit)
      );

      // Generate pagination links
      const baseUrl = `${req.protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.customers,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query
      );

      const response = new ApiResponse(
        result.customers,
        "Customers retrieved successfully",
        pagination
      );
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/customers/:id
   * Get customer by ID
   */
  getCustomer = async (req, res) => {
    try {
      const { id } = req.params;
      const customer = await CustomerService.getCustomerById(id);

      const response = new ApiResponse(customer, "Customer retrieved successfully");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getWalletBalances = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const customerIds = String(req.query.customer_ids || '').split(',').filter(Boolean);
      const balances = await CustomerService.getWalletBalances(entityId, customerIds);
      return res.json(new ApiResponse(balances, 'Customer wallet balances retrieved successfully'));
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getCustomerWallet = async (req, res) => {
    try {
      const wallet = await CustomerService.getWallet(
        getCurrentEntity(req),
        req.params.id,
        Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50)),
      );
      return res.json(new ApiResponse(wallet, 'Customer wallet retrieved successfully'));
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  fundCustomerWallet = async (req, res) => {
    try {
      const result = await CustomerService.fundWallet(
        getCurrentEntity(req),
        req.params.id,
        req.body,
        req.user,
      );
      return res.status(201).json(new ApiResponse(result, 'Customer wallet funded successfully'));
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/customers/email/:email
   * Get customer by email
   */
  getCustomerByEmail = async (req, res) => {
    try {
      const { email } = req.params;
      const customer = await CustomerService.getCustomerByEmail(email);

      const response = new ApiResponse(customer, "Customer retrieved successfully");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/customers/stats
   * Get customer statistics
   */
  getCustomerStats = async (req, res) => {
    try {
      const stats = await CustomerService.getCustomerStats();

      const response = new ApiResponse(stats, "Customer statistics retrieved successfully");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/customers/search
   * Search customers
   */
  searchCustomers = async (req, res) => {
    try {
      const { q, limit = 10 } = req.query;

      if (!q) {
        const error = new Error('SEARCH_TERM_REQUIRED');
        error.status = 400;
        throw error;
      }

      const customers = await CustomerService.searchCustomers(q, parseInt(limit));

      const response = new ApiResponse({ customers }, "Customers searched successfully");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/customers
   * Create a new customer
   */
  createCustomer = async (req, res) => {
    try {
      const customerData = req.body;
      const customer = await CustomerService.createCustomer(customerData, req);

      const response = new ApiResponse(customer, "Customer created successfully");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/customers/bulk
   * Bulk create customers
   */
  bulkCreateCustomers = async (req, res) => {
    try {
      const { customers } = req.body;

      if (!customers || !Array.isArray(customers) || customers.length === 0) {
        const error = new Error('CUSTOMERS_ARRAY_REQUIRED');
        error.status = 400;
        throw error;
      }

      const result = await CustomerService.bulkCreateCustomers(customers, req);

      const response = new ApiResponse(result, "Bulk customer creation completed");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PUT /api/customers/:id
   * Update customer
   */
  updateCustomer = async (req, res) => {
    try {
      const { id } = req.params;
      const updateData = req.body;
      const customer = await CustomerService.updateCustomer(id, updateData, req);

      const response = new ApiResponse(customer, "Customer updated successfully");
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/customers/:id/active
   * Toggle customer active status
   */
  toggleCustomerActive = async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;

      if (is_active === undefined) {
        const error = new Error('MISSING_ACTIVE_STATUS');
        error.status = 400;
        throw error;
      }

      const customer = await CustomerService.toggleCustomerActive(id, is_active, req);

      const message = is_active ? "Customer activated successfully" : "Customer deactivated successfully";
      const response = new ApiResponse(customer, message);
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/customers/:id
   * Delete customer (soft delete if has invoices)
   */
  deleteCustomer = async (req, res) => {
    try {
      const { id } = req.params;
      const result = await CustomerService.deleteCustomer(id, req);

      const response = new ApiResponse(
        result.soft_delete ? { customer: result.customer } : null,
        result.message
      );
      return res.json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * Handle errors
   */
  handleError(error, res) {
    console.error('Customer Controller Error:', error);

    const errorMap = {
      'NAME_REQUIRED': { status: 400, message: 'Customer name is required' },
      'EMAIL_ALREADY_EXISTS': { status: 409, message: 'Email already exists' },
      'PHONE_ALREADY_EXISTS': { status: 409, message: 'Phone number already exists' },
      'CUSTOMER_NOT_FOUND': { status: 404, message: 'Customer not found' },
      'MISSING_ACTIVE_STATUS': { status: 400, message: 'Active status (is_active) is required' },
      'CUSTOMERS_ARRAY_REQUIRED': { status: 400, message: 'Customers array is required for bulk creation' },
      'SEARCH_TERM_REQUIRED': { status: 400, message: 'Search term is required' },
      'INVALID_WALLET_AMOUNT': { status: 400, message: 'Fund amount must be greater than zero' },
      'INVALID_WALLET_METHOD': { status: 400, message: 'Wallet funding method must be Cash, MoMo, or Bank' },
      'ENTITY_ID_REQUIRED': { status: 400, message: 'An active organisation is required' },
      'WALLET_REQUIRES_SINGLE_ENTITY': { status: 400, message: 'Select one organisation to manage customer wallet funds' },
    };

    // Check for MongoDB duplicate key error
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      const errorResponse = new ErrorResponse(
        `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`
      );
      return res.status(409).json(errorResponse);
    }

    // Check for validation error
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      const errorResponse = new ErrorResponse('Validation error: ' + messages.join(', '));
      return res.status(400).json(errorResponse);
    }

    const errorConfig = errorMap[error.message] || {
      status: error.status || 500,
      message: error.message || 'Internal server error'
    };

    const errorResponse = new ErrorResponse(errorConfig.message);
    return res.status(errorConfig.status).json(errorResponse);
  }
}

module.exports = new CustomerController();