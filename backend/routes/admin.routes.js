
import express from 'express';
const router = express.Router();

import * as adminController from '../controllers/admin.controller.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const adminOnly = [requireAuth, requireRole('admin')];

router.get('/stats', ...adminOnly, adminController.getDashboardStats);
router.get('/participants', ...adminOnly, adminController.getParticipants);
router.get('/teams', ...adminOnly, adminController.getAllTeams);
router.get('/enrollments', ...adminOnly, adminController.getAllEnrollments);

export default router;
