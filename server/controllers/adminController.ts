import { Request, Response } from 'express';
import mongoose from 'mongoose';
import SystemConfig from '../models/SystemConfig';
import User from '../models/User';
import Case from '../models/Case';
import Notification from '../models/Notification';
import SupportTicket from '../models/SupportTicket';
import DocumentModel from '../models/Document';
import LiveConsultation from '../models/LiveConsultation';
import LoginHistory from '../models/LoginHistory';
import { emitToUser } from '../socket';
import { sendEmail } from '../utils/emailService';
import CreditService, { PLAN_CREDIT_ALLOCATIONS } from '../services/creditService';
import UsageRecord from '../models/UsageRecord';
import Transaction from '../models/Transaction';
import LLMLog from '../models/LLMLog';
import { llmService } from '../services/llmService';

// Helper to keep legacy websitecontents collection in sync with SystemConfig updates
export const syncToWebsiteContentCollection = async (key: string, value: any) => {
    try {
        const db = mongoose.connection.db;
        if (!db) return;
        const collection = db.collection('websitecontents');

        const keyMap: Record<string, { section: string; key: string }> = {
            'LANDING_HERO_TITLE': { section: 'hero', key: 'hero.headline' },
            'LANDING_HERO_SUBTITLE': { section: 'hero', key: 'hero.subheadline' },
            'LANDING_HERO_BADGE': { section: 'hero', key: 'hero.badge_text' },
            'LANDING_HERO_PRIMARY_CTA_TEXT': { section: 'hero', key: 'hero.cta_primary_text' },
            'LANDING_HERO_PRIMARY_CTA_LINK': { section: 'hero', key: 'hero.cta_primary_link' },
            'LANDING_HERO_SECONDARY_CTA_TEXT': { section: 'hero', key: 'hero.cta_secondary_text' },
            'LANDING_HERO_SECONDARY_CTA_LINK': { section: 'hero', key: 'hero.cta_secondary_link' },
            'LANDING_HERO_TRUST_TEXT': { section: 'hero', key: 'hero.trust_text' },
            'LANDING_HERO_TRUST_RATING': { section: 'hero', key: 'hero.trust_rating' },
            'LANDING_HERO_STAT_NUMBER': { section: 'hero', key: 'hero.stat_number' },
            'LANDING_HERO_IMAGE': { section: 'hero', key: 'hero.dashboard_image_url' },

            'LANDING_SERVICES_TAG': { section: 'services', key: 'services.section_tag' },
            'LANDING_SERVICES_TITLE': { section: 'services', key: 'services.headline' },
            'LANDING_SERVICES_SUBTITLE': { section: 'services', key: 'services.subheadline' },
            'LANDING_SERVICES_CARDS': { section: 'services', key: 'services.cards' },

            'LANDING_DOCUMENTS_TITLE': { section: 'documents', key: 'documents.headline' },
            'LANDING_DOCUMENTS_SUBTITLE': { section: 'documents', key: 'documents.subheadline' },
            'LANDING_DOCUMENTS_CATEGORIES': { section: 'documents', key: 'documents.categories' },
            'LANDING_DOCUMENTS_ITEMS': { section: 'documents', key: 'documents.items' },

            'LANDING_WORKFLOW_TAG': { section: 'workflow', key: 'workflow.section_tag' },
            'LANDING_WORKFLOW_TITLE': { section: 'workflow', key: 'workflow.headline' },
            'LANDING_WORKFLOW_SUBTITLE': { section: 'workflow', key: 'workflow.subheadline' },
            'LANDING_WORKFLOW_STEPS': { section: 'workflow', key: 'workflow.steps' },

            'LANDING_AUDIENCE_TAG': { section: 'audience', key: 'audience.section_tag' },
            'LANDING_AUDIENCE_TITLE': { section: 'audience', key: 'audience.headline' },
            'LANDING_AUDIENCE_CARDS': { section: 'audience', key: 'audience.cards' },

            'LANDING_TESTIMONIALS_TITLE': { section: 'testimonials', key: 'testimonials.headline' },
            'LANDING_TESTIMONIALS_SUBTITLE': { section: 'testimonials', key: 'testimonials.subheadline' },
            'LANDING_TESTIMONIALS_ITEMS': { section: 'testimonials', key: 'testimonials.items' },

            'LANDING_PRICING_TITLE': { section: 'pricing', key: 'pricing.headline' },
            'LANDING_PRICING_SUBTITLE': { section: 'pricing', key: 'pricing.subheadline' },
            'LANDING_PRICING_PLANS': { section: 'pricing', key: 'pricing.plans' },
            'USER_PRICING_PLANS': { section: 'pricing', key: 'pricing.plans' },

            'LANDING_FAQ_TITLE': { section: 'faq', key: 'faq.headline' },
            'LANDING_FAQS': { section: 'faq', key: 'faq.items' },

            'LANDING_NAVBAR_BRAND': { section: 'navbar', key: 'navbar.brand_name' },
            'LANDING_LOGO_URL': { section: 'navbar', key: 'navbar.logo_url' },
            'LANDING_FOOTER_TAGLINE': { section: 'footer', key: 'footer.tagline' },
            'LANDING_FOOTER_COPYRIGHT': { section: 'footer', key: 'footer.copyright' },
            'LANDING_FOOTER_STATUS_TEXT': { section: 'footer', key: 'footer.status_text' }
        };

        const target = keyMap[key];
        if (target) {
            await collection.updateOne(
                { key: target.key },
                { 
                    $set: { 
                        value: value, 
                        section: target.section, 
                        page: 'landing', 
                        isActive: true,
                        updatedAt: new Date()
                    } 
                },
                { upsert: true }
            );
        }
    } catch (err) {
        console.warn('Sync to websitecontents collection skipped:', err);
    }
};

/**
 * Admin Controller
 * Handles all requests from the Super Admin Panel
 */

// @desc    Get all system configurations
// @route   GET /api/admin/config
export const getConfigs = async (_req: Request, res: Response) => {
    try {
        const configs = await SystemConfig.find({});
        res.json(configs);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching configurations' });
    }
};

// @desc    Update a specific configuration
// @route   PUT /api/admin/config
export const updateConfig = async (req: Request, res: Response) => {
    try {
        const { key, value, category, description } = req.body;
        
        const updateDoc: any = { value };
        if (category) updateDoc.category = category;
        if (description) updateDoc.description = description;

        const config = await SystemConfig.findOneAndUpdate(
            { key },
            updateDoc,
            { new: true, upsert: true }
        );

        await syncToWebsiteContentCollection(key, value);

        res.json({ message: 'Configuration updated successfully', config });
    } catch (error) {
        res.status(500).json({ message: 'Error updating configuration' });
    }
};

// @desc    Bulk update multiple configurations
// @route   POST /api/admin/config/bulk
export const bulkUpdateConfigs = async (req: Request, res: Response) => {
    try {
        const { configs } = req.body;
        if (!Array.isArray(configs)) {
            return res.status(400).json({ message: 'Invalid configs array' });
        }

        const results = [];
        for (const item of configs) {
            if (!item.key) continue;
            const updateDoc: any = { value: item.value };
            if (item.category) updateDoc.category = item.category;
            if (item.description) updateDoc.description = item.description;

            const updated = await SystemConfig.findOneAndUpdate(
                { key: item.key },
                updateDoc,
                { new: true, upsert: true }
            );
            await syncToWebsiteContentCollection(item.key, item.value);
            results.push(updated);
        }

        res.json({ message: 'Configurations saved successfully', configs: results });
    } catch (error) {
        console.error('Error bulk updating configs:', error);
        res.status(500).json({ message: 'Error bulk updating configurations' });
    }
};

// @desc    Get all users on the platform (Lawyers & Clients)
// @route   GET /api/admin/users
export const getAllUsers = async (_req: Request, res: Response) => {
    try {
        const users = await User.find({}).select('-password').sort({ createdAt: -1 });
        res.json(users);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching users' });
    }
};

// @desc    Get pending lawyers for approval
// @route   GET /api/admin/pending-lawyers
export const getPendingLawyers = async (_req: Request, res: Response) => {
    try {
        const lawyers = await User.find({ role: 'lawyer', isApproved: false }).select('-password');
        res.json(lawyers);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching pending lawyers' });
    }
};

// @desc    Approve a lawyer
// @route   POST /api/admin/approve-lawyer/:id
export const approveLawyer = async (req: Request, res: Response) => {
    try {
        const lawyer = await User.findByIdAndUpdate(
            req.params.id,
            { isApproved: true },
            { new: true }
        );

        if (!lawyer) {
            return res.status(404).json({ message: 'Lawyer not found' });
        }

        res.json({ message: 'Lawyer approved successfully', lawyer });
    } catch (error) {
        res.status(500).json({ message: 'Error approving lawyer' });
    }
};

// @desc    Manually verify a user (Email verification)
// @route   POST /api/admin/verify-user/:id
export const verifyUser = async (req: Request, res: Response) => {
    try {
        const user = await User.findByIdAndUpdate(
            req.params.id,
            { isVerified: true },
            { new: true }
        );

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json({ message: 'User verified successfully', user });
    } catch (error) {
        res.status(500).json({ message: 'Error verifying user' });
    }
};

// @desc    Get all APPROVED, non-suspended lawyers for public consultant listing
// @route   GET /api/admin/public/lawyers
export const getPublicLawyers = async (req: Request, res: Response) => {
    // Explicit CORS headers for cross-origin requests from landing page (vidhikai.com)
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cache-Control');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const lawyers = await User.find({
            role: 'lawyer',
            isApproved: true,
            isSuspended: { $ne: true },
            showInConsultants: { $ne: false }
        })
        .select('-password -verificationOTP -otpExpires -subscriptionRenewsAt')
        .sort({ rating: -1, createdAt: -1 });

        // Resolve avatar URLs: relative paths like /uploads/... → full URL via lawyer uploads endpoint
        const enriched = lawyers.map(l => {
            const obj = l.toObject() as any;
            if (obj.avatar && !obj.avatar.startsWith('http')) {
                let filename = obj.avatar;
                if (filename.includes('/uploads/')) {
                    filename = filename.substring(filename.indexOf('/uploads/') + 9);
                } else if (filename.startsWith('/')) {
                    filename = filename.substring(1);
                }
                obj.avatar = `https://lawyer.vidhikai.com/lawyer/uploads/${filename}`;
            }
            return obj;
        });

        // No-cache so landing page always gets fresh data
        res.set('Cache-Control', 'no-store');
        res.json(enriched);
    } catch (error) {
        console.error('Error fetching public lawyers:', error);
        res.status(500).json({ message: 'Error fetching lawyers' });
    }
};

// @desc    Toggle lawyer visibility on public landing page consultants section
// @route   POST /api/admin/lawyers/:id/toggle-consultant
export const toggleConsultantVisibility = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { showInConsultants } = req.body;
        const user = await User.findByIdAndUpdate(
            id,
            { $set: { showInConsultants: Boolean(showInConsultants) } },
            { new: true }
        );
        if (!user) {
            return res.status(404).json({ message: 'Lawyer not found' });
        }
        res.json({ message: 'Visibility updated successfully', showInConsultants: (user as any).showInConsultants });
    } catch (error) {
        res.status(500).json({ message: 'Error updating visibility' });
    }
};


// @desc    Get all cases on the platform
// @route   GET /api/admin/cases
export const getAllCases = async (_req: Request, res: Response) => {
    try {
        const cases = await Case.find({})
            .populate('client', 'fullName email phone location')
            .populate('lawyer', 'fullName email bankName accountNumber ifsc phone location title expertise rating experience')
            .populate('interestedLawyers.lawyer', 'fullName email phone location title expertise avatar rating experience casesWon hourlyRate')
            .populate('aiRecommendedLawyer', 'fullName email phone location title expertise avatar rating experience casesWon hourlyRate')
            .populate('adminRecommendedLawyer', 'fullName email phone location title expertise avatar rating experience casesWon hourlyRate')
            .sort({ createdAt: -1 });
        res.json(cases);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching cases' });
    }
};

// @desc    Admin recommends a lawyer for a case
// @route   POST /api/admin/cases/:id/recommend-lawyer
export const recommendLawyerForCase = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { lawyerId, note } = req.body;

        const kase = await Case.findById(id);
        if (!kase) {
            res.status(404).json({ message: 'Case not found' });
            return;
        }

        const lawyer = await User.findById(lawyerId);
        if (!lawyer) {
            res.status(404).json({ message: 'Lawyer not found' });
            return;
        }

        kase.adminRecommendedLawyer = lawyerId;
        kase.adminRecommendationNote = note || `Admin team recommends Adv. ${lawyer.fullName} based on verified litigation record.`;
        await kase.save();

        const populated = await Case.findById(kase._id)
            .populate('client', 'fullName email phone location')
            .populate('lawyer', 'fullName email bankName accountNumber ifsc phone location title expertise rating experience')
            .populate('interestedLawyers.lawyer', 'fullName email phone location title expertise avatar rating experience casesWon hourlyRate')
            .populate('aiRecommendedLawyer', 'fullName email phone location title expertise avatar rating experience casesWon hourlyRate')
            .populate('adminRecommendedLawyer', 'fullName email phone location title expertise avatar rating experience casesWon hourlyRate');

        // Notify client (with defensive error handling)
        try {
            await Notification.create({
                userId: kase.client.toString(),
                userRole: 'user',
                title: 'Admin Recommended a Lawyer',
                message: `Admin has recommended Adv. ${lawyer.fullName} for your case "${kase.title}".`,
                type: 'case',
                link: `/cases`
            });
        } catch (notifErr) {
            console.warn('[Admin Recommend] Client notification creation error:', notifErr);
        }

        try {
            emitToUser(kase.client.toString(), 'admin_recommendation_set', {
                caseId: kase._id,
                lawyerId: lawyer._id,
                lawyerName: lawyer.fullName
            });
        } catch (socketErr) {
            console.warn('[Admin Recommend] Socket emit error:', socketErr);
        }

        res.json({ message: 'Lawyer recommendation saved successfully', kase: populated });
    } catch (error: any) {
        console.error('[Admin Recommend] Error setting recommendation:', error);
        res.status(500).json({ message: error.message || 'Error setting lawyer recommendation' });
    }
};

// @desc    Approve payout for a case milestone
// @route   POST /api/admin/cases/:id/milestones/:index/approve-payout
export const approveMilestonePayout = async (req: Request, res: Response) => {
    try {
        const { id, index } = req.params;
        const milestoneIndex = parseInt(index);

        const kase = await Case.findById(id);
        if (!kase) {
            res.status(404).json({ message: 'Case not found' });
            return;
        }

        if (isNaN(milestoneIndex) || milestoneIndex < 0 || milestoneIndex >= kase.milestones.length) {
            res.status(400).json({ message: 'Invalid milestone index' });
            return;
        }

        kase.milestones[milestoneIndex].payoutStatus = 'approved';
        await kase.save();

        res.json({ message: 'Payout approved successfully', kase });
    } catch (error) {
        res.status(500).json({ message: 'Error approving milestone payout' });
    }
};

// @desc    Reject payout for a case milestone
// @route   POST /api/admin/cases/:id/milestones/:index/reject-payout
export const rejectMilestonePayout = async (req: Request, res: Response) => {
    try {
        const { id, index } = req.params;
        const milestoneIndex = parseInt(index);

        const kase = await Case.findById(id);
        if (!kase) {
            res.status(404).json({ message: 'Case not found' });
            return;
        }

        if (isNaN(milestoneIndex) || milestoneIndex < 0 || milestoneIndex >= kase.milestones.length) {
            res.status(400).json({ message: 'Invalid milestone index' });
            return;
        }

        kase.milestones[milestoneIndex].payoutStatus = 'rejected';
        await kase.save();

        res.json({ message: 'Payout rejected successfully', kase });
    } catch (error) {
        res.status(500).json({ message: 'Error rejecting milestone payout' });
    }
};

// @desc    Get single lawyer profile by ID
// @route   GET /api/admin/public/lawyers/:id
export const getPublicLawyerById = async (req: Request, res: Response) => {
    try {
        const lawyer = await User.findOne({ 
            _id: req.params.id, 
            role: 'lawyer'
        }).select('-password');
        if (!lawyer) {
            res.status(404).json({ message: 'Lawyer not found' });
            return;
        }
        res.json(lawyer);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching lawyer profile' });
    }
};

// @desc    Get all support tickets
// @route   GET /api/admin/tickets
export const getAllTickets = async (_req: Request, res: Response) => {
    try {
        const tickets = await SupportTicket.find({}).sort({ createdAt: -1 });
        res.json(tickets);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching support tickets' });
    }
};

// @desc    Reply to a support ticket and update status
// @route   POST /api/admin/tickets/:id/reply
export const replyToTicket = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { adminReply, text, status } = req.body;
        const replyMessage = (text || adminReply || '').trim();

        const ticket = await SupportTicket.findById(id);

        if (!ticket) {
            res.status(404).json({ message: 'Ticket not found' });
            return;
        }

        if (replyMessage) {
            ticket.messages.push({
                sender: 'admin',
                senderName: 'Support Team',
                message: replyMessage,
                createdAt: new Date()
            } as any);
            ticket.adminReply = replyMessage;
        }

        let targetStatus = status;
        if (targetStatus) {
            const lower = targetStatus.toLowerCase().replace(/_/g, ' ');
            if (lower === 'in progress') targetStatus = 'In Progress';
            else if (lower === 'waiting for customer') targetStatus = 'Waiting for Customer';
            else if (lower === 'open') targetStatus = 'Open';
            else if (lower === 'pending') targetStatus = 'Pending';
            else if (lower === 'resolved') targetStatus = 'Resolved';
            else if (lower === 'closed') targetStatus = 'Closed';
        }

        if (targetStatus && targetStatus !== ticket.status) {
            ticket.status = targetStatus;
            ticket.statusHistory.push({
                status: targetStatus as any,
                changedBy: 'admin',
                changedAt: new Date(),
                note: replyMessage ? 'Status updated with admin reply' : 'Status updated by admin'
            } as any);
        }

        ticket.updatedAt = new Date();
        const savedTicket = await ticket.save();

        // Emit real-time notification to the customer
        if (ticket.userId) {
            emitToUser(ticket.userId.toString(), 'TICKET_UPDATED', savedTicket);
            emitToUser(ticket.userId.toString(), 'NEW_TICKET_REPLY', {
                ticketId: ticket.ticketId,
                message: replyMessage,
                status: ticket.status
            });
        }

        res.json({ message: 'Ticket updated successfully', ticket: savedTicket });
    } catch (error) {
        console.error('Error updating support ticket:', error);
        res.status(500).json({ message: 'Error updating support ticket' });
    }
};

// @desc    Get all generated documents
// @route   GET /api/admin/documents
export const getAllDocuments = async (_req: Request, res: Response) => {
    try {
        const docs = await DocumentModel.find({})
            .populate('userId', 'fullName email')
            .sort({ createdAt: -1 });
        res.json(docs);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching documents' });
    }
};

// @desc    Get complete details of a single user (including cases, documents)
// @route   GET /api/admin/users/:id/details
export const getUserDetails = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const user = await User.findById(id).select('-password');
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        // Fetch bookings/cases depending on role
        let cases = [];
        if (user.role === 'lawyer') {
            cases = await Case.find({ lawyer: id }).populate('client', 'fullName email phone');
        } else {
            cases = await Case.find({ client: id }).populate('lawyer', 'fullName email title expertise');
        }

        // Fetch documents
        const documents = await DocumentModel.find({ userId: id }).select('title documentType status createdAt');

        res.json({
            user,
            cases,
            documents
        });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching user details' });
    }
};

// @desc    Update a user's subscription plan
// @route   POST /api/admin/users/:id/subscription
export const updateUserSubscription = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { subscription } = req.body;

        // Normalize the plan name to match system plan names (Free, Starter, Growth, Enterprise)
        const planNormalized = (() => {
            const raw = (subscription || '').toString().trim().toLowerCase();
            if (raw === 'free') return 'Free';
            if (raw === 'starter' || raw === 'pro' || raw === 'professional') return 'Starter';
            if (raw === 'growth' || raw === 'business') return 'Growth';
            if (raw === 'enterprise') return 'Enterprise';
            // fallback: capitalize first letter
            return subscription.charAt(0).toUpperCase() + subscription.slice(1);
        })();

        const user = await User.findById(id);
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        const previousPlan = user.subscription || 'Free';

        // Allocate the correct credits for the new plan
        const newQuota = PLAN_CREDIT_ALLOCATIONS[planNormalized] ?? 30;

        user.subscription = planNormalized;
        user.monthlyCredits = newQuota;
        user.subscriptionStartedAt = new Date();
        user.subscriptionRenewsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        // Keep extra credits intact; recalculate total
        user.aiCredits = newQuota + (user.extraCredits || 0);
        await user.save();

        // Audit ledger entry
        await UsageRecord.create({
            userId: user._id,
            featureType: 'subscription_grant',
            featureName: `Admin Plan Override: ${previousPlan} -> ${planNormalized}`,
            creditsUsed: 0,
            subscriptionPlan: planNormalized,
            notes: `Admin manually changed plan. Allocated ${newQuota} monthly credits.`
        });

        // Record an admin transaction for auditability
        await Transaction.create({
            userId: user._id,
            orderId: `admin_override_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            type: 'plan_subscription',
            planName: planNormalized,
            billingCycle: 'monthly',
            amount: 0,
            currency: 'INR',
            status: 'paid',
            creditsGranted: newQuota,
            paymentMethod: 'admin_override',
            notes: { adminOverride: true, previousPlan }
        });

        // Emit real-time event to the specific user with full credit details across all socket registration keys
        const socketPayload = {
            subscription: planNormalized,
            monthlyCredits: user.monthlyCredits,
            extraCredits: user.extraCredits,
            aiCredits: user.aiCredits,
            renewsAt: user.subscriptionRenewsAt
        };
        emitToUser([id, user._id.toString(), user.userId?.toString(), user.email], 'SUBSCRIPTION_UPDATED', socketPayload);

        const updatedUser = user.toObject();
        delete (updatedUser as any).password;

        res.json({ message: 'User subscription updated successfully', user: updatedUser });
    } catch (error) {
        console.error('[Admin] Error updating user subscription:', error);
        res.status(500).json({ message: 'Error updating user subscription' });
    }
};

// @desc    Suspend or unsuspend a user
// @route   POST /api/admin/users/:id/suspend
export const suspendUser = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { isSuspended } = req.body;

        const user = await User.findByIdAndUpdate(
            id,
            { isSuspended },
            { new: true }
        ).select('-password');

        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        if (isSuspended) {
            emitToUser(id, 'USER_SUSPENDED', { message: 'Your account has been suspended.' });
        } else {
            emitToUser(id, 'USER_UNSUSPENDED', { message: 'Your account has been reactivated.' });
        }

        res.json({ message: `User ${isSuspended ? 'suspended' : 'unsuspended'} successfully`, user });
    } catch (error) {
        res.status(500).json({ message: 'Error suspending/unsuspending user' });
    }
};

// @desc    Send custom email to user
// @route   POST /api/admin/users/:id/send-email
export const sendDirectEmail = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { subject, body } = req.body;

        const user = await User.findById(id);
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        // Send email via utils
        await sendEmail(user.email, subject, body);

        res.json({ message: 'Email sent successfully' });
    } catch (error) {
        console.error('Email error:', error);
        res.status(500).json({ message: 'Error sending email' });
    }
};

// @desc    Request re-verification (Revoke current verification)
// @route   POST /api/admin/users/:id/reverify
export const reverifyUser = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        
        const user = await User.findByIdAndUpdate(
            id,
            { isVerified: false },
            { new: true }
        ).select('-password');

        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        emitToUser(id, 'USER_VERIFICATION_REVOKED', { message: 'Admin requested re-verification of your account.' });

        // Here we could also generate OTP and send it via email.
        res.json({ message: 'Re-verification requested successfully', user });
    } catch (error) {
        res.status(500).json({ message: 'Error requesting reverification' });
    }
};

// @desc    Get all live consultations
// @route   GET /api/admin/consultations
export const getAllConsultations = async (_req: Request, res: Response) => {
    try {
        const consultations = await LiveConsultation.find({})
            .populate('client', 'fullName email')
            .populate('lawyer', 'fullName email title expertise')
            .sort({ createdAt: -1 });
        res.json(consultations);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching consultations' });
    }
};

// @desc    Get all login history
// @route   GET /api/admin/login-history
export const getLoginHistory = async (_req: Request, res: Response) => {
    try {
        const history = await LoginHistory.find({}).sort({ createdAt: -1 }).limit(200).populate('user', 'fullName email role');
        res.json(history);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching login history' });
    }
};

// @desc    Get all payouts data (Consultation Payouts & Case Milestone Payouts)
// @route   GET /api/admin/payouts
export const getAllPayouts = async (_req: Request, res: Response) => {
    try {
        const consultations = await LiveConsultation.find({
            $or: [
                { isPaidByUser: true },
                { status: { $in: ['scheduled', 'completed'] } },
                { payoutStatus: { $in: ['requested', 'approved', 'rejected', 'pending'] } }
            ]
        })
        .populate('client', 'fullName email phone')
        .populate('lawyer', 'fullName email phone bankName accountNumber ifsc upiId title')
        .sort({ updatedAt: -1 });

        const cases = await Case.find({})
            .populate('client', 'fullName email phone')
            .populate('lawyer', 'fullName email phone bankName accountNumber ifsc upiId title')
            .sort({ updatedAt: -1 });

        const caseMilestones: any[] = [];
        cases.forEach((kase: any) => {
            if (kase.milestones && Array.isArray(kase.milestones)) {
                kase.milestones.forEach((m: any, idx: number) => {
                    caseMilestones.push({
                        caseId: kase._id,
                        caseTitle: kase.title,
                        milestoneIndex: idx,
                        milestoneId: m._id,
                        milestoneTitle: m.title,
                        milestoneDescription: m.description,
                        status: m.status,
                        progressIncrement: m.progressIncrement,
                        payoutAmount: m.payoutAmount || 0,
                        payoutStatus: m.payoutStatus || 'pending',
                        proofDocs: m.proofDocs || [],
                        completedAt: m.completedAt,
                        client: kase.client,
                        lawyer: kase.lawyer
                    });
                });
            }
        });

        let totalConsultationFee = 0;
        let pendingConsultationPayoutCount = 0;
        let pendingConsultationPayoutAmount = 0;
        let approvedConsultationPayoutAmount = 0;

        consultations.forEach((c: any) => {
            totalConsultationFee += (c.totalFee || 0);
            if (c.payoutStatus === 'requested' || (c.isPaidByUser && c.payoutStatus === 'pending')) {
                pendingConsultationPayoutCount++;
                pendingConsultationPayoutAmount += (c.totalFee || 0);
            } else if (c.payoutStatus === 'approved') {
                approvedConsultationPayoutAmount += (c.totalFee || 0);
            }
        });

        let pendingCasePayoutCount = 0;
        let pendingCasePayoutAmount = 0;
        let approvedCasePayoutAmount = 0;

        caseMilestones.forEach((m: any) => {
            if (m.payoutStatus === 'requested') {
                pendingCasePayoutCount++;
                pendingCasePayoutAmount += m.payoutAmount;
            } else if (m.payoutStatus === 'approved') {
                approvedCasePayoutAmount += m.payoutAmount;
            }
        });

        res.json({
            consultations,
            caseMilestones,
            summary: {
                totalConsultationFee,
                pendingConsultationPayoutCount,
                pendingConsultationPayoutAmount,
                approvedConsultationPayoutAmount,
                pendingCasePayoutCount,
                pendingCasePayoutAmount,
                approvedCasePayoutAmount,
                grandTotalPendingPayouts: pendingConsultationPayoutAmount + pendingCasePayoutAmount,
                grandTotalApprovedPayouts: approvedConsultationPayoutAmount + approvedCasePayoutAmount
            }
        });
    } catch (error: any) {
        console.error('Error fetching payouts data:', error);
        res.status(500).json({ message: 'Error fetching payouts data' });
    }
};

// @desc    Approve consultation payout
// @route   POST /api/admin/consultations/:id/approve-payout
export const approveConsultationPayout = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const consultation = await LiveConsultation.findById(id);

        if (!consultation) {
            res.status(404).json({ message: 'Consultation not found' });
            return;
        }

        consultation.payoutStatus = 'approved';
        consultation.payoutProcessedAt = new Date();
        await consultation.save();

        res.json({ message: 'Consultation payout approved successfully', consultation });
    } catch (error: any) {
        res.status(500).json({ message: 'Error approving consultation payout' });
    }
};

// @desc    Reject consultation payout
// @route   POST /api/admin/consultations/:id/reject-payout
export const rejectConsultationPayout = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const consultation = await LiveConsultation.findById(id);

        if (!consultation) {
            res.status(404).json({ message: 'Consultation not found' });
            return;
        }

        consultation.payoutStatus = 'rejected';
        await consultation.save();

        res.json({ message: 'Consultation payout rejected', consultation });
    } catch (error: any) {
        res.status(500).json({ message: 'Error rejecting consultation payout' });
    }
};

// @desc    Get real dynamic LLM usage metrics & logs
// @route   GET /api/admin/llm/metrics
export const getLLMMetrics = async (_req: Request, res: Response) => {
    try {
        const totalRequests = await LLMLog.countDocuments({});
        
        const tokenStats = await LLMLog.aggregate([
            { $group: { _id: null, totalTokens: { $sum: '$totalTokens' }, totalCost: { $sum: '$estimatedCost' } } }
        ]);

        const successfulRequests = await LLMLog.countDocuments({ status: 'success' });
        const failedRequests = await LLMLog.countDocuments({ status: 'error' });
        const successRate = totalRequests > 0 ? ((successfulRequests / totalRequests) * 100).toFixed(1) : '100.0';

        const totalTokens = tokenStats[0]?.totalTokens || 0;
        const totalCost = tokenStats[0]?.totalCost || 0;

        // Provider breakdown
        const providerStats = await LLMLog.aggregate([
            { $group: { _id: '$provider', count: { $sum: 1 }, tokens: { $sum: '$totalTokens' }, cost: { $sum: '$estimatedCost' } } }
        ]);

        // Recent request logs
        const recentLogs = await LLMLog.find({})
            .sort({ createdAt: -1 })
            .limit(30)
            .populate('userId', 'fullName email role');

        let healthStatus = 'Operational';
        if (totalRequests > 5 && parseFloat(successRate) < 80) {
            healthStatus = 'Degraded';
        } else if (totalRequests > 5 && parseFloat(successRate) < 50) {
            healthStatus = 'Critical';
        }

        res.json({
            totalRequests,
            totalTokens,
            estimatedCost: `$${totalCost.toFixed(2)}`,
            successRate: `${successRate}%`,
            successfulRequests,
            failedRequests,
            healthStatus,
            providerStats,
            recentLogs
        });
    } catch (error: any) {
        console.error('Error fetching LLM metrics:', error);
        res.status(500).json({ message: 'Error fetching LLM metrics' });
    }
};

// @desc    Live test connection to an LLM provider/model
// @route   POST /api/admin/llm/test
export const testLLMConfig = async (req: Request, res: Response) => {
    try {
        const result = await llmService.testConnection(req.body);
        res.json(result);
    } catch (error: any) {
        res.status(500).json({
            success: false,
            latencyMs: 0,
            responseText: '',
            tokensUsed: 0,
            error: error.message || 'Failed to execute LLM test'
        });
    }
};

// @desc    Create or update dynamic feature LLM configuration
// @route   POST /api/admin/llm/feature-config
export const createOrUpdateLLMFeatureConfig = async (req: Request, res: Response) => {
    try {
        const { featureName, provider, model, apiKey, baseUrl, temperature, maxTokens, systemPrompt, description } = req.body;
        
        if (!featureName) {
            return res.status(400).json({ message: 'Feature name is required' });
        }

        const normalizedKey = featureName.startsWith('LLM_CONFIG_') 
            ? featureName.toUpperCase() 
            : `LLM_CONFIG_${featureName.toUpperCase().replace(/\s+/g, '_')}`;

        const valueObject = {
            provider: provider || 'openai',
            model: model || 'gpt-4o',
            apiKey: apiKey || '',
            baseUrl: baseUrl || '',
            temperature: typeof temperature === 'number' ? temperature : 0.7,
            maxTokens: typeof maxTokens === 'number' ? maxTokens : 4000,
            systemPrompt: systemPrompt || ''
        };

        const config = await SystemConfig.findOneAndUpdate(
            { key: normalizedKey },
            { 
                key: normalizedKey, 
                value: valueObject, 
                category: 'system', 
                description: description || `LLM Endpoint Configuration for ${featureName}` 
            },
            { new: true, upsert: true }
        );

        res.json({ message: 'LLM Feature endpoint updated successfully', config });
    } catch (error: any) {
        console.error('Error saving LLM feature config:', error);
        res.status(500).json({ message: 'Error saving LLM feature configuration' });
    }
};

export const DEFAULT_FEATURE_FLAGS = {
    user: {
        document_generator: true,
        document_review: true,
        my_documents: true,
        digital_signature: true,
        legal_research: true,
        lawyer_directory: true,
        case_management: true,
        live_consultations: true,
        billing_plans: true,
        support_tickets: true,
    },
    lawyer: {
        bookings: true,
        live_consultations: true,
        case_management: true,
        subscription: true,
        payments: true,
        blog_posts: true,
        support: true,
        website_content: true,
    }
};

export const getFeatureFlags = async (_req: Request, res: Response) => {
    try {
        const config = await SystemConfig.findOne({ key: 'FEATURE_ACCESS_CONTROL' }).lean();
        const saved = (config?.value && typeof config.value === 'object') ? config.value : {};
        const merged = {
            user: { ...DEFAULT_FEATURE_FLAGS.user, ...(saved.user || {}) },
            lawyer: { ...DEFAULT_FEATURE_FLAGS.lawyer, ...(saved.lawyer || {}) }
        };
        res.json({ success: true, data: merged, updatedAt: config?.updatedAt || null });
    } catch (error: any) {
        console.error('Error fetching feature flags:', error);
        res.status(500).json({ success: false, message: 'Error fetching feature access controls' });
    }
};

export const updateFeatureFlags = async (req: Request, res: Response) => {
    try {
        const { user = {}, lawyer = {} } = req.body || {};

        const sanitizeMap = (defaults: Record<string, boolean>, incoming: Record<string, any>) => {
            const result: Record<string, boolean> = {};
            for (const key of Object.keys(defaults)) {
                result[key] = typeof incoming[key] === 'boolean' ? incoming[key] : defaults[key];
            }
            return result;
        };

        const existing = await SystemConfig.findOne({ key: 'FEATURE_ACCESS_CONTROL' }).lean();
        const prevValue = (existing?.value && typeof existing.value === 'object') ? existing.value : {};

        const nextValue = {
            user: sanitizeMap(DEFAULT_FEATURE_FLAGS.user, { ...(prevValue.user || {}), ...user }),
            lawyer: sanitizeMap(DEFAULT_FEATURE_FLAGS.lawyer, { ...(prevValue.lawyer || {}), ...lawyer })
        };

        const updated = await SystemConfig.findOneAndUpdate(
            { key: 'FEATURE_ACCESS_CONTROL' },
            {
                key: 'FEATURE_ACCESS_CONTROL',
                value: nextValue,
                category: 'system',
                description: 'Global feature visibility & access control for User and Lawyer panels'
            },
            { new: true, upsert: true }
        );

        res.json({
            success: true,
            message: 'Feature access controls updated successfully',
            data: updated.value,
            updatedAt: updated.updatedAt
        });
    } catch (error: any) {
        console.error('Error updating feature flags:', error);
        res.status(500).json({ success: false, message: 'Error updating feature access controls' });
    }
};



