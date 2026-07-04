const express = require('express');
const router = express.Router();
const SupplierController = require('../controllers/Supplier');
const { authenticate } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// Supplier CRUD operations
router.get('/', SupplierController.getSuppliers.bind(SupplierController));
router.get('/stats', SupplierController.getSupplierStats.bind(SupplierController));
router.post('/bulk-import', SupplierController.bulkImportSuppliers.bind(SupplierController));
router.get('/:id', SupplierController.getSupplierById.bind(SupplierController));
router.post('/', SupplierController.createSupplier.bind(SupplierController));
router.put('/:id', SupplierController.updateSupplier.bind(SupplierController));
router.delete('/:id', SupplierController.deleteSupplier.bind(SupplierController));

module.exports = router;