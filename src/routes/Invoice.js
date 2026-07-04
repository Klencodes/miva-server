// routes/invoiceRoutes.js
const express = require('express');
const router = express.Router();
const InvoiceController = require('../controllers/Invoice');
const { 
  authenticate,
  requireEntity,
  authorize
} = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// All routes require entity access (X-Entity header)
router.use(requireEntity);

// Invoice routes
router.get('/', InvoiceController.getInvoices);
router.get('/stats', InvoiceController.getInvoiceStats);
router.get('/next-number', InvoiceController.getNextInvoiceNumber);
router.get('/overdue', InvoiceController.getOverdueInvoices);

router.post('/', authorize('admin', 'super_admin'), InvoiceController.createInvoice);
router.post('/bulk', authorize('admin', 'super_admin'), InvoiceController.bulkCreateInvoices);

// Get by number
router.get('/number/:number', InvoiceController.getInvoiceByNumber);

// Get by ID
router.get('/:id', InvoiceController.getInvoice);
router.put('/:id', authorize('admin', 'super_admin'), InvoiceController.updateInvoice);
router.delete('/:id', authorize('admin', 'super_admin'), InvoiceController.deleteInvoice);

// Invoice actions
router.patch('/:id/paid', authorize('admin', 'super_admin'), InvoiceController.markAsPaid);
router.patch('/:id/cancel', authorize('admin', 'super_admin'), InvoiceController.cancelInvoice);
router.post('/:id/payments', authorize('admin', 'super_admin'), InvoiceController.addPayment);
router.post('/:id/send', authorize('admin', 'super_admin'), InvoiceController.sendInvoice);

// Export
router.get('/:id/export', InvoiceController.exportInvoice);

// Customer invoices
router.get('/customer/:customerId', InvoiceController.getInvoicesByCustomer);

module.exports = router;