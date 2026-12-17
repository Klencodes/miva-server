const express = require('express');
const router = express.Router();
const gmailController = require('../controllers/Gmail');
const { authenticate } = require('../middleware/auth');

// OAuth callback is public but validates its signed, short-lived state.
router.get('/callback', gmailController.handleCallback);

// All other Gmail operations require an authenticated account.
router.use(authenticate);
router.get('/auth-url', gmailController.getAuthUrl);
router.get('/check-connection', gmailController.checkConnection);
router.post('/disconnect', gmailController.disconnectGmail);

// ==================== MESSAGE ROUTES ====================
router.get('/messages', gmailController.getMessages);
router.get('/messages/:messageId', gmailController.getMessageById);
router.post('/send', gmailController.sendMessage);
router.post('/reply', gmailController.replyToMessage);

// ==================== MODIFICATION ROUTES ====================
router.put('/modify', gmailController.modifyMessage);
router.post('/batch-modify', gmailController.batchModifyMessages);

// ==================== PROFILE ROUTES ====================
router.get('/profile', gmailController.getUserProfile);

module.exports = router;