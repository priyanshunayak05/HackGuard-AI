
import express from 'express';
const router = express.Router();

import * as hackathonController from '../controllers/hackathon.controller.js';
import * as criteriaController from '../controllers/criteria.controller.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

// --- Admin-only routes (must come before /:hackathonId to avoid clash) ---
router.get('/admin/created-by-me',
    requireAuth, requireRole('admin'),
    hackathonController.getMyHackathons
);

// --- Public routes ---
router.get('/', hackathonController.getAllHackathons);
router.get('/:hackathonId', hackathonController.getHackathonById);

// --- Admin CRUD ---
router.post('/',
    requireAuth, requireRole('admin'),
    hackathonController.createHackathon
);
router.put('/:hackathonId',
    requireAuth, requireRole('admin'),
    hackathonController.editHackathon
);
router.patch('/:hackathonId/status',
    requireAuth, requireRole('admin'),
    hackathonController.updatePublishedStatus
);
// Same action with PUT, for browsers/extensions/proxies that block PATCH in CORS preflight
router.put('/:hackathonId/status',
    requireAuth, requireRole('admin'),
    hackathonController.updatePublishedStatus
);
router.delete('/:hackathonId',
    requireAuth, requireRole('admin'),
    hackathonController.deleteHackathon
);
router.get('/:hackathonId/registrations',
    requireAuth, requireRole('admin'),
    hackathonController.getHackathonRegistrations
);

// --- Evaluation Criteria (read by anyone logged in, write by admin) ---
router.get('/:hackathonId/criteria',
    requireAuth,
    criteriaController.getCriteria
);
router.post('/:hackathonId/criteria',
    requireAuth, requireRole('admin'),
    criteriaController.addCriterion
);
router.put('/:hackathonId/criteria/:criterionId',
    requireAuth, requireRole('admin'),
    criteriaController.updateCriterion
);
router.delete('/:hackathonId/criteria/:criterionId',
    requireAuth, requireRole('admin'),
    criteriaController.deleteCriterion
);

export default router;
