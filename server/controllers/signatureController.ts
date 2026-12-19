import { Request, Response } from 'express';
import crypto from 'crypto';
import Document from '../models/Document';
import SignatureRequest from '../models/SignatureRequest';
import Notification from '../models/Notification';
import { sendEmail } from '../utils/emailService';

/**
 * Replaces the inner content of a balanced <div ... data-field-id="FIELD_ID" ...>...</div>
 * overlay in HTML without relying on external DOM libraries on the server.
 */
function replaceOverlayFieldHtml(html: string, fieldId: string, newInnerHtml: string): string {
    const marker = `data-field-id="${fieldId}"`;
    const markerIdx = html.indexOf(marker);
    if (markerIdx === -1) {
        return html;
    }

    // Find opening <div before markerIdx
    const divStart = html.lastIndexOf('<div', markerIdx);
    if (divStart === -1) return html;

    const openTagEnd = html.indexOf('>', markerIdx);
    if (openTagEnd === -1) return html;

    // Walk forward counting nested <div and </div> to find matching closing </div>
    let depth = 1;
    let pos = openTagEnd + 1;
    while (pos < html.length && depth > 0) {
        const nextOpen = html.indexOf('<div', pos);
        const nextClose = html.indexOf('</div>', pos);
        if (nextClose === -1) break;

        if (nextOpen !== -1 && nextOpen < nextClose) {
            depth++;
            pos = nextOpen + 4;
        } else {
            depth--;
            if (depth === 0) {
                const openTag = html.slice(divStart, openTagEnd + 1)
                    .replace(/data-status="pending"/g, 'data-status="signed"');
                return html.slice(0, divStart) + openTag + newInnerHtml + '</div>' + html.slice(nextClose + 6);
            }
            pos = nextClose + 6;
        }
    }

    return html;
}

/**
 * Create or update a multi-party signature request and auto-save the document to My Documents.
 * POST /api/signatures/requests
 */
export const createOrUpdateSignatureRequest = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).user;
        const ownerId = authUser?._id || authUser?.id || req.body.userId;
        if (!ownerId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        const {
            documentId,
            title,
            documentType,
            content,
            formData,
            fields = [],
            sendEmails = false,
            clientOrigin
        } = req.body;

        if (!content || !title) {
            return res.status(400).json({ success: false, message: 'Document title and content are required.' });
        }

        // 1. Ensure Document exists in My Documents (create or update)
        const allSigned = fields.length > 0 && fields.every((f: any) => f.status === 'signed');
        let docRecord: any = null;

        if (documentId) {
            docRecord = await Document.findOne({ _id: documentId, userId: ownerId });
        }

        if (docRecord) {
            docRecord.title = title;
            docRecord.content = content;
            docRecord.status = allSigned ? 'final' : (docRecord.status || 'draft');
            await docRecord.save();
        } else {
            docRecord = await Document.create({
                userId: ownerId,
                title,
                documentType: documentType || 'custom-document',
                content,
                formData: formData || {},
                status: allSigned ? 'final' : 'draft'
            });
        }

        // 2. Preserve existing tokens if updating an existing SignatureRequest
        let sigReq = await SignatureRequest.findOne({ documentId: docRecord._id, ownerId });
        const existingFieldMap = new Map<string, any>();
        if (sigReq) {
            sigReq.fields.forEach((f: any) => existingFieldMap.set(f.fieldId, f));
        }

        const normalizedFields = fields.map((f: any) => {
            const prev = existingFieldMap.get(f.fieldId);
            const signingToken =
                prev?.signingToken ||
                f.signingToken ||
                crypto.randomBytes(24).toString('hex');

            return {
                fieldId: f.fieldId,
                role: f.role || 'party',
                label: f.label || f.signerName || 'Signatory',
                signerName: f.signerName || f.label || 'Signatory',
                signerEmail: (f.signerEmail || '').trim().toLowerCase(),
                isOwner: Boolean(f.isOwner),
                xPercent: Number(f.xPercent) || 0,
                yPercent: Number(f.yPercent) || 0,
                widthPx: Number(f.widthPx) || 180,
                pageNumber: Number(f.pageNumber) || 1,
                status: f.status === 'signed' ? 'signed' : 'pending',
                signingToken,
                signatureHtml: f.signatureHtml || prev?.signatureHtml || '',
                verificationId: f.verificationId || prev?.verificationId || '',
                signedAt: f.status === 'signed' ? (f.signedAt || prev?.signedAt || new Date()) : null
            };
        });

        const signedCount = normalizedFields.filter((f: any) => f.status === 'signed').length;
        const requestStatus =
            normalizedFields.length === 0
                ? 'draft'
                : signedCount === normalizedFields.length
                    ? 'completed'
                    : signedCount > 0
                        ? 'partially_signed'
                        : 'pending_signatures';

        if (sigReq) {
            sigReq.documentTitle = title;
            sigReq.fields = normalizedFields as any;
            sigReq.status = requestStatus;
            await sigReq.save();
        } else {
            sigReq = await SignatureRequest.create({
                documentId: docRecord._id,
                ownerId,
                documentTitle: title,
                fields: normalizedFields,
                status: requestStatus
            });
        }

        const baseOrigin = clientOrigin || process.env.CLIENT_URL || 'https://user.vidhikai.com/user';
        const cleanOrigin = baseOrigin.replace(/\/$/, '');

        const shareLinks = sigReq.fields
            .filter((f: any) => !f.isOwner)
            .map((f: any) => ({
                fieldId: f.fieldId,
                signerName: f.signerName,
                signerEmail: f.signerEmail,
                role: f.role,
                label: f.label,
                status: f.status,
                signingUrl: `${cleanOrigin}/sign/${f.signingToken}`
            }));

        // 3. Optionally send email invites to pending external parties
        const emailed: string[] = [];
        if (sendEmails) {
            for (const linkInfo of shareLinks) {
                if (linkInfo.status === 'pending' && linkInfo.signerEmail) {
                    const emailHtml = `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
                            <h2 style="color: #1e293b; margin-top: 0;">Signature Requested: ${title}</h2>
                            <p style="color: #475569; line-height: 1.6;">
                                Hello <strong>${linkInfo.signerName}</strong>,
                            </p>
                            <p style="color: #475569; line-height: 1.6;">
                                You have been invited to review and digitally sign <strong>${title}</strong> as <strong>${linkInfo.label}</strong> on Vidhik AI.
                            </p>
                            <div style="margin: 24px 0;">
                                <a href="${linkInfo.signingUrl}" style="display: inline-block; background-color: #4f46e5; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold;">
                                    Review &amp; Sign Document
                                </a>
                            </div>
                            <p style="color: #64748b; font-size: 12px;">
                                Or copy this link into your browser:<br/>
                                <a href="${linkInfo.signingUrl}">${linkInfo.signingUrl}</a>
                            </p>
                        </div>
                    `;
                    const sent = await sendEmail(
                        linkInfo.signerEmail,
                        `Signature Requested: ${title} — Vidhik AI`,
                        emailHtml
                    ).catch(() => false);
                    if (sent) emailed.push(linkInfo.signerEmail);
                }
            }
        }

        return res.status(200).json({
            success: true,
            data: {
                documentId: docRecord._id,
                documentStatus: docRecord.status,
                signatureRequest: sigReq,
                shareLinks,
                emailed
            }
        });
    } catch (error: any) {
        console.error('Error in createOrUpdateSignatureRequest:', error);
        return res.status(500).json({ success: false, message: error.message || 'Failed to save signature request' });
    }
};

/**
 * Get signature request status & share links for a specific document.
 * GET /api/signatures/document/:documentId
 */
export const getSignatureRequestByDocument = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).user;
        const ownerId = authUser?._id || authUser?.id;
        const { documentId } = req.params;

        const sigReq = await SignatureRequest.findOne({ documentId, ownerId });
        if (!sigReq) {
            return res.status(200).json({ success: true, data: null });
        }

        return res.status(200).json({ success: true, data: sigReq });
    } catch (error: any) {
        console.error('Error fetching signature request:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch signature request' });
    }
};

/**
 * Public endpoint for an external party to view the document and their designated signature field.
 * GET /api/signatures/public/:token
 */
export const getPublicSigningSession = async (req: Request, res: Response) => {
    try {
        const { token } = req.params;
        if (!token) {
            return res.status(400).json({ success: false, message: 'Signing token is required' });
        }

        const sigReq = await SignatureRequest.findOne({ 'fields.signingToken': token });
        if (!sigReq) {
            return res.status(404).json({ success: false, message: 'Invalid or expired signing link' });
        }

        const docRecord = await Document.findById(sigReq.documentId);
        if (!docRecord) {
            return res.status(404).json({ success: false, message: 'Document no longer exists' });
        }

        const targetField = sigReq.fields.find((f: any) => f.signingToken === token);
        if (!targetField) {
            return res.status(404).json({ success: false, message: 'Signature field not found' });
        }

        const allFieldsSummary = sigReq.fields.map((f: any) => ({
            fieldId: f.fieldId,
            label: f.label,
            signerName: f.signerName,
            role: f.role,
            status: f.status,
            signedAt: f.signedAt,
            isCurrentParty: f.signingToken === token
        }));

        return res.status(200).json({
            success: true,
            data: {
                documentTitle: docRecord.title,
                content: docRecord.content,
                requestStatus: sigReq.status,
                field: {
                    fieldId: targetField.fieldId,
                    label: targetField.label,
                    signerName: targetField.signerName,
                    signerEmail: targetField.signerEmail,
                    role: targetField.role,
                    status: targetField.status,
                    signedAt: targetField.signedAt,
                    xPercent: targetField.xPercent,
                    yPercent: targetField.yPercent
                },
                allFieldsSummary
            }
        });
    } catch (error: any) {
        console.error('Error loading public signing session:', error);
        return res.status(500).json({ success: false, message: 'Failed to load signing session' });
    }
};

/**
 * Public endpoint for an external party to submit their signature into their designated field.
 * POST /api/signatures/public/:token/sign
 */
export const submitPublicSignature = async (req: Request, res: Response) => {
    try {
        const { token } = req.params;
        const { signatureHtml, signerName, verificationId } = req.body;

        if (!signatureHtml) {
            return res.status(400).json({ success: false, message: 'Signature content is required' });
        }

        const sigReq = await SignatureRequest.findOne({ 'fields.signingToken': token });
        if (!sigReq) {
            return res.status(404).json({ success: false, message: 'Invalid or expired signing link' });
        }

        const targetField = sigReq.fields.find((f: any) => f.signingToken === token);
        if (!targetField) {
            return res.status(404).json({ success: false, message: 'Signature field not found' });
        }

        if (targetField.status === 'signed') {
            return res.status(400).json({ success: false, message: 'This signature field has already been signed.' });
        }

        const docRecord = await Document.findById(sigReq.documentId);
        if (!docRecord) {
            return res.status(404).json({ success: false, message: 'Document no longer exists' });
        }

        // Replace the pending field overlay in Document.content with the signed signature
        let updatedContent = replaceOverlayFieldHtml(docRecord.content, targetField.fieldId, signatureHtml);
        if (!updatedContent.includes('vidhik-doc-footer-seal')) {
            const sealHtml = `<p class="vidhik-doc-footer-seal" style="margin-top: 32px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;">This document is digitally signed via VidhikAI.</p>`;
            if (updatedContent.includes('class="vidhik-doc-canvas"')) {
                const lastDiv = updatedContent.lastIndexOf('</div>');
                if (lastDiv !== -1) {
                    updatedContent = updatedContent.slice(0, lastDiv) + sealHtml + updatedContent.slice(lastDiv);
                }
            } else {
                updatedContent += sealHtml;
            }
        }
        docRecord.content = updatedContent;

        targetField.status = 'signed';
        targetField.signatureHtml = signatureHtml;
        targetField.verificationId = verificationId || '';
        targetField.signedAt = new Date();
        if (signerName && signerName.trim()) {
            targetField.signerName = signerName.trim();
        }

        const allSigned = sigReq.fields.every((f: any) => f.status === 'signed');
        sigReq.status = allSigned ? 'completed' : 'partially_signed';
        await sigReq.save();

        // Automatically finalize the document in My Documents once all required signatures are collected
        if (allSigned) {
            docRecord.status = 'final';
        }
        await docRecord.save();

        // Notify document owner
        await Notification.create({
            userId: String(sigReq.ownerId),
            userRole: 'user',
            title: allSigned ? 'All Parties Signed Document' : 'New Signature Received',
            message: allSigned
                ? `"${docRecord.title}" has been signed by all parties and saved as Final in My Documents.`
                : `${targetField.signerName} (${targetField.label}) signed "${docRecord.title}".`,
            type: 'system',
            link: '/documents/workspace'
        }).catch(() => {});

        return res.status(200).json({
            success: true,
            data: {
                content: docRecord.content,
                requestStatus: sigReq.status,
                allSigned
            }
        });
    } catch (error: any) {
        console.error('Error submitting public signature:', error);
        return res.status(500).json({ success: false, message: 'Failed to submit signature' });
    }
};
