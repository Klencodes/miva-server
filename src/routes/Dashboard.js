// routes/dashboardRoutes.js
const express = require('express');
const router = express.Router();
const DashboardController = require('../controllers/Dashboard');
const { authenticate, requireEntity } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// All dashboard routes require X-Entity header
// X-Entity can be: specific ID or 'ALL_ENTITIES' (admin only)
router.use(requireEntity);

// Dashboard statistics
router.get('/stats', DashboardController.getDashboardStats);
router.get('/weekly-sales', DashboardController.getWeeklySales);
router.get('/top-selling', DashboardController.getTopSelling);
router.get('/inventory-by-type', DashboardController.getInventoryByType);
router.get('/low-stock', DashboardController.getLowStock);
router.get('/monthly-revenue', DashboardController.getMonthlyRevenue);
router.get('/customer-stats', DashboardController.getCustomerStats);

module.exports = router;