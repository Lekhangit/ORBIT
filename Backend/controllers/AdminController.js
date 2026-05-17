const { errorResponse } = require('../utils/response');
const AdminService = require('../services/AdminService');

const badRequest = (res, message) => errorResponse(res, 400, message);
const notFound = (res, message) => errorResponse(res, 404, message);
const serverError = (res, message) => errorResponse(res, 500, message || 'Internal server error');

class AdminController {
    async getDashboardSummary(req, res) {
        try {
            const data = await AdminService.getDashboardSummary();
            return res.status(200).json({ success: true, data });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to load dashboard summary');
        }
    }

    async getUsers(req, res) {
        try {
            const { search, page, limit } = req.query || {};
            const data = await AdminService.listUsers({ search, page, limit });
            return res.status(200).json({ success: true, ...data });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to load users');
        }
    }

    async lockUser(req, res) {
        try {
            const userId = String(req.params?.userId || '').trim();
            if (!userId) return badRequest(res, 'userId is required');

            const updated = await AdminService.lockUser(userId, req.user || {});
            if (!updated) return notFound(res, 'User not found');

            return res.status(200).json({
                success: true,
                message: 'User locked',
                data: updated,
            });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to lock user');
        }
    }

    async unlockUser(req, res) {
        try {
            const userId = String(req.params?.userId || '').trim();
            if (!userId) return badRequest(res, 'userId is required');

            const updated = await AdminService.unlockUser(userId, req.user || {});
            if (!updated) return notFound(res, 'User not found');

            return res.status(200).json({
                success: true,
                message: 'User unlocked',
                data: updated,
            });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to unlock user');
        }
    }

    async getProjects(req, res) {
        try {
            const { search, page, limit } = req.query || {};
            const data = await AdminService.listProjects({ search, page, limit });
            return res.status(200).json({ success: true, ...data });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to load projects');
        }
    }

    async deleteProject(req, res) {
        try {
            const projectId = String(req.params?.projectId || '').trim();
            if (!projectId) return badRequest(res, 'projectId is required');

            const deleted = await AdminService.deleteProject(projectId, req.user || {});
            if (!deleted) return notFound(res, 'Project not found');

            return res.status(200).json({
                success: true,
                message: 'Project deleted',
                data: { publicId: deleted.publicId, name: deleted.name },
            });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to delete project');
        }
    }

    async getLogs(req, res) {
        try {
            const { action, actorId, targetType, from, to, page, limit } = req.query || {};
            const data = await AdminService.listLogs({
                action,
                actorId,
                targetType,
                from,
                to,
                page,
                limit,
            });
            return res.status(200).json({ success: true, ...data });
        } catch (error) {
            return serverError(res, error?.message || 'Failed to load audit logs');
        }
    }
}

module.exports = new AdminController();

