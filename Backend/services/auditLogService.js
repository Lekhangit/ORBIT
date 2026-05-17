const AuditLog = require('../models/AuditLog');

async function writeAuditLog({
    actorId,
    actorEmail = '',
    action,
    targetType,
    targetId,
    metadata = {},
}) {
    try {
        await AuditLog.create({
            actorId,
            actorEmail,
            action,
            targetType,
            targetId,
            metadata,
            createdAt: new Date(),
        });
    } catch (error) {
        console.error('[AuditLog] write failed:', error?.message || error);
    }
}

module.exports = {
    writeAuditLog,
};

