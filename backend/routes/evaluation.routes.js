import express from 'express';
import * as evaluationController from '../controllers/evaluation.controller.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import submissionUploads from '../middleware/submissionUploads.js';

const router = express.Router();

// Candidate (Team Leader) submits GitHub repo (standard & live SSE stream)
router.post('/', requireAuth, requireRole('candidate'), submissionUploads, evaluationController.submitProject);
router.post('/stream', requireAuth, requireRole('candidate'), submissionUploads, evaluationController.submitProjectStream);

// Candidate views their teams' submissions
router.get('/my', requireAuth, requireRole('candidate'), evaluationController.getMySubmissions);

// Admin lists all submissions for a hackathon
router.get('/hackathon/:hackathonId', requireAuth, requireRole('admin'), evaluationController.getHackathonSubmissions);

// Admin runs deterministic cross-team plagiarism comparison for a hackathon
router.get('/hackathon/:hackathonId/plagiarism', requireAuth, requireRole('admin'), evaluationController.getHackathonPlagiarism);

// Admin publishes final results for a hackathon
router.post('/hackathon/:hackathonId/publish', requireAuth, requireRole('admin'), evaluationController.publishHackathonResults);

// Leaderboard (Admin sees evaluated; Participants see published)
router.get('/hackathon/:hackathonId/leaderboard', requireAuth, evaluationController.getHackathonLeaderboard);

// Submission detail + inspection + criterion reports
router.get('/:submissionId', requireAuth, evaluationController.getSubmissionDetail);

// Admin re-runs automated evaluation
router.post('/:submissionId/re-evaluate', requireAuth, requireRole('admin'), evaluationController.reEvaluateSubmission);

// Admin publishes or unpublishes one evaluated submission
router.post('/:submissionId/publish', requireAuth, requireRole('admin'), evaluationController.publishSubmission);
router.post('/:submissionId/unpublish', requireAuth, requireRole('admin'), evaluationController.unpublishSubmission);

// Admin modifies scores & feedback
router.put('/:submissionId/scores', requireAuth, requireRole('admin'), evaluationController.updateSubmissionScores);

export default router;
