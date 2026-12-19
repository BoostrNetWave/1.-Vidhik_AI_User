import React, { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DocumentPreview } from '@/components/documents/DocumentPreview';
import { DigitalSignatureModal } from '@/components/documents/DigitalSignatureModal';
import {
    PenTool,
    CheckCircle2,
    Clock,
    ShieldCheck,
    Download,
    Loader2,
    AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';

interface PartySummary {
    fieldId: string;
    label: string;
    signerName: string;
    role: string;
    status: 'pending' | 'signed';
    signedAt?: string;
    isCurrentParty: boolean;
}

export default function PublicSignDocument() {
    const { token } = useParams<{ token: string }>();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [documentTitle, setDocumentTitle] = useState('');
    const [content, setContent] = useState('');
    const [requestStatus, setRequestStatus] = useState('');
    const [field, setField] = useState<any>(null);
    const [parties, setParties] = useState<PartySummary[]>([]);
    const [isSignModalOpen, setIsSignModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const previewContainerRef = useRef<HTMLDivElement | null>(null);

    const loadSession = async () => {
        if (!token) return;
        setLoading(true);
        setError(null);
        try {
            const res = await api.get(`/signatures/public/${token}`);
            if (res.data?.success) {
                const d = res.data.data;
                setDocumentTitle(d.documentTitle);
                setContent(d.content);
                setRequestStatus(d.requestStatus);
                setField(d.field);
                setParties(d.allFieldsSummary || []);
            } else {
                setError('Signing link is invalid or expired.');
            }
        } catch (err: any) {
            setError(err.response?.data?.message || 'Unable to load signing session.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadSession();
    }, [token]);

    // Highlight and make the current party's pending signature box clickable
    useEffect(() => {
        const container = previewContainerRef.current;
        if (!container || !field || field.status !== 'pending') return;

        const targetEl = container.querySelector(`.vidhik-sig-overlay[data-field-id="${field.fieldId}"]`) as HTMLElement | null;
        if (!targetEl) return;

        targetEl.style.cursor = 'pointer';
        targetEl.style.outline = '2.5px solid #4f46e5';
        targetEl.style.outlineOffset = '3px';
        targetEl.style.borderRadius = '10px';
        targetEl.title = 'Click here to add your digital signature';

        const onClick = () => setIsSignModalOpen(true);
        targetEl.addEventListener('click', onClick);
        return () => targetEl.removeEventListener('click', onClick);
    }, [content, field]);

    const handleSubmitSignature = async (signatureHtml: string, _slotId?: string, meta?: any) => {
        if (!token) return;
        setIsSubmitting(true);
        try {
            const res = await api.post(`/signatures/public/${token}/sign`, {
                signatureHtml,
                signerName: meta?.signatoryName || field?.signerName,
                verificationId: meta?.verificationId || ''
            });
            if (res.data?.success) {
                setContent(res.data.data.content);
                setRequestStatus(res.data.data.requestStatus);
                setField((prev: any) => prev ? { ...prev, status: 'signed' } : prev);
                setParties(prev =>
                    prev.map(p => (p.isCurrentParty ? { ...p, status: 'signed' } : p))
                );
                toast.success(
                    res.data.data.allSigned
                        ? 'All parties have signed! Document finalized & saved.'
                        : 'Your digital signature has been applied & saved!'
                );
            }
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Failed to submit signature.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDownloadPDF = () => {
        if (!content) return;
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            toast.error('Please allow pop-ups to download PDF.');
            return;
        }
        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <meta charset="utf-8">
                    <title>${documentTitle || 'Signed Document'}</title>
                    <style>
                        @page { size: A4; margin: 20mm; }
                        body { font-family: 'Times New Roman', serif; color: #0f172a; line-height: 1.6; }
                        .vidhik-doc-canvas { position: relative; width: 100%; }
                        .vidhik-sig-overlay { position: absolute; z-index: 20; max-width: 280px; }
                        .vidhik-signature-block { page-break-inside: avoid; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
                        .vidhik-signature-block img { max-height: 65px; max-width: 220px; display: block; margin-bottom: 4px; }
                    </style>
                </head>
                <body>
                    ${content}
                    <script>window.onload = function() { window.print(); setTimeout(function() { window.close(); }, 500); };</script>
                </body>
            </html>
        `);
        printWindow.document.close();
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="flex flex-col items-center gap-3 text-slate-600">
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                    <p className="text-sm font-medium">Loading signing session...</p>
                </div>
            </div>
        );
    }

    if (error || !field) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-slate-200 p-6 text-center space-y-3">
                    <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
                    <h1 className="text-lg font-bold text-slate-900">Signing Link Unavailable</h1>
                    <p className="text-sm text-slate-600">{error || 'This signing link is invalid or has expired.'}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-100 flex flex-col">
            {/* Top Signing Bar */}
            <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs px-4 sm:px-8 py-3.5">
                <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                            <ShieldCheck className="h-5 w-5 text-indigo-600 shrink-0" />
                            <h1 className="text-base sm:text-lg font-bold text-slate-900">{documentTitle}</h1>
                            {field.status === 'signed' ? (
                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                                    Signed by You
                                </Badge>
                            ) : (
                                <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                                    Action Required: {field.label}
                                </Badge>
                            )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                            <span>Invited Signatory: <strong className="text-slate-800">{field.signerName}</strong></span>
                            <span>•</span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {parties.map((p) => (
                                    <span
                                        key={p.fieldId}
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                            p.status === 'signed'
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                        }`}
                                    >
                                        {p.status === 'signed' ? (
                                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                        ) : (
                                            <Clock className="h-3 w-3 text-amber-500" />
                                        )}
                                        {p.signerName}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleDownloadPDF}
                            className="gap-1.5 text-xs h-9"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Download PDF
                        </Button>
                        {field.status === 'pending' && (
                            <Button
                                type="button"
                                size="sm"
                                disabled={isSubmitting}
                                onClick={() => setIsSignModalOpen(true)}
                                className="gap-1.5 text-xs h-9 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold shadow-sm"
                            >
                                {isSubmitting ? (
                                    <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Submitting...</>
                                ) : (
                                    <><PenTool className="h-3.5 w-3.5" /> Sign Document Now</>
                                )}
                            </Button>
                        )}
                    </div>
                </div>
            </header>

            {field.status === 'pending' && (
                <div className="bg-zinc-900 text-white px-4 py-2 text-center text-xs font-medium">
                    Click the highlighted signature box on the document or click <strong>Sign Document Now</strong> above to place your signature.
                </div>
            )}

            {requestStatus === 'completed' && (
                <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 text-center text-xs text-emerald-900 font-semibold flex items-center justify-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    All required signatures have been collected and the final signed document has been saved.
                </div>
            )}

            {/* Document Preview */}
            <main ref={previewContainerRef} className="flex-1">
                <DocumentPreview content={content} />
            </main>

            <DigitalSignatureModal
                isOpen={isSignModalOpen}
                onClose={() => setIsSignModalOpen(false)}
                hidePlacementSelector={true}
                submitLabel="Apply & Submit Signature"
                defaultName={field.signerName}
                defaultDesignation={field.label}
                onInsertSignature={handleSubmitSignature}
            />
        </div>
    );
}
