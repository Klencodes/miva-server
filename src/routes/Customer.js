// routes/customerRoutes.js
const express = require('express');
const router = express.Router();
const CustomerController = require('../controllers/Customer');
const { 
  authenticate, 
  requirePermission,
  requireAnyPermission,
  requireEntity,
} = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);
router.use(requireAnyPermission('can_manage_customers', 'can_create_invoice'));

// Customer CRUD operations
router.get('/', CustomerController.getCustomers);
router.get('/stats', CustomerController.getCustomerStats);
router.get('/search', CustomerController.searchCustomers);
router.post('/', requirePermission('can_manage_customers'), CustomerController.createCustomer);
router.post('/bulk', requirePermission('can_manage_customers'), CustomerController.bulkCreateCustomers);

// Wallet endpoints are entity-scoped even though customer records are shared.
router.get('/wallet-balances', requireEntity, CustomerController.getWalletBalances);
router.get('/:id/wallet', requireEntity, CustomerController.getCustomerWallet);
router.post('/:id/wallet/fund', requireEntity, requirePermission('can_manage_customers'), CustomerController.fundCustomerWallet);

// Get by email
router.get('/email/:email', CustomerController.getCustomerByEmail);

// Get by ID
router.get('/:id', CustomerController.getCustomer);
router.put('/:id', requirePermission('can_manage_customers'), CustomerController.updateCustomer);
router.delete('/:id', requirePermission('can_manage_customers'), CustomerController.deleteCustomer);

// Toggle active status
router.patch('/:id/active', requirePermission('can_manage_customers'), CustomerController.toggleCustomerActive);

module.exports = router;