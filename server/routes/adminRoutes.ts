import express from 'express';
import { 
    getConfigs, 
    updateConfig, 
    bulkUpdateConfigs,
    getAllUsers, 
    getPendingLawyers, 
    approveLawyer, 
    getPublicLawyers, 
    verifyUser, 
    getAllCases, 
    recommendLawyerForCase,
    approveMilestonePayout, 
    rejectMilestonePayout, 
    getPublicLawyerById,
    getAllTickets,
    replyToTicket,
    getAllDocuments,
    getUserDetails,
    updateUserSubscription,
    suspendUser,
    sendDirectEmail,
    reverifyUser,
    getAllConsultations,
    getLoginHistory,
    toggleConsultantVisibility,
    getAllPayouts,
    approveConsultationPayout,
    rejectConsultationPayout,
    getLLMMetrics,
    testLLMConfig,
    createOrUpdateLLMFeatureConfig,
    getFeatureFlags,
    updateFeatureFlags
} from '../controllers/adminController';
import { protect, adminOnly } from '../middleware/authMiddleware';

const router = express.Router();

/**
 * Admin Routes
 * Protected by 'protect' (JWT Check) and 'adminOnly' (Role Check)
 */

router.get('/llm/metrics', protect, adminOnly, getLLMMetrics);
router.post('/llm/test', protect, adminOnly, testLLMConfig);
router.post('/llm/feature-config', protect, adminOnly, createOrUpdateLLMFeatureConfig);

router.get('/config', protect, adminOnly, getConfigs);
router.put('/config', protect, adminOnly, updateConfig);
router.post('/config/bulk', protect, adminOnly, bulkUpdateConfigs);
router.get('/users', protect, adminOnly, getAllUsers);
router.get('/pending-lawyers', protect, adminOnly, getPendingLawyers);
router.post('/approve-lawyer/:id', protect, adminOnly, approveLawyer);
router.post('/lawyers/:id/toggle-consultant', protect, adminOnly, toggleConsultantVisibility);
router.post('/verify-user/:id', protect, adminOnly, verifyUser);
router.get('/cases', protect, adminOnly, getAllCases);
router.post('/cases/:id/recommend-lawyer', protect, adminOnly, recommendLawyerForCase);
router.post('/cases/:id/milestones/:index/approve-payout', protect, adminOnly, approveMilestonePayout);
router.post('/cases/:id/milestones/:index/reject-payout', protect, adminOnly, rejectMilestonePayout);

// Payout Operations
router.get('/payouts', protect, adminOnly, getAllPayouts);
router.post('/consultations/:id/approve-payout', protect, adminOnly, approveConsultationPayout);
router.post('/consultations/:id/reject-payout', protect, adminOnly, rejectConsultationPayout);

// Tickets & Documents management
router.get('/tickets', protect, adminOnly, getAllTickets);
router.post('/tickets/:id/reply', protect, adminOnly, replyToTicket);
router.get('/documents', protect, adminOnly, getAllDocuments);
router.get('/users/:id/details', protect, adminOnly, getUserDetails);
router.post('/users/:id/subscription', protect, adminOnly, updateUserSubscription);
router.post('/users/:id/suspend', protect, adminOnly, suspendUser);
router.post('/users/:id/send-email', protect, adminOnly, sendDirectEmail);
router.post('/users/:id/reverify', protect, adminOnly, reverifyUser);
router.get('/consultations', protect, adminOnly, getAllConsultations);
router.get('/login-history', protect, adminOnly, getLoginHistory);

// Feature Access Control
router.get('/features', protect, adminOnly, getFeatureFlags);
router.put('/features', protect, adminOnly, updateFeatureFlags);

// Public routes (No auth required)
router.get('/public/config', getConfigs);
router.get('/public/features', getFeatureFlags);
router.get('/public/lawyers', getPublicLawyers);
router.get('/public/lawyers/:id', getPublicLawyerById);

export default router;
