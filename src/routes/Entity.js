// ==================== ROUTES/ENTITY.ROUTES.JS ====================
const express = require("express");
const router = express.Router();
const EntityController = require("../controllers/Entity");
const { authenticate, authorize } = require("../middleware/auth");
const { autoLog, ActivityActions } = require("../utils/activityLogger");

// All routes require authentication
router.use(authenticate);
router.use(authorize('admin', 'super_admin'));

// Entity routes
router.post( "/", autoLog(ActivityActions.ENTITY_CREATED, "Entity"), EntityController.create );

router.get("/", EntityController.list);
router.get("/search", EntityController.search);
router.get("/:id", EntityController.getById);
router.put( "/:id", autoLog(ActivityActions.ENTITY_UPDATED, "Entity"), EntityController.update );
router.delete( "/:id", autoLog(ActivityActions.ENTITY_DELETED, "Entity"), EntityController.delete );
router.patch( "/:id/toggle-status", autoLog(ActivityActions.ENTITY_UPDATED, "Entity"), EntityController.toggleStatus );

// Branch routes under entity
router.get("/:id/branches", EntityController.getBranches);
router.post( "/:id/branches", autoLog(ActivityActions.BRANCH_CREATED, "Branch"), EntityController.createBranch );

// Standalone branch routes
router.put( "/branches/:id", autoLog(ActivityActions.BRANCH_UPDATED, "Branch"), EntityController.updateBranch );
router.delete( "/branches/:id", autoLog(ActivityActions.BRANCH_DELETED, "Branch"), EntityController.deleteBranch );
router.patch( "/branches/:id/toggle-status", autoLog(ActivityActions.BRANCH_UPDATED, "Branch"), EntityController.toggleBranchStatus );

module.exports = router;