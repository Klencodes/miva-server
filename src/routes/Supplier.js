const express = require('express');
const router = express.Router();
const SupplierController = require('../controllers/Supplier');
const { authenticate, requireEntity, requirePermission } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);
router.use(requireEntity);
router.use(requirePermission('can_view_suppliers'));

// Supplier CRUD operations
router.get('/', SupplierController.getSuppliers.bind(SupplierController));
router.get('/stats', SupplierController.getSupplierStats.bind(SupplierController));
router.post('/bulk-import', requirePermission('can_create_suppliers'), SupplierController.bulkImportSuppliers.bind(SupplierController));
router.get('/:id', SupplierController.getSupplierById.bind(SupplierController));
router.post('/', requirePermission('can_create_suppliers'), SupplierController.createSupplier.bind(SupplierController));
router.put('/:id', requirePermission('can_edit_suppliers'), SupplierController.updateSupplier.bind(SupplierController));
router.delete('/:id', requirePermission('can_delete_suppliers'), SupplierController.deleteSupplier.bind(SupplierController));

module.exports = router;