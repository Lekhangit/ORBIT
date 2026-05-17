const express = require('express');
const AdminController = require('../controllers/AdminController');
const { authenticate, checkRole } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authenticate, checkRole('admin', 'Admin'));

router.get('/dashboard/summary', (req, res) =>
    AdminController.getDashboardSummary(req, res)
);

router.get('/users', (req, res) =>
    AdminController.getUsers(req, res)
);

router.patch('/users/:userId/lock', (req, res) =>
    AdminController.lockUser(req, res)
);

router.patch('/users/:userId/unlock', (req, res) =>
    AdminController.unlockUser(req, res)
);

router.get('/projects', (req, res) =>
    AdminController.getProjects(req, res)
);

router.delete('/projects/:projectId', (req, res) =>
    AdminController.deleteProject(req, res)
);

router.get('/logs', (req, res) =>
    AdminController.getLogs(req, res)
);

module.exports = router;

