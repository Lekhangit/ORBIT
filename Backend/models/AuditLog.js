const mongoose = require('mongoose');
const crypto = require('crypto');

const AuditLogSchema = new mongoose.Schema({
    publicId: {
        type: String,
        unique: true,
        index: true,
        default: () => crypto.randomUUID(),
    },
    actorId: { type: String, required: true, index: true },
    actorEmail: { type: String, default: '', trim: true },
    action: { type: String, required: true, index: true, trim: true },
    targetType: { type: String, required: true, index: true, trim: true },
    targetId: { type: String, required: true, index: true, trim: true },
    metadata: { type: Object, default: {} },
    createdAt: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('AuditLog', AuditLogSchema);

