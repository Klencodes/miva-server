// controllers/InvoiceController.js
const InvoiceService = require('../services/Invoice');
const { getCurrentEntity } = require('../middleware/auth');
const { ApiResponse, ErrorResponse } = require('../utils/response');
const Pagination = require('../utils/pagination');
const PDFDocument = require('pdfkit');

class InvoiceController {
  /**
   * GET /api/invoices
   * Get all invoices with pagination and filtering
   */
  getInvoices = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const {  page = 1,  limit = 10,  branch_id, search,  status,  payment_status, date_from,  date_to,  customer, 
        min_total, 
        max_total 
      } = req.query;

      const filters = { branch_id, search, status, payment_status, date_from, date_to, customer, min_total, max_total,
      };

      const result = await InvoiceService.getInvoices(
        entityId,
        filters,
        parseInt(page),
        parseInt(limit)
      );

      const baseUrl = `${req.protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.invoices,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query
      );

      const response = new ApiResponse(
        result.invoices,
        "Invoices retrieved successfully",
        pagination
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/:id
   * Get invoice by ID
   */
  getInvoice = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await InvoiceService.getInvoiceById(entityId, id);

      const response = new ApiResponse(invoice, "Invoice retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/number/:number
   * Get invoice by invoice number
   */
  getInvoiceByNumber = async (req, res) => {
    try {
      const { number } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await InvoiceService.getInvoiceByNumber(entityId, number);

      const response = new ApiResponse(invoice, "Invoice retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/invoices
   * Create a new invoice
   */
  createInvoice = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoiceData = req.body;

      // Validate branch_id
      if (!invoiceData.branch_id) {
        throw new Error('BRANCH_ID_REQUIRED');
      }

      const invoice = await InvoiceService.createInvoice(entityId, invoiceData, req.user);

      const response = new ApiResponse(invoice, "Invoice created successfully");
      return res.status(201).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PUT /api/invoices/:id
   * Update invoice
   */
  updateInvoice = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const updateData = req.body;

      const invoice = await InvoiceService.updateInvoice(entityId, id, updateData, req.user);

      const response = new ApiResponse(invoice, "Invoice updated successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/invoices/:id/payments
   * Add payment to invoice
   */
  addPayment = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const paymentData = req.body;

      const result = await InvoiceService.addPayment(entityId, id, paymentData, req.user);

      const response = new ApiResponse(result, "Payment added successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/invoices/:id/paid
   * Mark invoice as paid
   */
  markAsPaid = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await InvoiceService.markAsPaid(entityId, id, req.user);

      const response = new ApiResponse(invoice, "Invoice marked as paid successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * PATCH /api/invoices/:id/cancel
   * Cancel invoice
   */
  cancelInvoice = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await InvoiceService.cancelInvoice(entityId, id, req.user);

      const response = new ApiResponse(invoice, "Invoice cancelled successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * DELETE /api/invoices/:id
   * Delete invoice (only if proforma or cancelled)
   */
  deleteInvoice = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const result = await InvoiceService.deleteInvoice(entityId, id, req.user);

      const response = new ApiResponse(null, result.message);
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/stats
   * Get invoice statistics
   */
  getInvoiceStats = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { branch_id } = req.query;

      const stats = await InvoiceService.getInvoiceStats(entityId, branch_id);

      const response = new ApiResponse(stats, "Invoice statistics retrieved successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/overdue
   * Get overdue invoices
   */
  getOverdueInvoices = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { page = 1, limit = 10, branch_id } = req.query;

      const result = await InvoiceService.getInvoices(
        entityId,
        { branch_id, payment_status: 'overdue' },
        parseInt(page),
        parseInt(limit)
      );

      const baseUrl = `${req.protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.invoices,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query
      );

      const response = new ApiResponse(
        result.invoices,
        "Overdue invoices retrieved successfully",
        pagination
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/customer/:customerId
   * Get invoices by customer
   */
  getInvoicesByCustomer = async (req, res) => {
    try {
      const { customerId } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { page = 1, limit = 10, branch_id } = req.query;

      const result = await InvoiceService.getInvoices(
        entityId,
        { branch_id, customer: customerId },
        parseInt(page),
        parseInt(limit)
      );

      const baseUrl = `${req.protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
      const pagination = Pagination.generatePaginationResponse(
        result.invoices,
        result.count,
        parseInt(page),
        parseInt(limit),
        baseUrl,
        req.query
      );

      const response = new ApiResponse(
        result.invoices,
        "Customer invoices retrieved successfully",
        pagination
      );
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/customer-ledger?name=...
   * Get a customer's outstanding invoices and payment history.
   */
  getCustomerLedger = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      const { name, branch_id, page = 1, limit = 20 } = req.query;

      if (!name || !String(name).trim()) {
        const error = new Error('CUSTOMER_NAME_REQUIRED');
        error.status = 400;
        throw error;
      }

      const result = await InvoiceService.getCustomerLedger(
        entityId,
        String(name).trim(),
        branch_id || null,
        Math.max(1, parseInt(page, 10) || 1),
        Math.min(100, Math.max(1, parseInt(limit, 10) || 20)),
      );

      return res.status(200).json(new ApiResponse({
        summary: result.summary,
        invoices: result.invoices,
      }, 'Customer owing and payment history retrieved successfully', {
        count: result.count,
        total_page: result.totalPages,
        next: result.page < result.totalPages ? result.page + 1 : null,
        previous: result.page > 1 ? result.page - 1 : null,
      }));
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/next-number
   * Get next invoice number
   */
  getNextInvoiceNumber = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const result = await InvoiceService.getNextInvoiceNumber(entityId);

      const response = new ApiResponse(result, "Next invoice number retrieved");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/invoices/:id/send
   * Send invoice via email
   */
  sendInvoice = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { email, message } = req.body;

      const result = await InvoiceService.sendInvoice(
        entityId,
        id,
        email,
        message,
        req.user
      );

      const response = new ApiResponse(result.results, "Invoice sent successfully");
      return res.status(200).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * POST /api/invoices/bulk
   * Bulk create invoices
   */
  bulkCreateInvoices = async (req, res) => {
    try {
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { invoices } = req.body;

      if (!invoices || !Array.isArray(invoices) || invoices.length === 0) {
        throw new Error('INVOICES_ARRAY_REQUIRED');
      }

      const results = [];
      const errors = [];

      for (const invoiceData of invoices) {
        try {
          if (!invoiceData.branch_id) {
            errors.push({
              data: invoiceData,
              error: 'BRANCH_ID_REQUIRED'
            });
            continue;
          }
          
          const invoice = await InvoiceService.createInvoice(entityId, invoiceData, req.user);
          results.push(invoice);
        } catch (error) {
          errors.push({
            data: invoiceData,
            error: error.message
          });
        }
      }

      const response = new ApiResponse(
        {
          created: results,
          failed: errors,
          total: invoices.length,
          success_count: results.length,
          failure_count: errors.length
        },
        "Bulk invoice creation completed"
      );
      return res.status(201).json(response);
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * GET /api/invoices/export/:id
   * Export invoice as PDF
   */
  exportInvoice = async (req, res) => {
    try {
      const { id } = req.params;
      const entityId = getCurrentEntity(req);
      
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const { format = 'pdf' } = req.query;

      const invoice = await InvoiceService.getInvoiceById(entityId, id);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="invoice-${invoice.number}.pdf"`);

      const doc = new PDFDocument({ margin: 50 });
      doc.pipe(res);
      doc.fontSize(20).text('INVOICE', { align: 'right' });
      doc.moveDown();
      doc.fontSize(12).text(`Invoice #: ${invoice.number}`);
      doc.text(`Date: ${invoice.date ? new Date(invoice.date).toLocaleDateString() : '-'}`);
      doc.text(`Customer: ${invoice.customer?.name || 'Walk-In-Client'}`);
      if (invoice.customer?.email) doc.text(`Email: ${invoice.customer.email}`);
      if (invoice.customer?.phone) doc.text(`Phone: ${invoice.customer.phone}`);
      doc.moveDown();

      (invoice.items || []).forEach((item) => {
        doc.text(`${item.name}  |  ${item.quantity} ${item.unit || 'pcs'}  |  ${invoice.currency || 'GHS'} ${(item.price * item.quantity).toFixed(2)}`);
      });

      doc.moveDown();
      doc.text(`Subtotal: ${invoice.currency || 'GHS'} ${(invoice.subtotal || 0).toFixed(2)}`);
      doc.text(`Discount: ${invoice.currency || 'GHS'} ${(invoice.discount_total || 0).toFixed(2)}`);
      doc.text(`Total: ${invoice.currency || 'GHS'} ${(invoice.total || 0).toFixed(2)}`);
      doc.text(`Amount Paid: ${invoice.currency || 'GHS'} ${(invoice.amount_paid || 0).toFixed(2)}`);
      doc.text(`Balance: ${invoice.currency || 'GHS'} ${(invoice.remaining_balance || 0).toFixed(2)}`);
      if (invoice.notes) {
        doc.moveDown().text(`Notes: ${invoice.notes}`);
      }
      doc.end();
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  /**
   * Handle errors
   */
  handleError(error, res) {
    console.error('Invoice Controller Error:', error);

    const errorMap = {
      'ENTITY_ID_REQUIRED': { status: 400, message: 'Entity ID is required. Please provide X-Entity header' },
      'BRANCH_ID_REQUIRED': { status: 400, message: 'Branch ID is required' },
      'CUSTOMER_NAME_REQUIRED': { status: 400, message: 'Customer name is required' },
      'ITEMS_REQUIRED': { status: 400, message: 'At least one item is required' },
      'INVALID_ITEM_DATA': { status: 400, message: 'Invalid item data: name, price, and quantity are required' },
      'INVOICES_ARRAY_REQUIRED': { status: 400, message: 'Invoices array is required for bulk creation' },
      'INVOICE_NOT_FOUND': { status: 404, message: 'Invoice not found' },
      'INVOICE_CANNOT_BE_MODIFIED': { status: 400, message: 'Paid or cancelled invoices cannot be modified' },
      'INVOICE_CANCELLED': { status: 400, message: 'This invoice has been cancelled' },
      'INVOICE_ALREADY_PAID': { status: 400, message: 'This invoice is already paid' },
      'INVOICE_ALREADY_CANCELLED': { status: 400, message: 'This invoice is already cancelled' },
      'PAID_INVOICE_CANNOT_BE_CANCELLED': { status: 400, message: 'Paid invoices cannot be cancelled' },
      'INVOICE_CANNOT_BE_DELETED': { status: 400, message: 'Only proforma or cancelled invoices can be deleted' },
      'INVALID_PAYMENT_AMOUNT': { status: 400, message: 'Invalid payment amount' },
      'PAYMENT_EXCEEDS_BALANCE': { status: 400, message: 'Payment amount exceeds remaining balance' },
      'INVALID_PAYMENT_METHOD': { status: 400, message: 'Payment method is not supported' },
      'INVALID_DISCOUNT': { status: 400, message: 'Discount must be between zero and the invoice subtotal' },
      'WALLET_NOT_ALLOWED_ON_DRAFT': { status: 400, message: 'Customer funds can only be used on a finalized invoice' },
      'CUSTOMER_WALLET_REQUIRED': { status: 400, message: 'Select a saved customer before applying wallet funds' },
      'INSUFFICIENT_CUSTOMER_FUNDS': { status: 409, message: 'Customer wallet balance changed or is insufficient; refresh and try again' },
      'WALLET_REQUIRES_SINGLE_ENTITY': { status: 400, message: 'Select one organisation before applying wallet funds' },
    };

    if (error.code === 11000) {
      const errorResponse = new ErrorResponse('Invoice number already exists');
      return res.status(409).json(errorResponse);
    }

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

module.exports = new InvoiceController();