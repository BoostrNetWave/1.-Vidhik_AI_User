import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    PenTool,
    Type,
    UploadCloud,
    Eraser,
    RotateCcw,
    Users,
    Plus,
    Trash2,
    Check,
    Copy,
    Share2,
    Mail,
    CheckCircle2,
    Clock,
    Loader2,
    ChevronDown,
    ChevronUp,
    Maximize2
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { formatToLegalHtml } from "@/components/documents/DocumentPreview";
import {
    PlacedSignatureField,
    extractSignatureOverlays,
    renderDocumentWithSignatureOverlays
} from "@/lib/signatureUtils";

interface ShareLinkInfo {
    fieldId: string;
    signerName: string;
    signerEmail?: string;
    role: string;
    label: string;
    status: string;
    signingUrl: string;
}

interface SignaturePlacementStudioProps {
    isOpen: boolean;
    onClose: () => void;
    documentId?: string;
    documentTitle: string;
    documentType?: string;
    documentContent: string;
    formData?: Record<string, any>;
    defaultOwnerName?: string;
    onApplyDocumentHtml: (updatedHtml: string, savedDocId?: string) => void;
}

type SignatureMode = 'draw' | 'type' | 'upload';

const SIGNATURE_FONTS = [
    { id: 'dancing', name: 'Classic Script', font: "'Dancing Script', cursive" },
    { id: 'greatvibes', name: 'Formal Script', font: "'Great Vibes', cursive" },
    { id: 'alexbrush', name: 'Brush Script', font: "'Alex Brush', cursive" },
    { id: 'playfair', name: 'Editorial Italic', font: "'Playfair Display', serif", italic: true }
];

const PEN_COLORS = [
    { label: 'Classic Black', value: '#0f172a' },
    { label: 'Deep Navy', value: '#1e3a8a' },
];

const PARTY_ROLES = [
    { value: 'partner', label: 'Business Partner' },
    { value: 'client', label: 'Client' },
    { value: 'employee', label: 'Employee' },
    { value: 'authorized_member', label: 'Authorized Member' },
    { value: 'witness', label: 'Witness' },
    { value: 'party', label: 'Other Party' }
];

const A4_PAGE_HEIGHT_PX = 1122;

async function renderTypedSignatureToDataUrl(
    text: string,
    fontFamily: string,
    color: string,
    italic?: boolean
): Promise<string | null> {
    try {
        if (document.fonts?.ready) {
            await document.fonts.ready;
        }
        const dpr = 2;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        const fontSpec = `${italic ? 'italic ' : ''}600 48px ${fontFamily}`;
        ctx.font = fontSpec;
        const metrics = ctx.measureText(text);
        const cssWidth = Math.min(460, Math.max(150, Math.ceil(metrics.width) + 28));
        const cssHeight = 88;

        canvas.width = cssWidth * dpr;
        canvas.height = cssHeight * dpr;
        ctx.scale(dpr, dpr);

        ctx.clearRect(0, 0, cssWidth, cssHeight);
        ctx.font = fontSpec;
        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';

        if (metrics.width > cssWidth - 16) {
            const scale = (cssWidth - 16) / metrics.width;
            const adjustedSize = Math.max(22, Math.floor(48 * scale));
            ctx.font = `${italic ? 'italic ' : ''}600 ${adjustedSize}px ${fontFamily}`;
        }

        ctx.fillText(text, 6, cssHeight / 2);
        return canvas.toDataURL('image/png');
    } catch {
        return null;
    }
}

export const SignaturePlacementStudio: React.FC<SignaturePlacementStudioProps> = ({
    isOpen,
    onClose,
    documentId,
    documentTitle,
    documentType = 'custom-document',
    documentContent,
    formData = {},
    defaultOwnerName = '',
    onApplyDocumentHtml
}) => {
    const [baseHtml, setBaseHtml] = useState('');
    const [fields, setFields] = useState<PlacedSignatureField[]>([]);
    const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);

    // Inline Signature Creator State (No extra modal!)
    const [sigMode, setSigMode] = useState<SignatureMode>('draw');
    const [penColor, setPenColor] = useState('#0f172a');
    const [typedName, setTypedName] = useState(defaultOwnerName || '');
    const [selectedFont, setSelectedFont] = useState(SIGNATURE_FONTS[0].font);
    const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
    const [sigWidthPx, setSigWidthPx] = useState<number>(180);

    // Drawing Canvas Refs
    const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasDrawn, setHasDrawn] = useState(false);
    const [strokeHistory, setStrokeHistory] = useState<ImageData[]>([]);

    // Optional Other Parties (collapsed by default for simplicity)
    const [showOtherParties, setShowOtherParties] = useState(false);
    const [partyName, setPartyName] = useState('');
    const [partyRole, setPartyRole] = useState('partner');
    const [partyEmail, setPartyEmail] = useState('');
    const [sendEmails, setSendEmails] = useState(true);

    // Saving / Sharing
    const [isSaving, setIsSaving] = useState(false);
    const [shareLinks, setShareLinks] = useState<ShareLinkInfo[]>([]);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    // Document Canvas Drag & Resize Refs
    const docCanvasRef = useRef<HTMLDivElement | null>(null);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const [canvasHeight, setCanvasHeight] = useState(A4_PAGE_HEIGHT_PX);
    const [draggingFieldId, setDraggingFieldId] = useState<string | null>(null);
    const dragOffsetRef = useRef<{ offsetX: number; offsetY: number }>({ offsetX: 0, offsetY: 0 });
    const [resizingFieldId, setResizingFieldId] = useState<string | null>(null);
    const resizeStartRef = useRef<{ startX: number; startWidth: number }>({ startX: 0, startWidth: 180 });

    // Initialize studio state when opened
    useEffect(() => {
        if (!isOpen) return;
        const formatted = formatToLegalHtml(documentContent || '');
        const { baseHtml: cleanBase, existingOverlays } = extractSignatureOverlays(formatted);
        setBaseHtml(cleanBase);
        setFields(existingOverlays);

        if (defaultOwnerName && !typedName.trim()) {
            setTypedName(defaultOwnerName);
        }

        const firstOwner = existingOverlays.find(f => f.isOwner);
        if (firstOwner) {
            setSelectedFieldId(firstOwner.fieldId);
            if (firstOwner.widthPx) setSigWidthPx(firstOwner.widthPx);
        } else {
            setSelectedFieldId(null);
        }

        if (documentId) {
            api.get(`/signatures/document/${documentId}`)
                .then((res) => {
                    const reqData = res.data?.data;
                    if (reqData?.fields?.length) {
                        const origin = `${window.location.origin}${window.location.pathname.startsWith('/user') ? '/user' : ''}`;
                        const links: ShareLinkInfo[] = reqData.fields
                            .filter((f: any) => !f.isOwner)
                            .map((f: any) => ({
                                fieldId: f.fieldId,
                                signerName: f.signerName,
                                signerEmail: f.signerEmail,
                                role: f.role,
                                label: f.label,
                                status: f.status,
                                signingUrl: `${origin}/sign/${f.signingToken}`
                            }));
                        setShareLinks(links);
                        if (links.length > 0) setShowOtherParties(true);
                    } else {
                        setShareLinks([]);
                    }
                })
                .catch(() => setShareLinks([]));
        } else {
            setShareLinks([]);
        }
    }, [isOpen, documentContent, documentId]);

    // Initialize drawing canvas cleanly
    useEffect(() => {
        if (isOpen && sigMode === 'draw') {
            const timer = setTimeout(() => {
                const canvas = drawCanvasRef.current;
                if (!canvas) return;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                const width = canvas.offsetWidth || canvas.clientWidth || 310;
                const height = canvas.offsetHeight || canvas.clientHeight || 130;
                const dpr = window.devicePixelRatio || 1;
                canvas.width = width * dpr;
                canvas.height = height * dpr;
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

                ctx.strokeStyle = penColor;
                ctx.lineWidth = 2.4;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                setHasDrawn(false);
                setStrokeHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
            }, 120);
            return () => clearTimeout(timer);
        }
    }, [isOpen, sigMode]);

    // Measure document canvas height for page break guides
    useEffect(() => {
        if (!isOpen) return;
        const el = docCanvasRef.current;
        if (!el) return;
        const updateHeight = () => {
            setCanvasHeight(Math.max(A4_PAGE_HEIGHT_PX, el.scrollHeight || A4_PAGE_HEIGHT_PX));
        };
        updateHeight();
        const observer = new ResizeObserver(updateHeight);
        observer.observe(el);
        return () => observer.disconnect();
    }, [isOpen, baseHtml, fields]);

    // Drawing helpers
    const getCanvasCoords = (
        e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
        canvas: HTMLCanvasElement
    ) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
        const scaleX = rect.width > 0 ? (canvas.offsetWidth || rect.width) / rect.width : 1;
        const scaleY = rect.height > 0 ? (canvas.offsetHeight || rect.height) / rect.height : 1;
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY,
        };
    };

    const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        const canvas = drawCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        setIsDrawing(true);
        setHasDrawn(true);
        const { x, y } = getCanvasCoords(e, canvas);

        ctx.strokeStyle = penColor;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.01, y + 0.01);
        ctx.stroke();
    };

    const drawStroke = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        if (!isDrawing) return;
        const canvas = drawCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const { x, y } = getCanvasCoords(e, canvas);
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const stopDrawing = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        const canvas = drawCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        setStrokeHistory(prev => [...prev.slice(-10), snap]);
    };

    const clearDrawPad = () => {
        const canvas = drawCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasDrawn(false);
        setStrokeHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
    };

    const undoDrawStroke = () => {
        if (strokeHistory.length <= 1) {
            clearDrawPad();
            return;
        }
        const canvas = drawCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const next = strokeHistory.slice(0, -1);
        ctx.putImageData(next[next.length - 1], 0, 0);
        setStrokeHistory(next);
        if (next.length === 1) setHasDrawn(false);
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast.error("Please select a PNG, JPG, or SVG image");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error("Image must be under 5MB");
            return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => setUploadedImageUrl(ev.target?.result as string);
        reader.readAsDataURL(file);
    };

    // Build clean signature image HTML (NO box, NO extra text below signature)
    const buildSignatureImageHtml = async (): Promise<string | null> => {
        if (sigMode === 'draw') {
            if (!hasDrawn || !drawCanvasRef.current) {
                toast.error("Draw your signature on the pad first");
                return null;
            }
            const dataUrl = drawCanvasRef.current.toDataURL('image/png');
            return `<img src="${dataUrl}" class="sig-img" alt="Signature" style="width: 100%; height: auto; display: block; object-fit: contain;" />`;
        }

        if (sigMode === 'type') {
            const clean = typedName.trim();
            if (!clean) {
                toast.error("Type your name to create a signature");
                return null;
            }
            const fontMeta = SIGNATURE_FONTS.find(f => f.font === selectedFont);
            const png = await renderTypedSignatureToDataUrl(clean, selectedFont, penColor, fontMeta?.italic);
            if (png) {
                return `<img src="${png}" class="sig-img" alt="Signature" style="width: 100%; height: auto; display: block; object-fit: contain;" />`;
            }
            return `<span class="sig-typed" style="font-family: ${selectedFont}; font-size: 32px; line-height: 1.2; color: ${penColor}; display: block;">${clean}</span>`;
        }

        if (!uploadedImageUrl) {
            toast.error("Upload a signature image first");
            return null;
        }
        return `<img src="${uploadedImageUrl}" class="sig-img" alt="Signature" style="width: 100%; height: auto; display: block; object-fit: contain; mix-blend-mode: multiply;" />`;
    };

    const getVisibleYPercentAndPage = () => {
        const scroller = scrollContainerRef.current;
        const canvas = docCanvasRef.current;
        if (!scroller || !canvas) return { yPercent: 75, pageNumber: 1 };
        const viewCenter = scroller.scrollTop + Math.min(scroller.clientHeight * 0.45, 320);
        const totalH = Math.max(canvas.offsetHeight || A4_PAGE_HEIGHT_PX, A4_PAGE_HEIGHT_PX);
        return {
            yPercent: Math.min(90, Math.max(4, (viewCenter / totalH) * 100)),
            pageNumber: Math.max(1, Math.floor(viewCenter / A4_PAGE_HEIGHT_PX) + 1)
        };
    };

    // Place or update owner's signature directly on the document
    const handlePlaceMySignature = async () => {
        const sigHtml = await buildSignatureImageHtml();
        if (!sigHtml) return;

        const existingOwner = fields.find(f => f.isOwner);
        if (existingOwner) {
            setFields(prev =>
                prev.map(f =>
                    f.fieldId === existingOwner.fieldId
                        ? { ...f, signatureHtml: sigHtml, widthPx: sigWidthPx, status: 'signed', signerName: typedName.trim() || f.signerName }
                        : f
                )
            );
            setSelectedFieldId(existingOwner.fieldId);
            toast.success("Signature updated — drag or resize directly on the document!");
            return;
        }

        const { yPercent, pageNumber } = getVisibleYPercentAndPage();
        const newId = `owner-${Date.now().toString(36)}`;
        const newField: PlacedSignatureField = {
            fieldId: newId,
            role: 'owner',
            label: 'My Signature',
            signerName: typedName.trim() || defaultOwnerName || 'Signatory',
            isOwner: true,
            xPercent: 12,
            yPercent,
            widthPx: sigWidthPx,
            pageNumber,
            status: 'signed',
            signatureHtml: sigHtml
        };
        setFields(prev => [...prev, newField]);
        setSelectedFieldId(newId);
        toast.success("Signature placed! Drag it anywhere on the document and adjust size as needed.");
    };

    // Update size of selected field (or all owner fields) live
    const handleSizeChange = (newWidth: number) => {
        const clamped = Math.min(360, Math.max(40, newWidth));
        setSigWidthPx(clamped);
        setFields(prev =>
            prev.map(f => {
                if (selectedFieldId) {
                    return f.fieldId === selectedFieldId ? { ...f, widthPx: clamped } : f;
                }
                return f.isOwner ? { ...f, widthPx: clamped } : f;
            })
        );
    };

    // Add another party field
    const handleAddPartyBox = () => {
        if (!partyName.trim()) {
            toast.error("Please enter the party's name");
            return;
        }
        const roleObj = PARTY_ROLES.find(r => r.value === partyRole);
        const { yPercent, pageNumber } = getVisibleYPercentAndPage();
        const existingPartiesCount = fields.filter(f => !f.isOwner).length;
        const newId = `party-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

        const newField: PlacedSignatureField = {
            fieldId: newId,
            role: partyRole,
            label: roleObj?.label || 'Other Party',
            signerName: partyName.trim(),
            signerEmail: partyEmail.trim(),
            isOwner: false,
            xPercent: existingPartiesCount % 2 === 0 ? 52 : 12,
            yPercent,
            widthPx: 180,
            pageNumber,
            status: 'pending'
        };

        setFields(prev => [...prev, newField]);
        setSelectedFieldId(newId);
        setPartyName('');
        setPartyEmail('');
        toast.success(`Added field for ${newField.signerName}. Drag it to position.`);
    };

    // Dragging on document
    const startDrag = (e: React.MouseEvent | React.TouchEvent, fieldId: string) => {
        e.stopPropagation();
        setSelectedFieldId(fieldId);
        const field = fields.find(f => f.fieldId === fieldId);
        if (field?.widthPx) setSigWidthPx(field.widthPx);

        const canvas = docCanvasRef.current;
        if (!canvas || !field) return;
        const rect = canvas.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

        dragOffsetRef.current = {
            offsetX: clientX - rect.left - (field.xPercent / 100) * rect.width,
            offsetY: clientY - rect.top - (field.yPercent / 100) * rect.height
        };
        setDraggingFieldId(fieldId);
    };

    const startResize = (e: React.MouseEvent, fieldId: string) => {
        e.stopPropagation();
        const field = fields.find(f => f.fieldId === fieldId);
        if (!field) return;
        setSelectedFieldId(fieldId);
        resizeStartRef.current = {
            startX: e.clientX,
            startWidth: field.widthPx || 180
        };
        setResizingFieldId(fieldId);
    };

    const handleMoveDrag = useCallback((clientX: number, clientY: number) => {
        if (resizingFieldId) {
            const delta = clientX - resizeStartRef.current.startX;
            const nextWidth = Math.min(340, Math.max(80, Math.round(resizeStartRef.current.startWidth + delta)));
            setSigWidthPx(nextWidth);
            setFields(prev =>
                prev.map(f => (f.fieldId === resizingFieldId ? { ...f, widthPx: nextWidth } : f))
            );
            return;
        }

        if (!draggingFieldId || !docCanvasRef.current) return;
        const rect = docCanvasRef.current.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const rawLeft = clientX - rect.left - dragOffsetRef.current.offsetX;
        const rawTop = clientY - rect.top - dragOffsetRef.current.offsetY;

        const xPercent = Math.min(82, Math.max(1, (rawLeft / rect.width) * 100));
        const yPercent = Math.min(96, Math.max(1, (rawTop / rect.height) * 100));
        const pageNumber = Math.max(1, Math.floor(rawTop / A4_PAGE_HEIGHT_PX) + 1);

        setFields(prev =>
            prev.map(f =>
                f.fieldId === draggingFieldId ? { ...f, xPercent, yPercent, pageNumber } : f
            )
        );
    }, [draggingFieldId, resizingFieldId]);

    useEffect(() => {
        if (!draggingFieldId && !resizingFieldId) return;
        const onMouseMove = (e: MouseEvent) => handleMoveDrag(e.clientX, e.clientY);
        const onTouchMove = (e: TouchEvent) => {
            if (e.touches[0]) handleMoveDrag(e.touches[0].clientX, e.touches[0].clientY);
        };
        const onEnd = () => {
            setDraggingFieldId(null);
            setResizingFieldId(null);
        };
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onTouchMove);
        window.addEventListener('touchend', onEnd);
        return () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onEnd);
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('touchend', onEnd);
        };
    }, [draggingFieldId, resizingFieldId, handleMoveDrag]);

    // Apply & Save to My Documents (auto-places drawn/typed signature if user hasn't clicked Place yet)
    const handleApplyChanges = async () => {
        let workingFields = [...fields];

        if (workingFields.length === 0) {
            const sigHtml = await buildSignatureImageHtml();
            if (!sigHtml) return;
            const { yPercent, pageNumber } = getVisibleYPercentAndPage();
            workingFields = [{
                fieldId: `owner-${Date.now().toString(36)}`,
                role: 'owner',
                label: 'My Signature',
                signerName: typedName.trim() || defaultOwnerName || 'Signatory',
                isOwner: true,
                xPercent: 12,
                yPercent,
                widthPx: sigWidthPx,
                pageNumber,
                status: 'signed',
                signatureHtml: sigHtml
            }];
            setFields(workingFields);
        }

        setIsSaving(true);
        try {
            const finalHtml = renderDocumentWithSignatureOverlays(baseHtml, workingFields);
            // Update parent preview INSTANTLY before/alongside saving
            onApplyDocumentHtml(finalHtml, documentId);

            const user = JSON.parse(localStorage.getItem('user_profile_data') || '{}');
            const userId = user._id || user.id;

            if (!userId) {
                toast.success("Signature applied to document!");
                onClose();
                return;
            }

            const hasOtherParties = workingFields.some(f => !f.isOwner);
            const clientOrigin = `${window.location.origin}${window.location.pathname.startsWith('/user') ? '/user' : ''}`;
            const res = await api.post('/signatures/requests', {
                documentId,
                userId,
                title: documentTitle || 'Legal Document',
                documentType,
                content: finalHtml,
                formData,
                fields: workingFields,
                sendEmails: hasOtherParties && sendEmails,
                clientOrigin
            });

            if (res.data?.success) {
                const { documentId: savedId, shareLinks: returnedLinks } = res.data.data;
                setShareLinks(returnedLinks || []);
                onApplyDocumentHtml(finalHtml, savedId);

                if (returnedLinks?.length > 0) {
                    toast.success("Saved to My Documents! Party signing links are ready.");
                } else {
                    toast.success("Signature applied & saved to My Documents!");
                    onClose();
                }
            }
        } catch (err: any) {
            console.error("Failed to save signature:", err);
            toast.error(err.response?.data?.message || "Applied to preview, but failed to sync to My Documents.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleCopyLink = (url: string, fieldId: string) => {
        navigator.clipboard.writeText(url);
        setCopiedId(fieldId);
        toast.success("Signing link copied!");
        setTimeout(() => setCopiedId(null), 2000);
    };

    const totalPages = Math.max(1, Math.ceil(canvasHeight / A4_PAGE_HEIGHT_PX));
    const hasAnySigned = fields.some(f => f.status === 'signed');

    return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-[96vw] w-[1320px] h-[94vh] flex flex-col p-0 overflow-hidden bg-slate-100 rounded-xl shadow-2xl border border-slate-200">
                {/* Clean Black & White Header */}
                <DialogHeader className="px-5 py-3.5 bg-white border-b border-slate-200 flex flex-row items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 bg-zinc-900 text-white rounded-lg shrink-0">
                            <PenTool className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <DialogTitle className="text-base font-semibold text-zinc-900 truncate">
                                Add Digital Signature
                            </DialogTitle>
                            <p className="text-xs text-slate-500 truncate">
                                Create your signature, drag it onto any page, resize if needed, and click Apply Changes.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 pr-8 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                            className="text-xs h-9 border-slate-300 text-zinc-900 hover:bg-slate-50"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            disabled={isSaving}
                            onClick={handleApplyChanges}
                            className="text-xs h-9 gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold"
                        >
                            {isSaving ? (
                                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Applying...</>
                            ) : (
                                <><Check className="h-3.5 w-3.5" /> Apply Changes</>
                            )}
                        </Button>
                    </div>
                </DialogHeader>

                {/* Studio Body */}
                <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                    {/* Left Simple Controls Sidebar */}
                    <div className="w-full lg:w-[370px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto p-4 space-y-4 shrink-0">
                        {/* Step 1: Create Signature */}
                        <div className="space-y-3 p-3.5 rounded-xl border border-slate-200 bg-white">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                                    1. Create Your Signature
                                </span>
                                <div className="flex items-center gap-1.5">
                                    {PEN_COLORS.map(c => (
                                        <button
                                            key={c.value}
                                            type="button"
                                            onClick={() => setPenColor(c.value)}
                                            title={c.label}
                                            style={{ backgroundColor: c.value }}
                                            className={`h-4 w-4 rounded-full border transition-transform ${
                                                penColor === c.value ? 'scale-125 ring-2 ring-zinc-900 ring-offset-1' : 'opacity-70 border-slate-300'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>

                            {/* Simple Tabs */}
                            <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-lg gap-1">
                                <button
                                    type="button"
                                    onClick={() => setSigMode('draw')}
                                    className={`py-1.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-all ${
                                        sigMode === 'draw' ? 'bg-zinc-900 text-white shadow-xs' : 'text-slate-600 hover:text-zinc-900'
                                    }`}
                                >
                                    <PenTool className="h-3 w-3" /> Draw
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSigMode('type')}
                                    className={`py-1.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-all ${
                                        sigMode === 'type' ? 'bg-zinc-900 text-white shadow-xs' : 'text-slate-600 hover:text-zinc-900'
                                    }`}
                                >
                                    <Type className="h-3 w-3" /> Type
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSigMode('upload')}
                                    className={`py-1.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-all ${
                                        sigMode === 'upload' ? 'bg-zinc-900 text-white shadow-xs' : 'text-slate-600 hover:text-zinc-900'
                                    }`}
                                >
                                    <UploadCloud className="h-3 w-3" /> Upload
                                </button>
                            </div>

                            {sigMode === 'draw' && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                                        <span>Sign inside the box below</span>
                                        <div className="flex items-center gap-2">
                                            <button type="button" onClick={undoDrawStroke} className="hover:text-zinc-900 flex items-center gap-0.5">
                                                <RotateCcw className="h-3 w-3" /> Undo
                                            </button>
                                            <button type="button" onClick={clearDrawPad} className="hover:text-rose-600 flex items-center gap-0.5">
                                                <Eraser className="h-3 w-3" /> Clear
                                            </button>
                                        </div>
                                    </div>
                                    <div className="relative border border-dashed border-slate-300 rounded-lg bg-slate-50/60 h-32 overflow-hidden cursor-crosshair">
                                        <canvas
                                            ref={drawCanvasRef}
                                            onMouseDown={startDrawing}
                                            onMouseMove={drawStroke}
                                            onMouseUp={stopDrawing}
                                            onMouseLeave={stopDrawing}
                                            onTouchStart={startDrawing}
                                            onTouchMove={drawStroke}
                                            onTouchEnd={stopDrawing}
                                            className="w-full h-full block touch-none"
                                        />
                                        {!hasDrawn && (
                                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-400 text-xs">
                                                Draw signature here
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {sigMode === 'type' && (
                                <div className="space-y-2.5">
                                    <Input
                                        value={typedName}
                                        onChange={(e) => setTypedName(e.target.value)}
                                        placeholder="Type your full name..."
                                        className="h-9 text-sm bg-white border-slate-300"
                                    />
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {SIGNATURE_FONTS.map(f => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => setSelectedFont(f.font)}
                                                className={`p-2 rounded-lg border text-left transition-all ${
                                                    selectedFont === f.font
                                                        ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900'
                                                        : 'border-slate-200 hover:border-slate-300 bg-white'
                                                }`}
                                            >
                                                <div className="text-[10px] text-slate-400">{f.name}</div>
                                                <div
                                                    style={{ fontFamily: f.font, color: penColor, fontStyle: f.italic ? 'italic' : 'normal' }}
                                                    className="text-lg truncate"
                                                >
                                                    {typedName || 'Your Name'}
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {sigMode === 'upload' && (
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className="border border-dashed border-slate-300 rounded-lg p-4 text-center hover:bg-slate-50 cursor-pointer"
                                >
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/svg+xml"
                                        onChange={handleImageUpload}
                                        className="hidden"
                                    />
                                    {uploadedImageUrl ? (
                                        <img src={uploadedImageUrl} alt="Signature" className="max-h-20 mx-auto object-contain" />
                                    ) : (
                                        <div className="py-2 space-y-1">
                                            <UploadCloud className="h-6 w-6 text-slate-400 mx-auto" />
                                            <p className="text-xs font-medium text-zinc-800">Click to upload signature image</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            <Button
                                type="button"
                                onClick={handlePlaceMySignature}
                                className="w-full h-9 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white"
                            >
                                {fields.some(f => f.isOwner) ? 'Update Signature on Document' : 'Place Signature on Document'}
                            </Button>
                        </div>

                        {/* Step 2: Adjust Position & Size */}
                        <div className="space-y-3 p-3.5 rounded-xl border border-slate-200 bg-white">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-zinc-900 uppercase tracking-wider flex items-center gap-1.5">
                                    <Maximize2 className="h-3.5 w-3.5" />
                                    2. Signature Size
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => handleSizeChange(sigWidthPx - 15)}
                                        className="h-6 w-6 rounded border border-slate-300 bg-white text-xs font-bold hover:bg-slate-50"
                                    >
                                        -
                                    </button>
                                    <span className="text-xs font-mono text-zinc-900 w-11 text-center">{sigWidthPx}px</span>
                                    <button
                                        type="button"
                                        onClick={() => handleSizeChange(sigWidthPx + 15)}
                                        className="h-6 w-6 rounded border border-slate-300 bg-white text-xs font-bold hover:bg-slate-50"
                                    >
                                        +
                                    </button>
                                </div>
                            </div>
                            <input
                                type="range"
                                min={40}
                                max={360}
                                step={5}
                                value={sigWidthPx}
                                onChange={(e) => handleSizeChange(Number(e.target.value))}
                                className="w-full accent-zinc-900 cursor-pointer"
                            />
                            <div className="flex justify-between text-[10px] text-slate-400">
                                <span>Small</span>
                                <span>Medium</span>
                                <span>Large</span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                                Drag your signature directly onto any page on the right, or drag its bottom-right corner to resize.
                            </p>
                        </div>

                        {/* Optional: Other Parties (Collapsed by default) */}
                        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setShowOtherParties(!showOtherParties)}
                                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-900 hover:bg-slate-50"
                            >
                                <span className="flex items-center gap-2">
                                    <Users className="h-3.5 w-3.5" />
                                    Invite Other Parties ({fields.filter(f => !f.isOwner).length})
                                </span>
                                {showOtherParties ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>

                            {showOtherParties && (
                                <div className="p-3.5 pt-2 border-t border-slate-100 space-y-2.5">
                                    <Input
                                        value={partyName}
                                        onChange={(e) => setPartyName(e.target.value)}
                                        placeholder="Party Name (e.g. Priya Verma)"
                                        className="h-8 text-xs"
                                    />
                                    <div className="grid grid-cols-2 gap-2">
                                        <select
                                            value={partyRole}
                                            onChange={(e) => setPartyRole(e.target.value)}
                                            className="h-8 text-xs rounded-md border border-input bg-white px-2"
                                        >
                                            {PARTY_ROLES.map(r => (
                                                <option key={r.value} value={r.value}>{r.label}</option>
                                            ))}
                                        </select>
                                        <Input
                                            type="email"
                                            value={partyEmail}
                                            onChange={(e) => setPartyEmail(e.target.value)}
                                            placeholder="Email (optional)"
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleAddPartyBox}
                                        className="w-full h-8 text-xs gap-1 border-zinc-300 text-zinc-900 hover:bg-slate-50 font-semibold"
                                    >
                                        <Plus className="h-3.5 w-3.5" /> Add Party Field
                                    </Button>

                                    {fields.filter(f => !f.isOwner).length > 0 && (
                                        <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={sendEmails}
                                                onChange={(e) => setSendEmails(e.target.checked)}
                                                className="rounded border-slate-300 accent-zinc-900"
                                            />
                                            <Mail className="h-3 w-3" />
                                            <span>Email invite links automatically</span>
                                        </label>
                                    )}

                                    {/* Share Links */}
                                    {shareLinks.length > 0 && (
                                        <div className="space-y-1.5 pt-2 border-t border-slate-100">
                                            <div className="text-[11px] font-semibold text-zinc-800 flex items-center gap-1">
                                                <Share2 className="h-3 w-3" /> Party Signing Links
                                            </div>
                                            {shareLinks.map((link) => (
                                                <div key={link.fieldId} className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                                                    <div className="flex items-center justify-between text-[11px]">
                                                        <span className="font-semibold text-zinc-900">{link.signerName}</span>
                                                        <span className="text-slate-500 capitalize flex items-center gap-1">
                                                            {link.status === 'signed' ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Clock className="h-3 w-3" />}
                                                            {link.status}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-1">
                                                        <input
                                                            readOnly
                                                            value={link.signingUrl}
                                                            className="flex-1 text-[10px] bg-white border border-slate-200 rounded px-1.5 py-1 truncate"
                                                        />
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => handleCopyLink(link.signingUrl, link.fieldId)}
                                                            className="h-6 px-2 text-[10px]"
                                                        >
                                                            {copiedId === link.fieldId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Interactive A4 Document Preview */}
                    <div
                        ref={scrollContainerRef}
                        className="flex-1 overflow-auto p-6 sm:p-10 bg-slate-200/70 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px]"
                    >
                        <div
                            ref={docCanvasRef}
                            onClick={() => setSelectedFieldId(null)}
                            className="relative bg-white shadow-[0_10px_40px_-10px_rgba(0,0,0,0.2)] w-[794px] min-h-[1122px] p-[25.4mm] mx-auto border border-gray-200 rounded-sm legal-preview-paper font-['Lora',serif] text-slate-900 select-none"
                        >
                            {/* Page Break Guides */}
                            {Array.from({ length: totalPages }).map((_, idx) => (
                                <div
                                    key={idx}
                                    style={{ top: `${idx * A4_PAGE_HEIGHT_PX}px` }}
                                    className="pointer-events-none absolute left-0 right-0 flex items-center justify-between px-3 z-10"
                                >
                                    {idx > 0 ? (
                                        <div className="w-full border-t border-dashed border-slate-300 relative">
                                            <span className="absolute right-2 -top-2.5 bg-slate-100 text-slate-500 text-[10px] font-sans font-semibold px-2 py-0.5 rounded border border-slate-200">
                                                Page {idx + 1}
                                            </span>
                                        </div>
                                    ) : (
                                        <span className="mt-2 bg-slate-100 text-slate-500 text-[10px] font-sans font-semibold px-2 py-0.5 rounded border border-slate-200">
                                            Page 1
                                        </span>
                                    )}
                                </div>
                            ))}

                            {/* Document Content */}
                            <div
                                className="prose prose-slate max-w-none legal-document-content pointer-events-none"
                                dangerouslySetInnerHTML={{ __html: baseHtml }}
                            />

                            {/* Clean Footer Line when signed */}
                            {hasAnySigned && (
                                <p className="vidhik-doc-footer-seal mt-8 pt-2.5 border-t border-slate-200 text-[11px] text-slate-500 text-center font-sans pointer-events-none">
                                    This document is digitally signed via VidhikAI.
                                </p>
                            )}

                            {/* Placed Signatures (NO box when signed — pure signature over document!) */}
                            {fields.map((field) => {
                                const widthPx = field.widthPx || 180;

                                return (
                                    <div
                                        key={field.fieldId}
                                        onMouseDown={(e) => startDrag(e, field.fieldId)}
                                        onTouchStart={(e) => startDrag(e, field.fieldId)}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedFieldId(field.fieldId);
                                        }}
                                        style={{
                                            left: `${field.xPercent}%`,
                                            top: `${field.yPercent}%`,
                                            width: `${widthPx}px`,
                                        }}
                                        className="vidhik-sig-overlay group absolute z-30 cursor-grab active:cursor-grabbing"
                                    >
                                        {/* Remove button only on hover/selected in studio */}
                                        <button
                                            type="button"
                                            onMouseDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setFields(prev => prev.filter(f => f.fieldId !== field.fieldId));
                                            }}
                                            title="Remove"
                                            className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2.5 -right-2.5 h-5 w-5 rounded-full bg-zinc-900 text-white text-xs flex items-center justify-center shadow-sm z-40"
                                        >
                                            <Trash2 className="h-2.5 w-2.5" />
                                        </button>

                                        {field.status === 'signed' && field.signatureHtml ? (
                                            <div
                                                className="pointer-events-none"
                                                dangerouslySetInnerHTML={{ __html: field.signatureHtml }}
                                            />
                                        ) : (
                                            <div className="border border-dashed border-zinc-900 bg-white/95 rounded-md px-3 py-2 font-sans">
                                                <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                                                    Signature Required
                                                </div>
                                                <div className="text-xs font-semibold text-zinc-900 truncate">
                                                    {field.signerName}
                                                </div>
                                                <div className="text-[10px] text-slate-500 truncate">
                                                    {field.label} • Page {field.pageNumber}
                                                </div>
                                            </div>
                                        )}

                                        {/* Bottom-right resize handle */}
                                        <div
                                            onMouseDown={(e) => startResize(e, field.fieldId)}
                                            title="Drag to resize"
                                            className="opacity-0 group-hover:opacity-100 transition-opacity absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 rounded-sm bg-zinc-900 border border-white cursor-nwse-resize shadow-xs z-40"
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default SignaturePlacementStudio;
