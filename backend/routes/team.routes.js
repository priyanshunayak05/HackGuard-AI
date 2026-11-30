
import express from 'express';
const router = express.Router();

import * as teamController from '../controllers/team.controller.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

// All team routes require a logged-in candidate (or admin for view)
router.post('/',
    requireAuth, requireRole('candidate'),
    teamController.createTeam
);

router.get('/my-teams',
    requireAuth, requireRole('candidate'),
    teamController.getMyTeams
);

router.get('/browse',
    requireAuth,
    teamController.browseTeams
);

router.post('/:teamId/join-request',
    requireAuth, requireRole('candidate'),
    teamController.requestToJoinTeam
);

router.post('/:teamId/join-requests/:requestId/respond',
    requireAuth, requireRole('candidate'),
    teamController.respondToJoinRequest
);

router.get('/invitations',
    requireAuth, requireRole('candidate'),
    teamController.getMyInvitations
);

router.post('/invitations/:token/accept',
    requireAuth, requireRole('candidate'),
    teamController.acceptInvitation
);

router.post('/invitations/:token/reject',
    requireAuth, requireRole('candidate'),
    teamController.rejectInvitation
);

// Accept / reject by invitation ID (no raw token required — for logged-in users)
router.post('/invitations/:inviteId/accept-by-id',
    requireAuth, requireRole('candidate'),
    teamController.acceptInvitationById
);

router.post('/invitations/:inviteId/reject-by-id',
    requireAuth, requireRole('candidate'),
    teamController.rejectInvitationById
);

router.get('/:teamId',
    requireAuth,
    teamController.getTeamById
);

router.post('/:teamId/invite',
    requireAuth, requireRole('candidate'),
    teamController.inviteMember
);

router.delete('/:teamId/invite/:inviteId',
    requireAuth, requireRole('candidate'),
    teamController.cancelInvitation
);

router.post('/:teamId/enroll/:hackathonId',
    requireAuth, requireRole('candidate'),
    teamController.enrollTeam
);

router.delete('/:teamId',
    requireAuth, requireRole('candidate'),
    teamController.deleteTeam
);

router.delete('/:teamId/members/:userId',
    requireAuth, requireRole('candidate'),
    teamController.removeMember
);

export default router;
