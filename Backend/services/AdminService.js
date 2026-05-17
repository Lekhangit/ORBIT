const AdminRepository = require('../repositories/AdminRepository');
const { getJson, setJson, delKeys } = require('./cacheService');
const { writeAuditLog } = require('./auditLogService');
const { broadcastAll } = require('./socketService');

const DASHBOARD_CACHE_KEY = 'admin:dashboard:summary:v1';
const DASHBOARD_TTL_SECONDS = 30;

class AdminService {
    async getDashboardSummary() {
        const cached = await getJson(DASHBOARD_CACHE_KEY);
        if (cached) return cached;

        const [
            users,
            projects,
            documents,
            tasks,
            changeRequests,
            clashes,
            projectTrend,
        ] = await Promise.all([
            AdminRepository.getUserStats(),
            AdminRepository.getProjectStats(),
            AdminRepository.getDocumentStats(),
            AdminRepository.groupCountsByFieldAny(
                ['tasks', 'task'],
                'status',
                ['todo', 'inProgress', 'done', 'blocked']
            ),
            AdminRepository.groupCountsByFieldAny(
                ['changeRequests', 'changerequests', 'change_requests'],
                'status',
                ['submitted', 'inReview', 'approved', 'rejected']
            ),
            AdminRepository.groupCountsByFieldAny(
                ['clashes', 'clash'],
                'severity',
                ['high', 'medium', 'low', 'resolved']
            ),
            AdminRepository.getProjectTrend(7),
        ]);

        const summary = {
            users,
            projects,
            documents,
            tasks,
            changeRequests,
            clashes,
            charts: {
                projectTrend,
            },
        };

        await setJson(DASHBOARD_CACHE_KEY, summary, DASHBOARD_TTL_SECONDS);
        return summary;
    }

    async listUsers(filters) {
        return await AdminRepository.listUsers(filters);
    }

    async lockUser(userPublicId, actor) {
        const updated = await AdminRepository.setUserLocked(userPublicId, true);
        if (!updated) return null;

        await writeAuditLog({
            actorId: actor.id,
            actorEmail: actor.email,
            action: 'user.lock',
            targetType: 'user',
            targetId: userPublicId,
            metadata: { isBlocked: true },
        });
        await delKeys([DASHBOARD_CACHE_KEY]);
        broadcastAll('admin:user:locked', { userId: userPublicId });
        return updated;
    }

    async unlockUser(userPublicId, actor) {
        const updated = await AdminRepository.setUserLocked(userPublicId, false);
        if (!updated) return null;

        await writeAuditLog({
            actorId: actor.id,
            actorEmail: actor.email,
            action: 'user.unlock',
            targetType: 'user',
            targetId: userPublicId,
            metadata: { isBlocked: false },
        });
        await delKeys([DASHBOARD_CACHE_KEY]);
        broadcastAll('admin:user:unlocked', { userId: userPublicId });
        return updated;
    }

    async listProjects(filters) {
        return await AdminRepository.listProjects(filters);
    }

    async deleteProject(projectPublicId, actor) {
        const deleted = await AdminRepository.deleteProjectByPublicId(projectPublicId);
        if (!deleted) return null;

        await writeAuditLog({
            actorId: actor.id,
            actorEmail: actor.email,
            action: 'project.delete',
            targetType: 'project',
            targetId: projectPublicId,
            metadata: { name: deleted.name || '' },
        });
        await delKeys([DASHBOARD_CACHE_KEY]);
        broadcastAll('admin:project:deleted', { projectId: projectPublicId });
        return deleted;
    }

    async listLogs(filters) {
        return await AdminRepository.listAuditLogs(filters);
    }
}

module.exports = new AdminService();

