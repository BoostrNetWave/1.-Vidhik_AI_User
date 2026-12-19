import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { 
    Gavel, 
    Send, 
    ShieldCheck, 
    Clock, 
    Phone, 
    FileText, 
    AlertCircle, 
    CheckCircle2, 
    Loader2,
    CreditCard
} from 'lucide-react';
import { toast } from 'sonner';
import { documentReviewService, IDocumentReviewRequest } from '@/services/documentReviewService';
import { launchRazorpayCheckout } from '@/services/razorpayHelper';

interface RequestLawyerReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    documentTitle: string;
    documentType: string;
    originalContent: string;
    documentId?: string;
    onRequestSubmitted?: (request: IDocumentReviewRequest) => void;
}

export function RequestLawyerReviewModal({
    isOpen,
    onClose,
    documentTitle,
    documentType,
    originalContent,
    documentId,
    onRequestSubmitted
}: RequestLawyerReviewModalProps) {
    const [userNotes, setUserNotes] = useState('');
    const [userPhone, setUserPhone] = useState(() => {
        try {
            const u = JSON.parse(localStorage.getItem('user_profile_data') || '{}');
            return u.phone || '';
        } catch {
            return '';
        }
    });
    const [urgency, setUrgency] = useState<'standard' | 'urgent'>('standard');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!userNotes.trim()) {
            toast.error('Please describe what specific clauses or changes you want the lawyer to review.');
            return;
        }

        if (!originalContent || !originalContent.trim()) {
            toast.error('Document content is empty. Please generate the document first.');
            return;
        }

        try {
            setIsSubmitting(true);
            const res = await documentReviewService.createRequest({
                documentTitle,
                documentType,
                originalContent,
                userNotes: userNotes.trim(),
                urgency,
                documentId,
                userPhone: userPhone.trim()
            });

            if (res.success && res.data) {
                const createdRequest = res.data;
                if (onRequestSubmitted) {
                    onRequestSubmitted(createdRequest);
                }
                setUserNotes('');
                onClose();

                // Immediately trigger Razorpay payment for fixed fee of ₹300
                toast.info("Opening Razorpay payment gateway for review fee (₹300)...");
                try {
                    const orderRes = await documentReviewService.createPaymentOrder(createdRequest._id);
                    if (orderRes.success && orderRes.order) {
                        const userProfile = JSON.parse(localStorage.getItem('user_profile_data') || '{}');
                        await launchRazorpayCheckout({
                            order: {
                                id: orderRes.order.id,
                                amount: orderRes.order.amount,
                                currency: orderRes.order.currency || 'INR',
                                keyId: orderRes.keyId,
                                name: 'Vidhik AI',
                                description: `Lawyer Review: ${documentTitle} (${createdRequest.requestId})`,
                                prefill: {
                                    name: userProfile.fullName || userProfile.name || createdRequest.userName,
                                    email: userProfile.email || createdRequest.userEmail,
                                    contact: userPhone || userProfile.phone || createdRequest.userPhone || ''
                                },
                                theme: { color: '#4f46e5' }
                            },
                            onSuccess: async (paymentResp) => {
                                toast.loading("Verifying payment with Razorpay...", { id: 'modal-payment-verify' });
                                try {
                                    const verifyRes = await documentReviewService.verifyPayment(createdRequest._id, {
                                        razorpay_order_id: paymentResp.razorpay_order_id,
                                        razorpay_payment_id: paymentResp.razorpay_payment_id,
                                        razorpay_signature: paymentResp.razorpay_signature
                                    });
                                    toast.dismiss('modal-payment-verify');
                                    if (verifyRes.success && verifyRes.data) {
                                        toast.success("Payment verified! Your document is now being reviewed by our expert lawyer.");
                                        if (onRequestSubmitted) {
                                            onRequestSubmitted(verifyRes.data);
                                        }
                                    } else {
                                        toast.error(verifyRes.message || "Payment verification failed.");
                                    }
                                } catch (verErr: any) {
                                    toast.dismiss('modal-payment-verify');
                                    toast.error(verErr?.response?.data?.message || "Failed to verify payment signature.");
                                }
                            },
                            onError: () => {
                                toast.info("Payment window closed. You can complete the ₹300 payment anytime from your dashboard.");
                            },
                            onDismiss: () => {
                                toast.info("Payment window closed. You can complete the ₹300 payment anytime from your dashboard.");
                            }
                        });
                    }
                } catch (payInitErr) {
                    console.warn("Could not auto-open Razorpay:", payInitErr);
                    toast.success("Review request submitted! You can complete the ₹300 payment from your dashboard.");
                }
            } else {
                toast.error(res.message || 'Failed to submit review request.');
            }
        } catch (error: any) {
            console.error('Error submitting review request:', error);
            toast.error(error?.response?.data?.message || 'Failed to submit review request. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl">
                <DialogHeader className="space-y-2 border-b pb-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                            <div className="h-10 w-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                                <Gavel className="h-5 w-5" />
                            </div>
                            <div>
                                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                                    Request Expert Lawyer Review
                                </DialogTitle>
                                <DialogDescription className="text-xs text-muted-foreground">
                                    Have a verified advocate review, amend, and legally validate your generated contract.
                                </DialogDescription>
                            </div>
                        </div>
                        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white font-bold text-xs px-3 py-1 shadow-xs">
                            Fixed Fee: ₹300 INR
                        </Badge>
                    </div>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-5 py-2">
                    {/* Document summary badge */}
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <FileText className="h-5 w-5 text-indigo-600 shrink-0" />
                            <div>
                                <p className="text-xs font-semibold text-foreground line-clamp-1">{documentTitle}</p>
                                <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{documentType}</p>
                            </div>
                        </div>
                        <Badge variant="outline" className="text-xs font-bold bg-white text-zinc-900 border-slate-300">
                            AI Generated Draft
                        </Badge>
                    </div>

                    {/* How It Works Explainer */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-zinc-900 space-y-1.5">
                        <div className="flex items-center justify-between font-bold text-zinc-900">
                            <div className="flex items-center gap-1.5">
                                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                                How the Lawyer Review Workflow Works:
                            </div>
                            <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                Fixed: ₹300
                            </span>
                        </div>
                        <p className="text-[11.5px] leading-relaxed text-indigo-900/90">
                            1. Submit your specific instructions and clauses to examine.<br/>
                            2. Pay the standard fixed fee of <strong>₹300 INR</strong> securely via Razorpay.<br/>
                            3. A verified advocate reviews, amends, and delivers the finalized contract to your workspace.
                        </p>
                    </div>

                    {/* Review Instructions */}
                    <div className="space-y-2">
                        <Label htmlFor="review-notes" className="text-xs font-bold text-foreground flex items-center justify-between">
                            <span>Specific Instructions &amp; What to Review / Change *</span>
                            <span className="text-[10px] text-muted-foreground font-normal">Required</span>
                        </Label>
                        <Textarea
                            id="review-notes"
                            rows={4}
                            required
                            value={userNotes}
                            onChange={(e) => setUserNotes(e.target.value)}
                            placeholder="e.g. Please check if the non-compete clause is legally enforceable, verify liability caps, and insert missing indemnification provisions."
                            className="text-xs resize-none rounded-xl bg-white border-slate-200 focus:border-indigo-500"
                        />
                    </div>

                    {/* Contact Phone & Urgency */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="user-phone" className="text-xs font-bold text-foreground flex items-center gap-1">
                                <Phone className="h-3.5 w-3.5 text-indigo-600" />
                                Contact Phone
                            </Label>
                            <Input
                                id="user-phone"
                                type="tel"
                                value={userPhone}
                                onChange={(e) => setUserPhone(e.target.value)}
                                placeholder="+91 98765 43210"
                                className="h-10 text-xs rounded-xl"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="review-urgency" className="text-xs font-bold text-foreground flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-indigo-600" />
                                Timeline Preference
                            </Label>
                            <select
                                id="review-urgency"
                                value={urgency}
                                onChange={(e: any) => setUrgency(e.target.value)}
                                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            >
                                <option value="standard">Standard (24–48 Hours)</option>
                                <option value="urgent">Express Priority (Within 12–24 Hours)</option>
                            </select>
                        </div>
                    </div>

                    <div className="pt-2 text-[11px] text-slate-500 flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>Secure 256-bit encrypted payment via Razorpay. Flat ₹300 per document review.</span>
                    </div>

                    <DialogFooter className="pt-3 border-t flex flex-col sm:flex-row gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={isSubmitting}
                            className="rounded-xl text-xs h-10"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={isSubmitting}
                            className="rounded-xl text-xs h-10 bg-zinc-900 hover:bg-zinc-800 text-white font-bold gap-2 shadow-sm"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Processing...
                                </>
                            ) : (
                                <>
                                    <CreditCard className="h-4 w-4" />
                                    Proceed to Pay ₹300
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

