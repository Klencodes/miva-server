// routes/userRoutes.js
const express = require('express');
const router = express.Router();
const UserController = require('../controllers/User');
const { authenticate, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// ==================== CURRENT USER ROUTES ====================
router.get('/me/entities', UserController.getMyEntities);
router.get('/me/permissions', UserController.getMyPermissions);
router.get('/me', UserController.getCurrentUser);
router.patch('/me/password', UserController.changeMyPassword);

// ==================== USER MANAGEMENT ROUTES ====================
router.get('/', authorize('admin', 'super_admin'), UserController.getUsers);
router.get('/:id', authorize('admin', 'super_admin'), UserController.getUser);
router.post('/', authorize('admin', 'super_admin'), UserController.createUser);
router.put('/:id', authorize('admin', 'super_admin'), UserController.updateUser);
router.patch('/:id/active', authorize('admin', 'super_admin'), UserController.toggleUserActive);
router.patch('/:id/password', authorize('admin', 'super_admin'), UserController.updateUserPassword);
router.delete('/:id', authorize('admin', 'super_admin'), UserController.deleteUser);
router.delete('/:id/permanent', authorize('super_admin'), UserController.permanentDeleteUser);

// ==================== ENTITY ASSIGNMENT ROUTES ====================
// Assign entire entity (all branches) to user
router.post('/:id/entities', authorize('admin', 'super_admin'), UserController.assignEntityToUser);

// Assign specific branch(es) to user
router.post('/:id/branches', authorize('admin', 'super_admin'), UserController.assignBranchToUser);

// Remove entity (entity or branch) from user
router.delete('/:id/entities/:entityId', authorize('admin', 'super_admin'), UserController.removeEntityFromUser);

// Set primary entity
router.patch('/:id/entities/:entityId/primary', authorize('admin', 'super_admin'), UserController.setPrimaryEntity);

// Get user's entities with details
router.get('/:id/entities', authorize('admin', 'super_admin'), UserController.getUserEntities);

module.exports = router;