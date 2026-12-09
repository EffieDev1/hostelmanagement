import { Router } from 'express';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { createApplication, listApplications, reviewApplication, withdrawApplication } from '../services/applicationService.js';

const router = Router();
const validId = (value) => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

router.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    res.json(await listApplications({ role: req.user.role, studentId: req.user.studentId, status }));
  } catch (error) {
    next(error);
  }
});

router.post('/', allowRoles('student'), async (req, res, next) => {
  try {
    const body = req.body || {};
    let preferredHostelId = null;
    if (body.preferred_hostel_id !== undefined && body.preferred_hostel_id !== null && body.preferred_hostel_id !== '') {
      if (!validId(body.preferred_hostel_id)) return res.status(400).json({ message: 'Select a valid preferred hostel' });
      preferredHostelId = Number(body.preferred_hostel_id);
    }
    const notes = body.notes === undefined || body.notes === null ? null : body.notes;
    if (notes !== null && (typeof notes !== 'string' || notes.trim().length > 2000)) {
      return res.status(400).json({ message: 'Application notes must be text with at most 2,000 characters' });
    }
    const application = await createApplication({ studentId: req.user.studentId, preferredHostelId, notes: notes?.trim() || null });
    res.status(201).json(application);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/review', allowRoles('superadmin', 'admin'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid application ID' });
    const { status } = req.body || {};
    if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ message: 'Review status must be approved or rejected' });
    const reviewNotes = req.body?.review_notes ?? null;
    if (reviewNotes !== null && (typeof reviewNotes !== 'string' || reviewNotes.trim().length > 2000)) {
      return res.status(400).json({ message: 'Review notes must be text with at most 2,000 characters' });
    }
    res.json(await reviewApplication({
      applicationId: Number(req.params.id),
      reviewerId: req.user.id,
      status,
      reviewNotes: reviewNotes?.trim() || null
    }));
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/withdraw', allowRoles('student'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid application ID' });
    res.json(await withdrawApplication({ applicationId: Number(req.params.id), studentId: req.user.studentId }));
  } catch (error) {
    next(error);
  }
});

export default router;
