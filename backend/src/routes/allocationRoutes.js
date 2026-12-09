import { Router } from 'express';
import { allowRoles } from '../middleware/roleMiddleware.js';
import {
  allocateApprovedApplication,
  bookRoom,
  endAllocation,
  listAllocations
} from '../services/allocationService.js';

const router = Router();
const managementRoles = allowRoles('superadmin', 'admin');
const validId = (value) => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

router.get('/', async (req, res, next) => {
  try {
    res.json(await listAllocations({ role: req.user.role, userId: req.user.id }));
  } catch (error) {
    next(error);
  }
});

// Students cannot submit a student_id or allocated_by value: both are derived from the session.
router.post('/book', allowRoles('student'), async (req, res, next) => {
  try {
    const roomId = req.body?.room_id;
    const idempotencyKey = req.get('Idempotency-Key');
    if (!validId(roomId)) return res.status(400).json({ message: 'A valid room_id is required' });
    if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
      return res.status(400).json({ message: 'A valid Idempotency-Key header (8–128 characters) is required' });
    }

    const result = await bookRoom({
      userId: req.user.id,
      studentId: req.user.studentId,
      roomId: Number(roomId),
      idempotencyKey
    });
    res.set('Idempotency-Replayed', result.replayed ? 'true' : 'false');
    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

// Administrative allocation remains available for the approved-application review workflow.
router.post('/', managementRoles, async (req, res, next) => {
  try {
    const { student_id: studentId, room_id: roomId, application_id: applicationId } = req.body || {};
    if (![studentId, roomId, applicationId].every(validId)) {
      return res.status(400).json({ message: 'Valid student_id, room_id and application_id values are required' });
    }
    const result = await allocateApprovedApplication({
      studentId: Number(studentId),
      roomId: Number(roomId),
      applicationId: Number(applicationId),
      allocatedBy: req.user.id
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/end', managementRoles, async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid allocation ID' });
    res.json(await endAllocation(Number(req.params.id)));
  } catch (error) {
    next(error);
  }
});

export default router;
