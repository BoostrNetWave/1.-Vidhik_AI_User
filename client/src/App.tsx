import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import ErrorBoundary from './components/common/ErrorBoundary'
import SignIn from './pages/auth/SignIn'
import SignUp from './pages/auth/SignUp'
import VerifyEmail from './pages/auth/VerifyEmail'
import Dashboard from './pages/Dashboard'
import NotificationsPage from './pages/NotificationsPage'
import DocumentGeneratorPage from './pages/documents/DocumentGeneratorPage'
import DocumentGenerationPage from './pages/documents/DocumentGenerationPage'
import EmploymentAgreement from './pages/documents/EmploymentAgreement'
import ConsultantAgreement from './pages/documents/ConsultantAgreement'
import NDAAgreement from './pages/documents/ip/NDAAgreement'
import OfferLetterAgreement from './pages/documents/employment/OfferLetterAgreement'
import ShareSubscriptionAgreement from './pages/documents/corporate/ShareSubscriptionAgreement'
import BoardResolutionAgreement from './pages/documents/corporate/BoardResolutionAgreement'
import MOAAgreement from './pages/documents/corporate/MOAAgreement'
import ArticlesOfAssociationAgreement from './pages/documents/corporate/ArticlesOfAssociationAgreement'
import ShareholderResolutionAgreement from './pages/documents/corporate/ShareholderResolutionAgreement'
import NoticeBoardMeetingAgreement from './pages/documents/corporate/NoticeBoardMeetingAgreement'
import CopyrightAssignmentAgreement from './pages/documents/ip/CopyrightAssignmentAgreement'
import MinutesBoardMeetingAgreement from './pages/documents/corporate/MinutesBoardMeetingAgreement'
import DirectorAppointmentAgreement from './pages/documents/corporate/DirectorAppointmentAgreement'
import DirectorResignationAgreement from './pages/documents/corporate/DirectorResignationAgreement'
import CorporateAuthorizationLetterAgreement from './pages/documents/corporate/CorporateAuthorizationLetterAgreement'
import PowerOfAttorneyCorporateAgreement from './pages/documents/corporate/PowerOfAttorneyCorporateAgreement'
import ConvertibleNoteAgreement from './pages/documents/corporate/ConvertibleNoteAgreement'
import ESOPPlanAgreement from './pages/documents/corporate/ESOPPlanAgreement'
import DynamicDocumentGenerator from './pages/documents/DynamicDocumentGenerator'


import ServiceAgreement from './pages/documents/commercial/ServiceAgreement'
import MSAAgreement from './pages/documents/commercial/MSAAgreement'
import CommercialLeaseAgreement from './pages/documents/realestate/CommercialLeaseAgreement'
import ResidentialLeaseAgreement from './pages/documents/realestate/ResidentialLeaseAgreement'
import DocumentHub from './pages/documents/DocumentHub'
import MyDocuments from './pages/documents/MyDocuments'
import DocumentReviewPage from './pages/documents/DocumentReviewPage'
import ReviewConsultationRoom from './pages/documents/ReviewConsultationRoom'
import LegalResearchPage from './pages/research/LegalResearchPage'
import AILawyerList from './pages/AILawyerList'
import LawyerProfile from './pages/LawyerProfile'
import LawyerBooking from './pages/LawyerBooking'
import LawyerBookingSuccess from './pages/LawyerBookingSuccess'
import BillingPlans from './pages/BillingPlans'
import BillingCheckout from './pages/BillingCheckout'
import SettingsPage from './pages/SettingsPage'
import AdminSettings from './pages/admin/AdminSettings'
import CasesPage from './pages/CasesPage'
import AdminProtectedRoute from './components/auth/AdminProtectedRoute'
import ConsultationMeeting from './pages/ConsultationMeeting'
import ConsultationsPage from './pages/ConsultationsPage'
import ConsultationRoom from './pages/ConsultationRoom'
import MySupportTicketsPage from './pages/support/MySupportTicketsPage'
import DocumentViewPage from './pages/DocumentViewPage'
import ContactUs from './pages/ContactUs'
import PublicSignDocument from './pages/documents/PublicSignDocument'
import { FeatureAccessProvider, FeatureGuard } from './context/FeatureAccessContext'

import { useEffect } from 'react'
import { getSocket, registerSocketUser, disconnectSocket } from './lib/socket'

function App() {
    useEffect(() => {
        const userDataStr = localStorage.getItem('user_profile_data');
        if (userDataStr) {
            try {
                const user = JSON.parse(userDataStr);
                if (user) {
                    registerSocketUser(user);
                    const socket = getSocket();
                    
                    socket.on('USER_SUSPENDED', (data) => {
                        toast.error(data.message || 'Your account has been suspended.');
                        localStorage.clear();
                        window.location.href = '/user/login';
                    });

                    socket.on('USER_VERIFICATION_REVOKED', (data) => {
                        toast.error(data.message || 'Please re-verify your account.');
                    });

                    socket.on('SUBSCRIPTION_UPDATED', (data) => {
                        toast.success(`Subscription updated to ${data.subscription} plan! You now have ${data.aiCredits ?? data.monthlyCredits ?? 'updated'} AI credits.`, {
                            id: 'sub-update-toast',
                            duration: 5000
                        });
                        const currentProfile = JSON.parse(localStorage.getItem('user_profile_data') || '{}');
                        const updatedUser = { 
                            ...currentProfile, 
                            subscription: data.subscription,
                            monthlyCredits: data.monthlyCredits,
                            extraCredits: data.extraCredits,
                            aiCredits: data.aiCredits
                        };
                        localStorage.setItem('user_profile_data', JSON.stringify(updatedUser));
                        localStorage.setItem('vidhik_user_data', JSON.stringify(updatedUser));
                        // Notify all listeners (storage event + custom event for same-tab refresh)
                        window.dispatchEvent(new Event('storage'));
                        window.dispatchEvent(new CustomEvent('subscription_updated', { detail: data }));
                    });
                }
            } catch (e) {
                console.error("Error parsing user data for socket:", e);
            }
        }
        return () => {
            disconnectSocket();
        };
    }, []);

    return (
        <BrowserRouter basename="/user">
            <FeatureAccessProvider>
            <ErrorBoundary>
            <Routes>
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<SignIn />} />
                <Route path="/signup" element={<SignUp />} />
                <Route path="/verify-otp" element={<VerifyEmail />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/document-generator" element={<FeatureGuard featureKey="document_generator"><DocumentGeneratorPage /></FeatureGuard>} />
                <Route path="/document/create" element={<FeatureGuard featureKey="document_generator"><DocumentGenerationPage /></FeatureGuard>} />

                {/* Document Hub - Browse all document types */}
                <Route path="/documents" element={<FeatureGuard featureKey="document_generator"><DocumentHub /></FeatureGuard>} />
                <Route path="/documents/hub" element={<FeatureGuard featureKey="document_generator"><DocumentHub /></FeatureGuard>} />
                <Route path="/documents/workspace" element={<FeatureGuard featureKey="my_documents"><MyDocuments /></FeatureGuard>} />
                <Route path="/documents/review" element={<FeatureGuard featureKey="document_review"><DocumentReviewPage /></FeatureGuard>} />
                <Route path="/document-reviews/:id/consultation" element={<FeatureGuard featureKey="document_review"><ReviewConsultationRoom /></FeatureGuard>} />
                <Route path="/document-reviews/:id/meet" element={<FeatureGuard featureKey="document_review"><ReviewConsultationRoom /></FeatureGuard>} />
                <Route path="/documents/reviews/:id/meet" element={<FeatureGuard featureKey="document_review"><ReviewConsultationRoom /></FeatureGuard>} />
                <Route path="/documents/reviews/:id/consultation" element={<FeatureGuard featureKey="document_review"><ReviewConsultationRoom /></FeatureGuard>} />
                <Route path="/documents/shared/:id" element={<DocumentReviewPage />} />
                <Route path="/sign/:token" element={<FeatureGuard featureKey="digital_signature"><PublicSignDocument /></FeatureGuard>} />
                <Route path="/workspace" element={<FeatureGuard featureKey="my_documents"><MyDocuments /></FeatureGuard>} />

                {/* Specific Document Generators */}
                <Route path="/documents/employment-contract-generator" element={<FeatureGuard featureKey="document_generator"><EmploymentAgreement /></FeatureGuard>} />
                <Route path="/documents/employment-contract" element={<FeatureGuard featureKey="document_generator"><EmploymentAgreement /></FeatureGuard>} />
                <Route path="/document/employment-contract" element={<FeatureGuard featureKey="document_generator"><EmploymentAgreement /></FeatureGuard>} />
                <Route path="/documents/consultant-agreement" element={<FeatureGuard featureKey="document_generator"><ConsultantAgreement /></FeatureGuard>} />
                <Route path="/documents/nda" element={<FeatureGuard featureKey="document_generator"><NDAAgreement /></FeatureGuard>} />
                <Route path="/documents/offer-letter" element={<FeatureGuard featureKey="document_generator"><OfferLetterAgreement /></FeatureGuard>} />
                <Route path="/documents/share-subscription" element={<FeatureGuard featureKey="document_generator"><ShareSubscriptionAgreement /></FeatureGuard>} />
                <Route path="/documents/board-resolution" element={<FeatureGuard featureKey="document_generator"><BoardResolutionAgreement /></FeatureGuard>} />
                <Route path="/documents/moa" element={<FeatureGuard featureKey="document_generator"><MOAAgreement /></FeatureGuard>} />
                <Route path="/documents/aoa" element={<FeatureGuard featureKey="document_generator"><ArticlesOfAssociationAgreement /></FeatureGuard>} />
                <Route path="/documents/shareholder-resolution" element={<FeatureGuard featureKey="document_generator"><ShareholderResolutionAgreement /></FeatureGuard>} />
                <Route path="/documents/notice-board-meeting" element={<FeatureGuard featureKey="document_generator"><NoticeBoardMeetingAgreement /></FeatureGuard>} />
                <Route path="/documents/copyright-assignment" element={<FeatureGuard featureKey="document_generator"><CopyrightAssignmentAgreement /></FeatureGuard>} />
                <Route path="/documents/minutes-board-meeting" element={<FeatureGuard featureKey="document_generator"><MinutesBoardMeetingAgreement /></FeatureGuard>} />
                <Route path="/documents/director-appointment" element={<FeatureGuard featureKey="document_generator"><DirectorAppointmentAgreement /></FeatureGuard>} />
                <Route path="/documents/director-resignation" element={<FeatureGuard featureKey="document_generator"><DirectorResignationAgreement /></FeatureGuard>} />
                <Route path="/documents/corporate-authorization-letter" element={<FeatureGuard featureKey="document_generator"><CorporateAuthorizationLetterAgreement /></FeatureGuard>} />
                <Route path="/documents/power-of-attorney-corporate" element={<FeatureGuard featureKey="document_generator"><PowerOfAttorneyCorporateAgreement /></FeatureGuard>} />
                <Route path="/documents/convertible-note" element={<FeatureGuard featureKey="document_generator"><ConvertibleNoteAgreement /></FeatureGuard>} />
                <Route path="/documents/esop-plan" element={<FeatureGuard featureKey="document_generator"><ESOPPlanAgreement /></FeatureGuard>} />
                <Route path="/documents/generate/:docId" element={<FeatureGuard featureKey="document_generator"><DynamicDocumentGenerator /></FeatureGuard>} />


                <Route path="/documents/service-agreement" element={<FeatureGuard featureKey="document_generator"><ServiceAgreement /></FeatureGuard>} />
                <Route path="/documents/msa" element={<FeatureGuard featureKey="document_generator"><MSAAgreement /></FeatureGuard>} />
                <Route path="/documents/commercial-lease" element={<FeatureGuard featureKey="document_generator"><CommercialLeaseAgreement /></FeatureGuard>} />
                <Route path="/documents/residential-lease" element={<FeatureGuard featureKey="document_generator"><ResidentialLeaseAgreement /></FeatureGuard>} />
                <Route path="/research" element={<FeatureGuard featureKey="legal_research"><LegalResearchPage /></FeatureGuard>} />
                <Route path="/lawyers" element={<FeatureGuard featureKey="lawyer_directory"><AILawyerList /></FeatureGuard>} />
                <Route path="/lawyers/:id" element={<FeatureGuard featureKey="lawyer_directory"><LawyerProfile /></FeatureGuard>} />
                <Route path="/lawyers/booking/:id" element={<FeatureGuard featureKey="lawyer_directory"><LawyerBooking /></FeatureGuard>} />
                <Route path="/lawyers/booking-success" element={<FeatureGuard featureKey="lawyer_directory"><LawyerBookingSuccess /></FeatureGuard>} />
                <Route path="/cases" element={<FeatureGuard featureKey="case_management"><CasesPage /></FeatureGuard>} />
                <Route path="/cases/:id" element={<FeatureGuard featureKey="case_management"><CasesPage /></FeatureGuard>} />
                <Route path="/cases/:id/meet" element={<FeatureGuard featureKey="case_management"><ConsultationMeeting /></FeatureGuard>} />
                <Route path="/cases/:id/consultation" element={<FeatureGuard featureKey="case_management"><ConsultationMeeting /></FeatureGuard>} />
                <Route path="/consultations" element={<FeatureGuard featureKey="live_consultations"><ConsultationsPage /></FeatureGuard>} />
                <Route path="/consultations/:id/meet" element={<FeatureGuard featureKey="live_consultations"><ConsultationRoom /></FeatureGuard>} />
                <Route path="/consultations/:id/consultation" element={<FeatureGuard featureKey="live_consultations"><ConsultationRoom /></FeatureGuard>} />
                <Route path="/consultation-room/:id" element={<FeatureGuard featureKey="live_consultations"><ConsultationRoom /></FeatureGuard>} />
                <Route path="/billing" element={<FeatureGuard featureKey="billing_plans"><BillingPlans /></FeatureGuard>} />
                <Route path="/billing/checkout" element={<FeatureGuard featureKey="billing_plans"><BillingCheckout /></FeatureGuard>} />
                <Route path="/contact" element={<ContactUs />} />
                <Route path="/contact-us" element={<ContactUs />} />
                <Route path="/support" element={<FeatureGuard featureKey="support_tickets"><MySupportTicketsPage /></FeatureGuard>} />
                <Route path="/support/tickets" element={<FeatureGuard featureKey="support_tickets"><MySupportTicketsPage /></FeatureGuard>} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/admin" element={
                    <AdminProtectedRoute>
                        <AdminSettings />
                    </AdminProtectedRoute>
                } />
                <Route path="/admin/:tab" element={
                    <AdminProtectedRoute>
                        <AdminSettings />
                    </AdminProtectedRoute>
                } />
                
                <Route path="/uploads/:filename" element={<DocumentViewPage />} />
                <Route path="/uploads/*" element={<DocumentViewPage />} />
                <Route path="/user/uploads/:filename" element={<DocumentViewPage />} />
                <Route path="/user/uploads/*" element={<DocumentViewPage />} />
                
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </ErrorBoundary>
            </FeatureAccessProvider>
            <Toaster position="top-center" />
        </BrowserRouter>
    )
}

export default App
