import { Router } from 'express';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { createDemoPayment, createManualPayment, getOwnPaymentStatus, listPayments, reviewPayment } from '../services/paymentService.js';

const router = Router();
const managementRoles = allowRoles('superadmin', 'admin');
const validId = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const paymentMethods = ['bank', 'mobile_money', 'cash', 'other'];
const paymentStatuses = ['pending', 'verified', 'rejected'];

router.get('/', async (req, res, next) => {
  try {
    const status = req.query.status ? String(req.query.status) : null;
    if (status && !paymentStatuses.includes(status)) return res.status(400).json({ message: 'Invalid payment status filter' });
    res.json(await listPayments({ role: req.user.role, userId: req.user.id, status }));
  } catch (error) { next(error); }
});

router.post('/manual', managementRoles, async (req, res, next) => {
  try {
    const { student_id: studentIdValue, allocation_id: allocationIdValue, amount: amountValue, payment_method: paymentMethod, reference_number: referenceValue, paid_on: paidOnValue } = req.body || {};
    if (!validId(studentIdValue)) return res.status(400).json({ message: 'A valid student_id is required' });
    const allocationId = allocationIdValue === null || allocationIdValue === undefined || allocationIdValue === '' ? null : validId(allocationIdValue) ? Number(allocationIdValue) : NaN;
    if (Number.isNaN(allocationId)) return res.status(400).json({ message: 'Invalid allocation_id' });
    const amount = Number(amountValue);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) return res.status(400).json({ message: 'Amount must be a positive number within the allowed range' });
    if (!paymentMethods.includes(paymentMethod)) return res.status(400).json({ message: 'Select a valid payment method' });
    const referenceNumber = typeof referenceValue === 'string' ? referenceValue.trim() : '';
    if (referenceNumber.length < 3 || referenceNumber.length > 100) return res.status(400).json({ message: 'Reference number must contain 3 to 100 characters' });
    const paidOn = paidOnValue ? String(paidOnValue) : null;
    if (paidOn && !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return res.status(400).json({ message: 'paid_on must use YYYY-MM-DD format' });
    const payment = await createManualPayment({ studentId: Number(studentIdValue), allocationId, amount, paymentMethod, referenceNumber, paidOn, recordedBy: req.user.id });
    res.status(201).json(payment);
  } catch (error) { next(error); }
});

router.post('/demo', allowRoles('student'), async (req, res, next) => {
  try {
    if (!req.user.studentId) return res.status(404).json({ message: 'Student profile not found' });
    if (!validId(req.body?.allocation_id)) return res.status(400).json({ message: 'A valid allocation_id is required' });
    const payment = await createDemoPayment({ studentId: req.user.studentId, allocationId: Number(req.body.allocation_id), userId: req.user.id });
    res.status(201).json(payment);
  } catch (error) { next(error); }
});

router.get('/:id/status', allowRoles('student'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid payment ID' });
    res.json(await getOwnPaymentStatus({ paymentId: Number(req.params.id), userId: req.user.id }));
  } catch (error) { next(error); }
});

router.patch('/:id/status', managementRoles, async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid payment ID' });
    const { status, review_notes: notesValue } = req.body || {};
    if (!['verified', 'rejected'].includes(status)) return res.status(400).json({ message: 'Status must be verified or rejected' });
    const reviewNotes = notesValue == null ? null : String(notesValue).trim();
    if (reviewNotes && reviewNotes.length > 1000) return res.status(400).json({ message: 'Review notes must not exceed 1000 characters' });
    res.json(await reviewPayment({ paymentId: Number(req.params.id), status, verifiedBy: req.user.id, reviewNotes }));
  } catch (error) { next(error); }
});

export default router;
