// routes/invoiceRoutes.js
const express = require('express');
const router = express.Router();
const InvoiceController = require('../controllers/Invoice');
const { 
  authenticate,
  requireEntity,
  requirePermission
} = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// All routes require entity access (X-Entity header)
router.use(requireEntity);
router.use(requirePermission('can_view_invoices'));

// Invoice routes
router.get('/', InvoiceController.getInvoices);
router.get('/stats', InvoiceController.getInvoiceStats);
router.get('/next-number', InvoiceController.getNextInvoiceNumber);
router.get('/overdue', InvoiceController.getOverdueInvoices);
router.get('/customer-ledger', InvoiceController.getCustomerLedger);

router.post('/', requirePermission('can_create_invoice'), InvoiceController.createInvoice);
router.post('/bulk', requirePermission('can_create_invoice'), InvoiceController.bulkCreateInvoices);

// Get by number
router.get('/number/:number', InvoiceController.getInvoiceByNumber);

// Get by ID
router.get('/:id', InvoiceController.getInvoice);
router.put('/:id', requirePermission('can_edit_invoice'), InvoiceController.updateInvoice);
router.delete('/:id', requirePermission('can_delete_invoice'), InvoiceController.deleteInvoice);

// Invoice actions
router.patch('/:id/paid', requirePermission('can_edit_invoice'), InvoiceController.markAsPaid);
router.patch('/:id/cancel', requirePermission('can_edit_invoice'), InvoiceController.cancelInvoice);
router.post('/:id/payments', requirePermission('can_edit_invoice'), InvoiceController.addPayment);
router.post('/:id/send', requirePermission('can_edit_invoice'), InvoiceController.sendInvoice);

// Export
router.get('/:id/export', InvoiceController.exportInvoice);

// Customer invoices
router.get('/customer/:customerId', InvoiceController.getInvoicesByCustomer);

module.exports = router;