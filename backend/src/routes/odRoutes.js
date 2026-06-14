import express from 'express';
import { createODRequest, getStudentODRequests, getAdvisorODRequests, updateODStatus, submitODReport } from '../controllers/odController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Require auth for all OD routes
router.use(authMiddleware);

router.post('/', createODRequest);
router.get('/student', getStudentODRequests);
router.get('/advisor', getAdvisorODRequests);
router.put('/:id/status', updateODStatus);
router.put('/:id/report', submitODReport);

export default router;
