const mongoose = require('mongoose');
const User = require('../models/User');
const Project = require('../models/Project');
const Document = require('../models/Document');
const AuditLog = require('../models/AuditLog');

const toInt = (v, d) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
};

class AdminRepository {
    async getUserStats() {
        const [total, locked] = await Promise.all([
            User.countDocuments({}),
            User.countDocuments({ isBlocked: true }),
        ]);
        return {
            total,
            locked,
            active: Math.max(0, total - locked),
        };
    }

    async listUsers({ search = '', page = 1, limit = 20 } = {}) {
        const query = {};
        const normalizedSearch = String(search || '').trim();
        if (normalizedSearch) {
            query.$or = [
                { email: { $regex: normalizedSearch, $options: 'i' } },
                { fullName: { $regex: normalizedSearch, $options: 'i' } },
            ];
        }

        const pageNum = toInt(page, 1);
        const limitNum = toInt(limit, 20);
        const skip = (pageNum - 1) * limitNum;

        const [total, rows] = await Promise.all([
            User.countDocuments(query),
            User.find(query)
                .select('-password -refreshTokens -resetCode -resetPasswordToken -__v -_id')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum),
        ]);

        return {
            items: rows,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum) || 1,
            },
        };
    }

    async setUserLocked(userPublicId, locked) {
        return await User.findOneAndUpdate(
            { publicId: userPublicId },
            {
                isBlocked: Boolean(locked),
                updatedAt: new Date(),
            },
            { new: true }
        ).select('-password -refreshTokens -resetCode -resetPasswordToken -__v -_id');
    }

    async getProjectStats() {
        const total = await Project.countDocuments({});
        const archived = await Project.countDocuments({
            $or: [
                { isArchived: true },
                { status: 'Archived' },
                { status: 'archived' },
                { archivedAt: { $exists: true, $ne: null } },
            ],
        });
        return {
            total,
            archived,
            active: Math.max(0, total - archived),
        };
    }

    async listProjects({ search = '', page = 1, limit = 20 } = {}) {
        const query = {};
        const normalizedSearch = String(search || '').trim();
        if (normalizedSearch) {
            query.$or = [
                { name: { $regex: normalizedSearch, $options: 'i' } },
                { description: { $regex: normalizedSearch, $options: 'i' } },
            ];
        }

        const pageNum = toInt(page, 1);
        const limitNum = toInt(limit, 20);
        const skip = (pageNum - 1) * limitNum;

        const [total, rows] = await Promise.all([
            Project.countDocuments(query),
            Project.find(query)
                .select('-_id -__v')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum),
        ]);

        return {
            items: rows,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum) || 1,
            },
        };
    }

    async deleteProjectByPublicId(projectPublicId) {
        return await Project.findOneAndDelete({ publicId: projectPublicId });
    }

    async getDocumentStats() {
        const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const [total, recentUploads] = await Promise.all([
            Document.countDocuments({}),
            Document.countDocuments({ createdAt: { $gte: since } }),
        ]);
        return { total, recentUploads };
    }

    async collectionExists(name) {
        const db = mongoose.connection?.db;
        if (!db) return false;
        const found = await db.listCollections({ name }).toArray();
        return found.length > 0;
    }

    async groupCountsByField(collectionName, fieldName, allowedKeys) {
        const exists = await this.collectionExists(collectionName);
        const output = Object.fromEntries(allowedKeys.map((k) => [k, 0]));
        const normalizedKeyMap = new Map(
            allowedKeys.map((k) => [String(k).toLowerCase(), k])
        );
        if (!exists) return output;

        const rows = await mongoose.connection.db.collection(collectionName).aggregate([
            { $group: { _id: `$${fieldName}`, count: { $sum: 1 } } },
        ]).toArray();

        rows.forEach((row) => {
            const raw = String(row._id || '').trim();
            const mappedKey = normalizedKeyMap.get(raw.toLowerCase());
            if (mappedKey && mappedKey in output) output[mappedKey] = row.count;
        });
        return output;
    }

    async groupCountsByFieldAny(collectionNames, fieldName, allowedKeys) {
        for (const name of collectionNames) {
            const exists = await this.collectionExists(name);
            if (exists) {
                return await this.groupCountsByField(name, fieldName, allowedKeys);
            }
        }
        return Object.fromEntries(allowedKeys.map((k) => [k, 0]));
    }

    async getProjectTrend(days = 7) {
        const start = new Date();
        start.setDate(start.getDate() - (days - 1));
        start.setHours(0, 0, 0, 0);

        const rows = await Project.aggregate([
            { $match: { createdAt: { $gte: start } } },
            {
                $group: {
                    _id: {
                        $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
                    },
                    count: { $sum: 1 },
                },
            },
            { $sort: { _id: 1 } },
        ]);

        const map = new Map(rows.map((r) => [r._id, r.count]));
        const trend = [];
        for (let i = 0; i < days; i += 1) {
            const d = new Date(start);
            d.setDate(start.getDate() + i);
            const key = d.toISOString().slice(0, 10);
            trend.push({
                date: key,
                created: map.get(key) || 0,
            });
        }
        return trend;
    }

    async listAuditLogs({
        action,
        actorId,
        targetType,
        from,
        to,
        page = 1,
        limit = 20,
    } = {}) {
        const query = {};
        if (action) query.action = String(action).trim();
        if (actorId) query.actorId = String(actorId).trim();
        if (targetType) query.targetType = String(targetType).trim();
        if (from || to) {
            query.createdAt = {};
            if (from) query.createdAt.$gte = new Date(from);
            if (to) query.createdAt.$lte = new Date(to);
        }

        const pageNum = toInt(page, 1);
        const limitNum = toInt(limit, 20);
        const skip = (pageNum - 1) * limitNum;

        const [total, rows] = await Promise.all([
            AuditLog.countDocuments(query),
            AuditLog.find(query)
                .select('-_id -__v')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum),
        ]);

        return {
            items: rows,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum) || 1,
            },
        };
    }
}

module.exports = new AdminRepository();

