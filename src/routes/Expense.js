// src/routes/expenseRoutes.js
const express = require('express');
const router = express.Router();
const ExpenseController = require('../controllers/Expense');
const { authenticate, requireEntity, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// Public expense options (no entity required)
router.get('/options', ExpenseController.getExpenseOptions);

// All routes below require X-Entity header
router.use(requireEntity);

// Expense statistics (filtered by entity from header)
router.get('/stats', ExpenseController.getExpenseStats);
router.get('/stats/categories', ExpenseController.getExpenseCategoryBreakdown);
router.get('/stats/status', ExpenseController.getExpenseStatusBreakdown);

// Main expense CRUD
router.get('/', ExpenseController.getExpenses);
router.get('/:id', ExpenseController.getExpenseById);
router.post('/', authorize('admin', 'super_admin'), ExpenseController.createExpense);
router.put('/:id', authorize('admin', 'super_admin'), ExpenseController.updateExpense);
router.patch('/:id/pay', authorize('admin', 'super_admin'), ExpenseController.markExpenseAsPaid);
router.delete('/:id', authorize('admin', 'super_admin'), ExpenseController.deleteExpense);

module.exports = router;