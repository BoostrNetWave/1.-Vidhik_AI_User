import mongoose from 'mongoose';

const signatureFieldSchema = new mongoose.Schema({
    fieldId: {
        type: String,
        required: true
    },
    role: {
        type: String,
        default: 'party'
    },
    label: {
        type: String,
        required: true
    },
    signerName: {
        type: String,
        required: true,
        trim: true
    },
    signerEmail: {
        type: String,
        trim: true,
        lowercase: true,
        default: ''
    },
    isOwner: {
        type: Boolean,
        default: false
    },
    xPercent: {
        type: Number,
        required: true
    },
    yPercent: {
        type: Number,
        required: true
    },
    widthPx: {
        type: Number,
        default: 180
    },
    pageNumber: {
        type: Number,
        default: 1
    },
    status: {
        type: String,
        enum: ['pending', 'signed'],
        default: 'pending'
    },
    signingToken: {
        type: String,
        index: true
    },
    signatureHtml: {
        type: String,
        default: ''
    },
    verificationId: {
        type: String,
        default: ''
    },
    signedAt: {
        type: Date,
        default: null
    }
}, { _id: false });

const signatureRequestSchema = new mongoose.Schema({
    documentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Document',
        required: true,
        index: true
    },
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    documentTitle: {
        type: String,
        required: true,
        trim: true
    },
    fields: [signatureFieldSchema],
    status: {
        type: String,
        enum: ['draft', 'pending_signatures', 'partially_signed', 'completed'],
        default: 'pending_signatures'
    }
}, {
    timestamps: true
});

const SignatureRequest = mongoose.model('SignatureRequest', signatureRequestSchema);

export default SignatureRequest;
