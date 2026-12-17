// routes/inventoryRoutes.js
const express = require('express');
const router = express.Router();
const InventoryController = require('../controllers/Inventory');
const { 
  authenticate,
  requireEntity,
  requirePermission,
} = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// All routes require entity access (X-Entity header)
router.use(requireEntity);
router.use(requirePermission('can_view_inventory'));

// Inventory CRUD operations
router.get('/', InventoryController.getItems);
router.get('/stats', InventoryController.getInventoryStats);
router.get('/low-stock', InventoryController.getLowStockItems);
router.post('/', requirePermission('can_create_inventory'), InventoryController.createItem);
router.post('/bulk', requirePermission('can_create_inventory'), InventoryController.bulkCreateItems);

// Get by ID
router.get('/:id', InventoryController.getItem);
router.put('/:id', requirePermission('can_edit_inventory'), InventoryController.updateItem);
router.delete('/:id', requirePermission('can_delete_inventory'), InventoryController.deleteItem);

// Stock adjustment
router.patch('/:id/stock', requirePermission('can_adjust_stock'), InventoryController.adjustStock);

module.exports = router;