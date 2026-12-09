import { Router } from 'express';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { getActivityReport, getDashboardSummary, getOccupancyReport } from '../services/dashboardService.js';

const router = Router();
const reportingRoles = allowRoles('superadmin', 'admin');
const validDate = value => typeof value === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z'));

function reportRange(query) {
  const today = new Date().toISOString().slice(0, 10);
  const firstOfMonth = today.slice(0, 8) + '01';
  const from = query.from ? String(query.from) : firstOfMonth;
  const to = query.to ? String(query.to) : today;
  if (!validDate(from) || !validDate(to)) {
    const error = new Error('Report dates must use YYYY-MM-DD format');
    error.status = 400;
    throw error;
  }
  const start = Date.parse(from + 'T00:00:00Z');
  const end = Date.parse(to + 'T00:00:00Z');
  if (start > end) {
    const error = new Error('The report start date cannot be after its end date');
    error.status = 400;
    throw error;
  }
  if ((end - start) / 86400000 > 366) {
    const error = new Error('Report date range cannot exceed 366 days');
    error.status = 400;
    throw error;
  }
  return { from, to };
}

router.get('/summary', async (req, res, next) => {
  try {
    res.json(await getDashboardSummary({
      role: req.user.role,
      userId: req.user.id,
      studentId: req.user.studentId
    }));
  } catch (error) {
    next(error);
  }
});

router.get('/reports', reportingRoles, async (req, res, next) => {
  try {
    res.json(await getActivityReport(reportRange(req.query)));
  } catch (error) {
    next(error);
  }
});

router.get('/reports/occupancy', reportingRoles, async (req, res, next) => {
  try {
    res.json(await getOccupancyReport());
  } catch (error) {
    next(error);
  }
});

export default router;
