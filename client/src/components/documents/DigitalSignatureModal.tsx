import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter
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
    ShieldCheck,
    Check,
    AlignLeft,
    AlignCenter,
    AlignRight,
    MapPin
} from "lucide-react";
import { toast } from "sonner";
import { detectSignatureSlots, SignatureSlot } from "@/lib/signatureUtils";

export interface CapturedSignatureMeta {
    signatoryName: string;
    designation: string;
    organization: string;
    signingDate: string;
    verificationId: string;
}

interface DigitalSignatureModalProps {
    isOpen: boolean;
    onClose: () => void;
    onInsertSignature: (signatureHtml: string, targetSlotId?: string, meta?: CapturedSignatureMeta) => void;
    defaultName?: string;
    defaultDesignation?: string;
    documentContent?: string;
    hidePlacementSelector?: boolean;
    submitLabel?: string;
}

type SignatureMode = 'draw' | 'type' | 'upload';

const SIGNATURE_FONTS = [
    { id: 'dancing', name: 'Dancing Script', font: "'Dancing Script', cursive" },
    { id: 'greatvibes', name: 'Great Vibes', font: "'Great Vibes', cursive" },
    { id: 'alexbrush', name: 'Alex Brush', font: "'Alex Brush', cursive" },
    { id: 'sacramento', name: 'Sacramento', font: "'Sacramento', cursive" },
    { id: 'playfair', name: 'Playfair Italic', font: "'Playfair Display', serif", italic: true }
];

const PEN_COLORS = [
    { label: 'Deep Blue', value: '#1e3a8a' },
    { label: 'Classic Black', value: '#0f172a' },
    { label: 'Navy Slate', value: '#1e293b' },
    { label: 'Royal Blue', value: '#2563eb' }
];

/**
 * Escapes HTML special characters in user-supplied signatory metadata.
 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Renders a typed calligraphic signature onto a transparent high-DPI canvas
 * so it displays identically in Preview, ReactQuill, PDF print, and DOCX exports.
 */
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

        const fontSpec = `${italic ? 'italic ' : ''}600 44px ${fontFamily}`;
        ctx.font = fontSpec;
        const metrics = ctx.measureText(text);
        const textWidth = Math.max(160, Math.ceil(metrics.width) + 32);
        const cssWidth = Math.min(440, textWidth);
        const cssHeight = 84;

        canvas.width = cssWidth * dpr;
        canvas.height = cssHeight * dpr;
        ctx.scale(dpr, dpr);

        ctx.clearRect(0, 0, cssWidth, cssHeight);
        ctx.font = fontSpec;
        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';

        // Shrink font slightly if text is very long
        if (metrics.width > cssWidth - 20) {
            const scale = (cssWidth - 20) / metrics.width;
            const adjustedSize = Math.max(22, Math.floor(44 * scale));
            ctx.font = `${italic ? 'italic ' : ''}600 ${adjustedSize}px ${fontFamily}`;
        }

        ctx.fillText(text, 8, cssHeight / 2);
        return canvas.toDataURL('image/png');
    } catch {
        return null;
    }
}

export const DigitalSignatureModal: React.FC<DigitalSignatureModalProps> = ({
    isOpen,
    onClose,
    onInsertSignature,
    defaultName = '',
    defaultDesignation = 'Authorized Signatory',
    documentContent = '',
    hidePlacementSelector = false,
    submitLabel = 'Insert Digital Signature'
}) => {
    const [mode, setMode] = useState<SignatureMode>('draw');
    const [signatoryName, setSignatoryName] = useState(defaultName || '');
    const [designation, setDesignation] = useState(defaultDesignation || 'Authorized Signatory');
    const [organization, setOrganization] = useState('');
    const [signingDate, setSigningDate] = useState(() => {
        const today = new Date();
        return today.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    });
    const [includeVerification, setIncludeVerification] = useState(true);
    const [alignment, setAlignment] = useState<'right' | 'center' | 'left'>('left');
    const [targetSlotId, setTargetSlotId] = useState<string>('append');

    // Drawing Canvas States
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasDrawn, setHasDrawn] = useState(false);
    const [penColor, setPenColor] = useState('#1e3a8a');
    const [strokeHistory, setStrokeHistory] = useState<ImageData[]>([]);

    // Typed Signature States
    const [selectedFont, setSelectedFont] = useState(SIGNATURE_FONTS[0].font);

    // Upload Signature States
    const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Detect signature slots in the active document
    const detectedSlots: SignatureSlot[] = useMemo(() => {
        if (!isOpen || !documentContent) return [];
        return detectSignatureSlots(documentContent);
    }, [isOpen, documentContent]);

    // Sync defaultName & default target slot whenever modal opens
    useEffect(() => {
        if (!isOpen) return;
        if (defaultName && !signatoryName.trim()) {
            setSignatoryName(defaultName);
        }
        if (defaultDesignation) {
            setDesignation(defaultDesignation);
        }
        if (detectedSlots.length > 0) {
            const firstBlank = detectedSlots.find((s) => s.type === 'placeholder-line');
            const initialSlot = firstBlank || detectedSlots[0];
            setTargetSlotId(initialSlot.id);
            if (initialSlot.alignment) {
                setAlignment(initialSlot.alignment);
            }
        } else {
            setTargetSlotId('append');
        }
    }, [isOpen, defaultName, detectedSlots]);

    // Initialize Canvas cleanly using layout dimensions (unaffected by dialog scale animations)
    useEffect(() => {
        if (isOpen && mode === 'draw') {
            const timer = setTimeout(() => {
                const canvas = canvasRef.current;
                if (!canvas) return;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                const width = canvas.offsetWidth || canvas.clientWidth || 560;
                const height = canvas.offsetHeight || canvas.clientHeight || 176;
                const dpr = window.devicePixelRatio || 1;
                canvas.width = width * dpr;
                canvas.height = height * dpr;
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

                ctx.strokeStyle = penColor;
                ctx.lineWidth = 2.5;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                setHasDrawn(false);
                setStrokeHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
            }, 120);
            return () => clearTimeout(timer);
        }
    }, [isOpen, mode]);

    const getCanvasCoordinates = (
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

    // Canvas drawing handlers
    const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        setIsDrawing(true);
        setHasDrawn(true);

        const { x, y } = getCanvasCoordinates(e, canvas);

        ctx.strokeStyle = penColor;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(x, y);
        // Draw a tiny dot so single clicks also register
        ctx.lineTo(x + 0.01, y + 0.01);
        ctx.stroke();
    };

    const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        if (!isDrawing) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const { x, y } = getCanvasCoordinates(e, canvas);
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const stopDrawing = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const currentState = ctx.getImageData(0, 0, canvas.width, canvas.height);
        setStrokeHistory(prev => [...prev.slice(-10), currentState]);
    };

    const clearCanvas = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasDrawn(false);
        setStrokeHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
    };

    const undoStroke = () => {
        if (strokeHistory.length <= 1) {
            clearCanvas();
            return;
        }
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const newHistory = strokeHistory.slice(0, -1);
        const previousState = newHistory[newHistory.length - 1];
        ctx.putImageData(previousState, 0, 0);
        setStrokeHistory(newHistory);
        if (newHistory.length === 1) {
            setHasDrawn(false);
        }
    };

    // Upload handler
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            toast.error("Please upload an image file (PNG, JPG, or SVG)");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Image file size should be less than 5MB");
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            setUploadedImageUrl(event.target?.result as string);
        };
        reader.readAsDataURL(file);
    };

    // Generate unique verification ID
    const generateVerificationId = () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let id = '';
        for (let i = 0; i < 6; i++) {
            id += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return `VIDHIK-SIG-${id}`;
    };

    // Insert Signature into Document
    const handleInsert = async () => {
        const cleanName = signatoryName.trim();
        if (!cleanName) {
            toast.error("Please enter the Signatory's Full Name");
            return;
        }

        const imgAlignStyle = alignment === 'center' ? 'margin-left: auto; margin-right: auto;' : '';
        let signatureGraphicHtml = '';

        if (mode === 'draw') {
            if (!hasDrawn || !canvasRef.current) {
                toast.error("Please draw your signature on the canvas first");
                return;
            }
            const dataUrl = canvasRef.current.toDataURL('image/png');
            signatureGraphicHtml = `<img src="${dataUrl}" class="sig-img" alt="Digital Signature" width="220" style="max-height: 65px; max-width: 220px; width: auto; height: auto; object-fit: contain; margin-bottom: 6px; display: block; ${imgAlignStyle}" />`;
        } else if (mode === 'type') {
            const fontMeta = SIGNATURE_FONTS.find(f => f.font === selectedFont);
            const renderedPng = await renderTypedSignatureToDataUrl(
                cleanName,
                selectedFont,
                penColor,
                fontMeta?.italic
            );
            if (renderedPng) {
                signatureGraphicHtml = `<img src="${renderedPng}" class="sig-img" alt="Digital Signature" width="220" style="max-height: 65px; max-width: 220px; width: auto; height: auto; object-fit: contain; margin-bottom: 6px; display: block; ${imgAlignStyle}" />`;
            } else {
                signatureGraphicHtml = `<span class="sig-typed" style="font-family: ${selectedFont}; font-size: 28px; line-height: 1.3; color: ${penColor}; display: block; margin-bottom: 4px;">${escapeHtml(cleanName)}</span>`;
            }
        } else if (mode === 'upload') {
            if (!uploadedImageUrl) {
                toast.error("Please upload a signature image first");
                return;
            }
            signatureGraphicHtml = `<img src="${uploadedImageUrl}" class="sig-img" alt="Digital Signature" width="220" style="max-height: 65px; max-width: 220px; width: auto; height: auto; object-fit: contain; margin-bottom: 6px; display: block; mix-blend-mode: multiply; ${imgAlignStyle}" />`;
        }

        const verificationId = generateVerificationId();
        if (hidePlacementSelector) {
            // Pure signature graphic only (no box, no extra text under the signature)
            const cleanSigHtml = mode === 'draw' && canvasRef.current
                ? `<img src="${canvasRef.current.toDataURL('image/png')}" class="sig-img" alt="Signature" style="width: 100%; height: auto; display: block; object-fit: contain;" />`
                : signatureGraphicHtml.replace(/max-height:\s*65px;\s*max-width:\s*220px;\s*width:\s*auto;/g, 'width: 100%;');

            onInsertSignature(cleanSigHtml, targetSlotId, {
                signatoryName: cleanName,
                designation: designation.trim(),
                organization: organization.trim(),
                signingDate,
                verificationId
            });
            onClose();
            return;
        }

        const verificationBadgeHtml = includeVerification ? `
            <span class="sig-badge" style="display: inline-flex; align-items: center; gap: 4px; font-size: 10px; color: #059669; background-color: #ecfdf5; border: 1px solid #a7f3d0; padding: 2px 6px; border-radius: 4px; margin-top: 6px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                <span style="font-weight: 600;">&#10003; Digitally Signed &amp; Verified</span>
                <span style="color: #6ee7b7;">&bull;</span>
                <span>ID: #${verificationId}</span>
            </span>
        ` : '';

        const alignmentClass = alignment === 'right' ? 'align-right' : alignment === 'center' ? 'align-center' : 'align-left';
        const wrapperAlignStyle = alignment === 'right'
            ? 'margin-left: auto; margin-right: 0; text-align: left;'
            : alignment === 'center'
                ? 'margin-left: auto; margin-right: auto; text-align: center;'
                : 'margin-left: 0; margin-right: auto; text-align: left;';

        const orgHtml = organization.trim()
            ? `<p class="sig-org" style="font-weight: 700; font-size: 13px; color: #0f172a; line-height: 1.35; margin: 4px 0 2px 0; text-transform: uppercase; letter-spacing: 0.5px;">${escapeHtml(organization.trim())}</p>`
            : '';

        const designationHtml = designation.trim()
            ? `<p class="sig-title" style="font-size: 11.5px; color: #475569; line-height: 1.35; margin: 2px 0; text-transform: uppercase; letter-spacing: 0.3px;">${escapeHtml(designation.trim())}</p>`
            : '';

        const signatureBlockHtml = `
            <div id="digital-signature-block" class="vidhik-signature-block ${alignmentClass}" contenteditable="false" style="display: block; min-width: 240px; max-width: 340px; padding-top: 6px; margin-top: 24px; margin-bottom: 16px; ${wrapperAlignStyle} page-break-inside: avoid; user-select: none;">
                ${signatureGraphicHtml}
                ${orgHtml}
                <p class="sig-name" style="font-weight: 600; font-size: 13px; color: #1e293b; line-height: 1.35; margin: 2px 0;">${escapeHtml(cleanName)}</p>
                ${designationHtml}
                <p class="sig-date" style="font-size: 11px; color: #64748b; line-height: 1.35; margin: 2px 0;">DATE: ${escapeHtml(signingDate.toUpperCase())}</p>
                ${verificationBadgeHtml}
            </div>
        `.trim();

        onInsertSignature(signatureBlockHtml, targetSlotId, {
            signatoryName: cleanName,
            designation: designation.trim(),
            organization: organization.trim(),
            signingDate,
            verificationId
        });
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-2xl w-[95vw] max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white rounded-2xl shadow-2xl border border-gray-200">
                {/* Header */}
                <DialogHeader className="p-5 border-b bg-slate-50 shrink-0">
                    <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-gray-900">
                        <div className="p-2 bg-primary/10 text-primary rounded-lg">
                            <PenTool className="h-5 w-5" />
                        </div>
                        <div>
                            <span>Add Digital Signature</span>
                            <p className="text-xs font-normal text-muted-foreground mt-0.5">
                                Create an authentic, legally compliant digital signature for your document
                            </p>
                        </div>
                    </DialogTitle>
                </DialogHeader>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    {/* Method Selector Tabs */}
                    <div className="flex items-center justify-between gap-2 border-b pb-3 flex-wrap">
                        <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                            <button
                                type="button"
                                onClick={() => setMode('draw')}
                                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 ${
                                    mode === 'draw'
                                        ? 'bg-white text-primary shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                <PenTool className="h-3.5 w-3.5" />
                                Draw Signature
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('type')}
                                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 ${
                                    mode === 'type'
                                        ? 'bg-white text-primary shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                <Type className="h-3.5 w-3.5" />
                                Type Script
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('upload')}
                                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 ${
                                    mode === 'upload'
                                        ? 'bg-white text-primary shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                <UploadCloud className="h-3.5 w-3.5" />
                                Upload Image
                            </button>
                        </div>

                        {/* Color Selector */}
                        <div className="flex items-center gap-1.5">
                            <span className="text-xs text-muted-foreground mr-1 hidden sm:inline">Ink:</span>
                            {PEN_COLORS.map(c => (
                                <button
                                    key={c.value}
                                    type="button"
                                    onClick={() => setPenColor(c.value)}
                                    title={c.label}
                                    style={{ backgroundColor: c.value }}
                                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                                        penColor === c.value ? 'scale-110 border-primary shadow-sm' : 'border-white opacity-80'
                                    }`}
                                />
                            ))}
                        </div>
                    </div>

                    {/* Mode Content */}
                    {mode === 'draw' && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                                <span>Draw using your mouse, trackpad, or touch screen</span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={undoStroke}
                                        className="hover:text-primary transition-colors flex items-center gap-1"
                                    >
                                        <RotateCcw className="h-3 w-3" /> Undo
                                    </button>
                                    <span>&bull;</span>
                                    <button
                                        type="button"
                                        onClick={clearCanvas}
                                        className="hover:text-destructive transition-colors flex items-center gap-1"
                                    >
                                        <Eraser className="h-3 w-3" /> Clear
                                    </button>
                                </div>
                            </div>
                            <div className="relative border-2 border-dashed border-gray-300 rounded-xl bg-slate-50/50 hover:bg-white transition-colors overflow-hidden h-44 cursor-crosshair">
                                <canvas
                                    ref={canvasRef}
                                    onMouseDown={startDrawing}
                                    onMouseMove={draw}
                                    onMouseUp={stopDrawing}
                                    onMouseLeave={stopDrawing}
                                    onTouchStart={startDrawing}
                                    onTouchMove={draw}
                                    onTouchEnd={stopDrawing}
                                    className="w-full h-full block touch-none"
                                />
                                {!hasDrawn && (
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-gray-400 text-sm">
                                        Sign here with your mouse or finger
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {mode === 'type' && (
                        <div className="space-y-3">
                            <Label className="text-xs font-semibold text-gray-700">
                                Choose Calligraphic Legal Style
                            </Label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {SIGNATURE_FONTS.map(f => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setSelectedFont(f.font)}
                                        className={`p-3 rounded-xl border text-left transition-all ${
                                            selectedFont === f.font
                                                ? 'border-primary bg-primary/5 shadow-sm'
                                                : 'border-gray-200 hover:border-gray-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                                            <span>{f.name}</span>
                                            {selectedFont === f.font && <Check className="h-3.5 w-3.5 text-primary" />}
                                        </div>
                                        <div
                                            style={{
                                                fontFamily: f.font,
                                                color: penColor,
                                                fontStyle: f.italic ? 'italic' : 'normal'
                                            }}
                                            className="text-2xl truncate py-0.5"
                                        >
                                            {signatoryName || 'Your Signature'}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {mode === 'upload' && (
                        <div className="space-y-2">
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center hover:bg-slate-50 transition-colors cursor-pointer bg-white"
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/svg+xml"
                                    onChange={handleImageUpload}
                                    className="hidden"
                                />
                                {uploadedImageUrl ? (
                                    <div className="space-y-2">
                                        <img
                                            src={uploadedImageUrl}
                                            alt="Uploaded signature"
                                            className="max-h-28 mx-auto object-contain"
                                        />
                                        <p className="text-xs text-primary font-medium">Click to replace image</p>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5 py-4">
                                        <UploadCloud className="h-8 w-8 text-gray-400 mx-auto" />
                                        <p className="text-sm font-semibold text-gray-800">
                                            Click or drag to upload signature image
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            PNG, JPG or SVG with transparent or white background
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Signatory Details Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold text-gray-700">
                                Full Signatory Name <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                value={signatoryName}
                                onChange={(e) => setSignatoryName(e.target.value)}
                                placeholder="e.g. Adv. Rajesh Sharma"
                                className="h-9 text-sm"
                            />
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-semibold text-gray-700">
                                Designation / Role
                            </Label>
                            <Input
                                value={designation}
                                onChange={(e) => setDesignation(e.target.value)}
                                placeholder="e.g. Authorized Signatory / Director"
                                className="h-9 text-sm"
                            />
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-semibold text-gray-700">
                                Company / Firm (Optional)
                            </Label>
                            <Input
                                value={organization}
                                onChange={(e) => setOrganization(e.target.value)}
                                placeholder="e.g. Vidhik AI Legal Technologies"
                                className="h-9 text-sm"
                            />
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-semibold text-gray-700">
                                Signing Date
                            </Label>
                            <Input
                                value={signingDate}
                                onChange={(e) => setSigningDate(e.target.value)}
                                className="h-9 text-sm"
                            />
                        </div>
                    </div>

                    {/* Smart Placement Location Selector (when signature slots are detected in the document) */}
                    {!hidePlacementSelector && detectedSlots.length > 0 && (
                        <div className="space-y-2 pt-2 border-t">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                                <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                                <span>Placement in Document ({detectedSlots.length} signature {detectedSlots.length === 1 ? 'space' : 'spaces'} detected)</span>
                            </div>
                            <div className="grid grid-cols-1 gap-1.5">
                                {detectedSlots.map((slot, idx) => (
                                    <label
                                        key={slot.id}
                                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                                            targetSlotId === slot.id
                                                ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 font-medium shadow-2xs'
                                                : 'border-gray-200 bg-white text-gray-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="signature-slot"
                                            value={slot.id}
                                            checked={targetSlotId === slot.id}
                                            onChange={() => {
                                                setTargetSlotId(slot.id);
                                                if (slot.alignment) setAlignment(slot.alignment);
                                            }}
                                            className="text-indigo-600 focus:ring-indigo-500"
                                        />
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 font-semibold text-[10px] shrink-0">
                                            {slot.type === 'existing-digital' ? 'Replace' : `Slot ${idx + 1}`}
                                        </span>
                                        <span className="truncate">{slot.label}</span>
                                    </label>
                                ))}
                                <label
                                    className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                                        targetSlotId === 'append'
                                            ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 font-medium'
                                            : 'border-gray-200 bg-white text-gray-600 hover:bg-slate-50'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="signature-slot"
                                        value="append"
                                        checked={targetSlotId === 'append'}
                                        onChange={() => setTargetSlotId('append')}
                                        className="text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>Append at End of Document</span>
                                </label>
                            </div>
                        </div>
                    )}

                    {/* Options: Verification & Alignment */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 bg-slate-50 p-3 rounded-xl border">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-800">
                            <input
                                type="checkbox"
                                checked={includeVerification}
                                onChange={(e) => setIncludeVerification(e.target.checked)}
                                className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                            />
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                            <span>Add Vidhik AI Digital Verification Stamp & Audit ID</span>
                        </label>

                        {/* Alignment */}
                        <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground mr-1">Position:</span>
                            <button
                                type="button"
                                onClick={() => setAlignment('left')}
                                className={`p-1.5 rounded border text-xs ${alignment === 'left' ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 hover:bg-gray-100'}`}
                                title="Align Left (Standard)"
                            >
                                <AlignLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setAlignment('center')}
                                className={`p-1.5 rounded border text-xs ${alignment === 'center' ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 hover:bg-gray-100'}`}
                                title="Align Center"
                            >
                                <AlignCenter className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setAlignment('right')}
                                className={`p-1.5 rounded border text-xs ${alignment === 'right' ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 hover:bg-gray-100'}`}
                                title="Align Right"
                            >
                                <AlignRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <DialogFooter className="p-4 border-t bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        className="text-xs h-9"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={handleInsert}
                        className="text-xs h-9 gap-1.5 bg-primary hover:bg-primary/90 text-white font-semibold shadow-sm"
                    >
                        <Check className="h-3.5 w-3.5" />
                        {submitLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
export default DigitalSignatureModal;
