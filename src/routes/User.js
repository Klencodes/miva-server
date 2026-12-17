// routes/userRoutes.js
const express = require('express');
const router = express.Router();
const UserController = require('../controllers/User');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// ==================== CURRENT USER ROUTES ====================
router.get('/me/entities', UserController.getMyEntities);
router.get('/me/permissions', UserController.getMyPermissions);
router.get('/me', UserController.getCurrentUser);
router.patch('/me/password', UserController.changeMyPassword);

// ==================== USER MANAGEMENT ROUTES ====================
router.get('/', authorize('admin', 'super_admin'), requirePermission('can_view_users'), UserController.getUsers);
router.get('/:id', authorize('admin', 'super_admin'), requirePermission('can_view_users'), UserController.getUser);
router.post('/', authorize('admin', 'super_admin'), requirePermission('can_create_users'), UserController.createUser);
router.put('/:id', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.updateUser);
router.patch('/:id/active', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.toggleUserActive);
router.patch('/:id/password', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.updateUserPassword);
router.delete('/:id', authorize('admin', 'super_admin'), requirePermission('can_delete_users'), UserController.deleteUser);
router.delete('/:id/permanent', authorize('super_admin'), requirePermission('can_delete_users'), UserController.permanentDeleteUser);

// ==================== ENTITY ASSIGNMENT ROUTES ====================
// Assign entire entity (all branches) to user
router.post('/:id/entities', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.assignEntityToUser);

// Assign specific branch(es) to user
router.post('/:id/branches', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.assignBranchToUser);

// Remove entity (entity or branch) from user
router.delete('/:id/entities/:entityId', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.removeEntityFromUser);

// Set primary entity
router.patch('/:id/entities/:entityId/primary', authorize('admin', 'super_admin'), requirePermission('can_edit_users'), UserController.setPrimaryEntity);

// Get user's entities with details
router.get('/:id/entities', authorize('admin', 'super_admin'), requirePermission('can_view_users'), UserController.getUserEntities);

module.exports = router;