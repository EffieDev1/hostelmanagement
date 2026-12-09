import { Router } from 'express';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { getStudentProfile, listStudents, updateStudentProfile } from '../services/studentService.js';

const router = Router();

router.get('/me', allowRoles('student'), async (req, res, next) => {
  try {
    const profile = await getStudentProfile(req.user.studentId);
    if (!profile) return res.status(404).json({ message: 'Student profile not found' });
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

router.patch('/me', allowRoles('student'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const allowed = ['fullName', 'phone', 'course', 'studyYear', 'gender'];
    if (Object.keys(body).some((key) => !allowed.includes(key))) {
      return res.status(400).json({ message: 'Only fullName, phone, course, studyYear and gender can be updated here' });
    }
    const profile = await updateStudentProfile(req.user.studentId, body);
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

router.get('/', allowRoles('superadmin', 'admin'), async (req, res, next) => {
  try {
    res.json(await listStudents());
  } catch (error) {
    next(error);
  }
});

export default router;
