/**
 * Utility functions for Digital Signature detection & placement in document HTML.
 * - Detects existing digital signatures (.vidhik-signature-block) and
 *   generated signature placeholders (underscores, [Signature], Authorized Signatory, etc.)
 * - Inserts/replaces the signature into the exact target slot without duplicating
 *   or corrupting surrounding document structure.
 */

export interface SignatureSlot {
    id: string;
    label: string;
    type: 'existing-digital' | 'placeholder-line';
    alignment?: 'left' | 'center' | 'right';
}

const SIGNATURE_KEYWORD_RE =
    /\b(sign(?:ed|ature|atory)?|authori[sz]ed|witness|chairperson|chairman|secretary|director|executant|transferor|transferee|disclosing|receiving|employer|employee|client|consultant|licensor|licensee|assignor|assignee|investor|intern|accepted\s+by|for\s+[A-Z[])\b/i;

const EXPLICIT_PLACEHOLDER_RE =
    /(\[(?:Authori[sz]ed\s+Signatory|Signatory\s+Name|Signature[^\]]*|Employee\s+Signature[^\]]*|Chairperson\s+Name|Secretary\s+Name)\]|\(Signature\)|\[Signature\]|Signature\s*&\s*Date|Signed\s+by\s*:)/i;

const UNDERSCORE_LINE_RE = /_{4,}/;

/**
 * Checks whether a DOM element is inside an already-inserted digital signature block.
 */
function isInsideDigitalSigBlock(el: Element | null): boolean {
    if (!el) return false;
    return Boolean(el.closest('.vidhik-signature-block, #digital-signature-block'));
}

/**
 * Finds the best enclosing slot container (<td>, <th>, <p>, or leaf-like <div>)
 * for a signature text node.
 */
function findSlotContainer(node: Node, body: HTMLElement): HTMLElement | null {
    let curr: HTMLElement | null = node.parentElement;
    while (curr && curr !== body) {
        const tag = curr.tagName;
        if (tag === 'TD' || tag === 'TH') {
            return curr;
        }
        if (tag === 'P') {
            // If <p> is inside a <td>, prefer the <td> so the whole cell is one slot
            const td = curr.closest('td, th') as HTMLElement | null;
            if (td && body.contains(td)) return td;
            return curr;
        }
        if (tag === 'DIV') {
            // Avoid selecting a huge outer document wrapper div
            const hasLargeStructure = curr.querySelector('table, h1, h2');
            const textLen = (curr.textContent || '').trim().length;
            if (!hasLargeStructure && textLen < 450) {
                return curr;
            }
        }
        curr = curr.parentElement;
    }
    return node.parentElement && node.parentElement !== body ? node.parentElement : null;
}

/**
 * Determines the natural horizontal alignment of a slot container.
 */
function detectContainerAlignment(container: HTMLElement): 'left' | 'center' | 'right' {
    const styleAttr = (container.getAttribute('style') || '').toLowerCase();
    const classAttr = (container.getAttribute('class') || '').toLowerCase();
    if (styleAttr.includes('text-align: right') || styleAttr.includes('text-align:right') || classAttr.includes('ql-align-right')) {
        return 'right';
    }
    if (styleAttr.includes('text-align: center') || styleAttr.includes('text-align:center') || classAttr.includes('ql-align-center')) {
        return 'center';
    }
    return 'left';
}

/**
 * Builds a clean, human-readable label for a detected signature container.
 */
function buildSlotLabel(container: HTMLElement, index: number): string {
    const raw = (container.textContent || '')
        .replace(/_{3,}/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!raw) return `Signature Slot ${index + 1}`;
    const trimmed = raw.length > 68 ? raw.slice(0, 65).trim() + '...' : raw;
    return trimmed;
}

/**
 * Finds all signature slot containers in a parsed document body.
 */
function collectSlotElements(doc: Document): Array<{
    id: string;
    label: string;
    type: 'existing-digital' | 'placeholder-line';
    element: HTMLElement;
    alignment: 'left' | 'center' | 'right';
}> {
    const results: Array<{
        id: string;
        label: string;
        type: 'existing-digital' | 'placeholder-line';
        element: HTMLElement;
        alignment: 'left' | 'center' | 'right';
    }> = [];

    const seenElements = new Set<HTMLElement>();

    // 1. Existing digital signature blocks
    const existingBlocks = doc.body.querySelectorAll('.vidhik-signature-block, #digital-signature-block');
    existingBlocks.forEach((el, idx) => {
        const htmlEl = el as HTMLElement;
        seenElements.add(htmlEl);
        const org = htmlEl.querySelector('.sig-org')?.textContent?.trim();
        const name = htmlEl.querySelector('.sig-name')?.textContent?.trim();
        const label = [org, name].filter(Boolean).join(' — ') || `Existing Digital Signature ${idx + 1}`;
        const align: 'left' | 'center' | 'right' = htmlEl.classList.contains('align-right')
            ? 'right'
            : htmlEl.classList.contains('align-center')
                ? 'center'
                : 'left';
        results.push({
            id: `existing-sig-${idx}`,
            label: `Signed: ${label}`,
            type: 'existing-digital',
            element: htmlEl,
            alignment: align,
        });
    });

    // 2. Placeholder lines / execution cells
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const candidateContainers: HTMLElement[] = [];
    let currentNode = walker.nextNode();
    while (currentNode) {
        const text = currentNode.textContent || '';
        if ((UNDERSCORE_LINE_RE.test(text) || EXPLICIT_PLACEHOLDER_RE.test(text)) && !isInsideDigitalSigBlock(currentNode.parentElement)) {
            const container = findSlotContainer(currentNode, doc.body);
            if (container && !seenElements.has(container) && !isInsideDigitalSigBlock(container)) {
                const containerText = (container.textContent || '').trim();
                const hasUnderscore = UNDERSCORE_LINE_RE.test(text);
                const hasSigContext =
                    SIGNATURE_KEYWORD_RE.test(containerText) ||
                    EXPLICIT_PLACEHOLDER_RE.test(containerText) ||
                    (hasUnderscore && containerText.length < 220);

                if (hasSigContext) {
                    seenElements.add(container);
                    candidateContainers.push(container);
                }
            }
        }
        currentNode = walker.nextNode();
    }

    // Deduplicate if a container is an ancestor of another candidate
    const filtered = candidateContainers.filter(
        (c) => !candidateContainers.some((other) => other !== c && c.contains(other))
    );

    filtered.forEach((container, idx) => {
        results.push({
            id: `slot-${idx}`,
            label: buildSlotLabel(container, idx),
            type: 'placeholder-line',
            element: container,
            alignment: detectContainerAlignment(container),
        });
    });

    return results;
}

/**
 * Scans document HTML and returns all detected signature slots
 * (both existing digital signatures and blank generated signature placeholders).
 */
export function detectSignatureSlots(html: string): SignatureSlot[] {
    if (!html || !html.trim() || typeof DOMParser === 'undefined') {
        return [];
    }
    try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return collectSlotElements(doc).map(({ id, label, type, alignment }) => ({
            id,
            label,
            type,
            alignment,
        }));
    } catch {
        return [];
    }
}

/**
 * Replaces the blank signature placeholder inside a slot container with the digital signature block,
 * preserving leading context (e.g. "For Company Name" or "Signed for the Disclosing Party:")
 * while removing redundant underscore lines & generic placeholder labels below it.
 */
function insertIntoPlaceholderContainer(container: HTMLElement, newSigEl: HTMLElement): void {
    const slotAlignment = detectContainerAlignment(container);
    newSigEl.classList.add('in-slot');
    newSigEl.style.marginTop = '8px';
    newSigEl.style.marginBottom = '4px';

    if (slotAlignment === 'right') {
        newSigEl.classList.remove('align-left', 'align-center');
        newSigEl.classList.add('align-right');
        newSigEl.style.marginLeft = 'auto';
        newSigEl.style.marginRight = '0';
    } else if (slotAlignment === 'center') {
        newSigEl.classList.remove('align-left', 'align-right');
        newSigEl.classList.add('align-center');
        newSigEl.style.marginLeft = 'auto';
        newSigEl.style.marginRight = 'auto';
        newSigEl.style.textAlign = 'center';
    } else {
        newSigEl.classList.remove('align-right', 'align-center');
        newSigEl.classList.add('align-left');
        newSigEl.style.marginLeft = '0';
        newSigEl.style.marginRight = 'auto';
    }

    // If the container is just a single <p> holding only underscores / [Signature]
    const rawText = (container.textContent || '').replace(/_{3,}/g, '').trim();
    const isPurePlaceholderPara =
        container.tagName === 'P' &&
        (rawText === '' || EXPLICIT_PLACEHOLDER_RE.test(rawText) && rawText.length < 40);

    if (isPurePlaceholderPara) {
        container.replaceWith(newSigEl);
        return;
    }

    // Walk childNodes in order: keep header content BEFORE the underscore/signature marker,
    // remove the underscore line & trailing generic placeholder lines (Name/Designation, [Signatory Name], Date: [Date], etc.)
    const children = Array.from(container.childNodes);
    let markerIndex = -1;

    for (let i = 0; i < children.length; i++) {
        const text = children[i].textContent || '';
        if (UNDERSCORE_LINE_RE.test(text) || EXPLICIT_PLACEHOLDER_RE.test(text)) {
            markerIndex = i;
            break;
        }
    }

    if (markerIndex !== -1) {
        // Trim trailing <br> spam right before the marker down to at most 1 <br>
        let removeFrom = markerIndex;
        let brCount = 0;
        for (let i = markerIndex - 1; i >= 0; i--) {
            const child = children[i];
            if (child.nodeName === 'BR') {
                brCount++;
                if (brCount > 1) {
                    removeFrom = i;
                }
            } else if (child.nodeType === Node.TEXT_NODE && !(child.textContent || '').trim()) {
                continue;
            } else {
                break;
            }
        }

        // Preserve any "Place: ..." line if it has a concrete non-placeholder value
        let preservedPlaceNodes: Node[] = [];
        for (let i = markerIndex + 1; i < children.length; i++) {
            const text = (children[i].textContent || '').trim();
            if (/^place\s*:/i.test(text) && !/\[place\]/i.test(text)) {
                preservedPlaceNodes.push(children[i].cloneNode(true));
            }
        }

        // Remove everything from removeFrom onwards
        for (let i = children.length - 1; i >= removeFrom; i--) {
            container.removeChild(children[i]);
        }

        container.appendChild(newSigEl);
        preservedPlaceNodes.forEach((n) => {
            const p = document.createElement('p');
            p.style.fontSize = '11px';
            p.style.color = '#64748b';
            p.style.margin = '2px 0';
            p.appendChild(n);
            container.appendChild(p);
        });
        return;
    }

    // Fallback: append inside container
    container.appendChild(newSigEl);
}

/**
 * Inserts or replaces a digital signature in document HTML.
 * - If targetSlotId is specified, targets that exact slot (or 'append' to add at the end).
 * - If targetSlotId is omitted:
 *   1. If an existing .vidhik-signature-block exists and no empty placeholder slots remain, replaces it.
 *   2. If blank generated signature slots exist, places into the first blank slot.
 *   3. Otherwise appends cleanly at the end of the document.
 */
export function applyOrReplaceSignature(
    currentHtml: string,
    newSignatureHtml: string,
    options?: { targetSlotId?: string }
): string {
    if (!currentHtml || !currentHtml.trim()) {
        return newSignatureHtml;
    }

    if (typeof DOMParser === 'undefined') {
        return currentHtml.trim() + '\n\n' + newSignatureHtml;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(currentHtml, 'text/html');
    const sigDoc = parser.parseFromString(newSignatureHtml, 'text/html');
    const newSigEl = sigDoc.body.firstElementChild as HTMLElement | null;

    if (!newSigEl) {
        return currentHtml;
    }

    const slots = collectSlotElements(doc);
    const targetId = options?.targetSlotId;

    if (targetId && targetId !== 'append') {
        const match = slots.find((s) => s.id === targetId);
        if (match) {
            if (match.type === 'existing-digital') {
                if (match.element.classList.contains('in-slot')) {
                    newSigEl.classList.add('in-slot');
                    newSigEl.style.marginTop = '8px';
                    newSigEl.style.marginBottom = '4px';
                }
                match.element.replaceWith(newSigEl);
            } else {
                insertIntoPlaceholderContainer(match.element, newSigEl);
            }
            return doc.body.innerHTML;
        }
    }

    if (!targetId) {
        // Prefer replacing an existing digital signature if there are no remaining blank placeholder slots,
        // or if the only slots are existing digital signatures
        const firstPlaceholder = slots.find((s) => s.type === 'placeholder-line');
        const firstExisting = slots.find((s) => s.type === 'existing-digital');

        if (firstExisting && !firstPlaceholder) {
            if (firstExisting.element.classList.contains('in-slot')) {
                newSigEl.classList.add('in-slot');
                newSigEl.style.marginTop = '8px';
                newSigEl.style.marginBottom = '4px';
            }
            firstExisting.element.replaceWith(newSigEl);
            return doc.body.innerHTML;
        }

        if (firstPlaceholder) {
            insertIntoPlaceholderContainer(firstPlaceholder.element, newSigEl);
            return doc.body.innerHTML;
        }
    }

    // 'append' or no slots found: append cleanly at the end of document body
    doc.body.appendChild(newSigEl);
    return doc.body.innerHTML;
}

export interface PlacedSignatureField {
    fieldId: string;
    role: string;
    label: string;
    signerName: string;
    signerEmail?: string;
    isOwner: boolean;
    xPercent: number;
    yPercent: number;
    widthPx?: number;
    pageNumber: number;
    status: 'pending' | 'signed';
    signatureHtml?: string;
    verificationId?: string;
    signingToken?: string;
}

function escapeAttr(val: string): string {
    return (val || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Extracts any previously placed .vidhik-sig-overlay fields from document HTML
 * and returns the clean underlying base HTML without overlays.
 */
export function extractSignatureOverlays(html: string): {
    baseHtml: string;
    existingOverlays: PlacedSignatureField[];
} {
    if (!html || !html.trim() || typeof DOMParser === 'undefined') {
        return { baseHtml: html || '', existingOverlays: [] };
    }

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const overlays = doc.body.querySelectorAll('.vidhik-sig-overlay');
    const existingOverlays: PlacedSignatureField[] = [];

    overlays.forEach((el, idx) => {
        const htmlEl = el as HTMLElement;
        const leftStr = htmlEl.style.left || '10%';
        const topStr = htmlEl.style.top || '80%';
        const xPercent = parseFloat(leftStr) || 10;
        const yPercent = parseFloat(topStr) || 80;
        const status = (htmlEl.getAttribute('data-status') === 'signed' ? 'signed' : 'pending') as 'pending' | 'signed';

        let cleanSigHtml: string | undefined = undefined;
        if (status === 'signed') {
            const imgEl = htmlEl.querySelector('img.sig-img, img') as HTMLImageElement | null;
            const typedEl = htmlEl.querySelector('.sig-typed') as HTMLElement | null;
            if (imgEl) {
                const src = imgEl.getAttribute('src') || '';
                cleanSigHtml = `<img src="${escapeAttr(src)}" class="sig-img" alt="Signature" style="width: 100%; height: auto; display: block; object-fit: contain;" />`;
            } else if (typedEl) {
                typedEl.style.width = '100%';
                cleanSigHtml = typedEl.outerHTML;
            } else {
                cleanSigHtml = htmlEl.innerHTML;
            }
        }

        existingOverlays.push({
            fieldId: htmlEl.getAttribute('data-field-id') || `field-${idx + 1}`,
            role: htmlEl.getAttribute('data-role') || 'party',
            label: htmlEl.getAttribute('data-label') || 'Signatory',
            signerName: htmlEl.getAttribute('data-signer-name') || 'Signatory',
            signerEmail: htmlEl.getAttribute('data-signer-email') || '',
            isOwner: htmlEl.getAttribute('data-is-owner') === 'true',
            xPercent,
            yPercent,
            widthPx: parseInt(htmlEl.getAttribute('data-width') || '180', 10) || 180,
            pageNumber: parseInt(htmlEl.getAttribute('data-page') || '1', 10) || 1,
            status,
            signatureHtml: cleanSigHtml,
        });
        htmlEl.remove();
    });

    // Strip any legacy standalone .vidhik-signature-block boxes from older versions
    doc.body.querySelectorAll('.vidhik-signature-block, #digital-signature-block').forEach((el) => el.remove());

    // Remove footer seal so it is never duplicated
    doc.body.querySelectorAll('.vidhik-doc-footer-seal').forEach((el) => el.remove());

    // Unwrap .vidhik-doc-canvas if present
    const canvasWrapper = doc.body.querySelector('.vidhik-doc-canvas');
    if (canvasWrapper) {
        const parent = canvasWrapper.parentNode;
        while (canvasWrapper.firstChild && parent) {
            parent.insertBefore(canvasWrapper.firstChild, canvasWrapper);
        }
        canvasWrapper.remove();
    }

    return {
        baseHtml: doc.body.innerHTML,
        existingOverlays,
    };
}

/**
 * Renders document HTML wrapped in .vidhik-doc-canvas with all placed signature
 * overlays positioned at their exact (xPercent, yPercent) coordinates.
 */
export function renderDocumentWithSignatureOverlays(
    rawHtml: string,
    fields: PlacedSignatureField[]
): string {
    const { baseHtml } = extractSignatureOverlays(rawHtml);
    if (!fields || fields.length === 0) {
        return baseHtml;
    }

    const overlayHtml = fields.map((field) => {
        const widthPx = field.widthPx || 180;
        const inner =
            field.status === 'signed' && field.signatureHtml
                ? field.signatureHtml
                : `<span class="vidhik-pending-field" style="display: block; border: 1.5px dashed #18181b; background: rgba(255, 255, 255, 0.94); border-radius: 6px; padding: 8px 12px; min-width: 170px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;">
                    <span style="display: block; font-size: 9.5px; font-weight: 700; color: #18181b; text-transform: uppercase; letter-spacing: 0.4px;">Signature Required</span>
                    <span style="display: block; font-size: 12px; font-weight: 600; color: #0f172a; margin-top: 2px;">${escapeAttr(field.signerName)}</span>
                    <span style="display: block; font-size: 10.5px; color: #64748b;">${escapeAttr(field.label)}</span>
                </span>`;

        return `<div class="vidhik-sig-overlay" data-field-id="${escapeAttr(field.fieldId)}" data-role="${escapeAttr(field.role)}" data-label="${escapeAttr(field.label)}" data-signer-name="${escapeAttr(field.signerName)}" data-signer-email="${escapeAttr(field.signerEmail || '')}" data-is-owner="${field.isOwner ? 'true' : 'false'}" data-status="${field.status}" data-page="${field.pageNumber}" data-width="${widthPx}" style="position: absolute; left: ${field.xPercent.toFixed(2)}%; top: ${field.yPercent.toFixed(2)}%; width: ${widthPx}px; z-index: 20;">${inner}</div>`;
    }).join('');

    const hasAnySigned = fields.some((f) => f.status === 'signed');
    const footerSealHtml = hasAnySigned
        ? `<p class="vidhik-doc-footer-seal" style="margin-top: 32px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;">This document is digitally signed via VidhikAI.</p>`
        : '';

    return `<div class="vidhik-doc-canvas" style="position: relative; width: 100%;">${baseHtml}${footerSealHtml}${overlayHtml}</div>`;
}
