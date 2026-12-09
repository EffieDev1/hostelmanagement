import { randomUUID } from 'node:crypto';
import pool from '../config/db.js';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function isDemoPaymentEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.DEMO_PAYMENT_ENABLED === 'true';
}

function getDemoCallbackDelay() {
  const delay = Number(process.env.DEMO_PAYMENT_CALLBACK_DELAY_SECONDS || 3);
  if (!Number.isInteger(delay) || delay < 1 || delay > 60) {
    throw httpError(503, 'The configured demo callback delay must be between 1 and 60 seconds');
  }
  return delay;
}

export async function listPayments({ role, userId, status }) {
  const conditions = [];
  const params = [];
  if (role === 'student') {
    conditions.push('s.user_id = ?');
    params.push(userId);
  }
  if (status) {
    conditions.push('p.status = ?');
    params.push(status);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const [rows] = await pool.query(
    `SELECT p.id, p.student_id, p.allocation_id, p.amount, p.payment_method,
            p.reference_number, p.paid_on, p.status, p.source, p.review_notes,
            p.recorded_by, p.verified_by, p.verified_at, p.created_at,
            p.callback_reference, p.callback_processed_at,
            s.admission_number, u.full_name AS student_name,
            rm.room_number, h.name AS hostel_name,
            recorder.full_name AS recorded_by_name,
            verifier.full_name AS verified_by_name
       FROM payments p
       JOIN students s ON s.id = p.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN allocations a ON a.id = p.allocation_id
       LEFT JOIN rooms rm ON rm.id = a.room_id
       LEFT JOIN hostels h ON h.id = rm.hostel_id
       LEFT JOIN users recorder ON recorder.id = p.recorded_by
       LEFT JOIN users verifier ON verifier.id = p.verified_by
       ${where}
       ORDER BY p.created_at DESC, p.id DESC`,
    params
  );
  return rows;
}

export async function createManualPayment({ studentId, allocationId, amount, paymentMethod, referenceNumber, paidOn, recordedBy }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [students] = await connection.query('SELECT id FROM students WHERE id = ? FOR UPDATE', [studentId]);
    if (!students[0]) {
      await connection.rollback();
      throw httpError(404, 'Student profile not found');
    }
    if (allocationId !== null) {
      const [allocations] = await connection.query(
        'SELECT id FROM allocations WHERE id = ? AND student_id = ?',
        [allocationId, studentId]
      );
      if (!allocations[0]) {
        await connection.rollback();
        throw httpError(400, 'The selected allocation does not belong to this student');
      }
    }
    const [result] = await connection.query(
      `INSERT INTO payments
         (student_id, allocation_id, amount, payment_method, reference_number, paid_on, status, source, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', 'manual', ?)`,
      [studentId, allocationId, amount, paymentMethod, referenceNumber, paidOn, recordedBy]
    );
    await connection.commit();
    return {
      id: result.insertId, student_id: Number(studentId), allocation_id: allocationId,
      amount, payment_method: paymentMethod, reference_number: referenceNumber,
      status: 'pending', source: 'manual'
    };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw httpError(409, 'A payment with this reference number already exists');
    throw error;
  } finally {
    connection.release();
  }
}

export async function createDemoPayment({ studentId, allocationId, userId }) {
  if (!isDemoPaymentEnabled()) {
    throw httpError(403, 'Demo payments are disabled. Enable them only in a non-production environment.');
  }
  const delaySeconds = getDemoCallbackDelay();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [allocations] = await connection.query(
      `SELECT a.id, a.room_id, a.room_price
         FROM allocations a
         JOIN students s ON s.id = a.student_id
        WHERE a.id = ? AND a.student_id = ? AND s.user_id = ? AND a.status = 'active'
        FOR UPDATE`,
      [allocationId, studentId, userId]
    );
    if (!allocations[0]) {
      await connection.rollback();
      throw httpError(404, 'An active room allocation belonging to this student is required');
    }

    // New allocations retain the agreed rate. Legacy allocations without a snapshot
    // adopt the room's current rate the first time a demo payment is started.
    let amount = allocations[0].room_price === null ? null : Number(allocations[0].room_price);
    if (amount === null) {
      const [roomRows] = await connection.query('SELECT price FROM rooms WHERE id = ?', [allocations[0].room_id]);
      amount = Number(roomRows[0]?.price || 0);
      if (amount > 0) {
        await connection.query(
          'UPDATE allocations SET room_price = ? WHERE id = ? AND room_price IS NULL',
          [amount, allocationId]
        );
      }
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      await connection.rollback();
      throw httpError(409, 'The room does not have a valid price. Contact the accommodation office.');
    }
    const [existing] = await connection.query(
      `SELECT id, amount, reference_number, status, callback_due_at
         FROM payments
        WHERE allocation_id = ? AND source = 'demo' AND status = 'pending'
        LIMIT 1`,
      [allocationId]
    );
    if (existing[0]) {
      await connection.commit();
      return {
        id: Number(existing[0].id), amount: Number(existing[0].amount),
        reference_number: existing[0].reference_number, status: existing[0].status,
        source: 'demo', reused: true, callback_due_at: existing[0].callback_due_at
      };
    }

    const referenceNumber = 'DEMO-' + randomUUID().toUpperCase();
    const callbackReference = 'MOCK-CALLBACK-' + randomUUID().toUpperCase();
    const [result] = await connection.query(
      `INSERT INTO payments
         (student_id, allocation_id, amount, payment_method, reference_number,
          status, source, callback_due_at, callback_reference)
       VALUES (?, ?, ?, 'other', ?, 'pending', 'demo',
               DATE_ADD(NOW(), INTERVAL ${delaySeconds} SECOND), ?)`,
      [studentId, allocationId, amount, referenceNumber, callbackReference]
    );
    const [created] = await connection.query('SELECT callback_due_at FROM payments WHERE id = ?', [result.insertId]);
    await connection.commit();
    return {
      id: result.insertId, amount, reference_number: referenceNumber,
      status: 'pending', source: 'demo', reused: false,
      callback_due_at: created[0]?.callback_due_at || null
    };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      const [existing] = await pool.query(
        `SELECT id, amount, reference_number, status, callback_due_at
           FROM payments
          WHERE allocation_id = ? AND source = 'demo' AND status = 'pending'
          LIMIT 1`,
        [allocationId]
      );
      if (existing[0]) {
        return {
          id: Number(existing[0].id), amount: Number(existing[0].amount),
          reference_number: existing[0].reference_number, status: existing[0].status,
          source: 'demo', reused: true, callback_due_at: existing[0].callback_due_at
        };
      }
    }
    throw error;
  } finally {
    connection.release();
  }
}

// This development-only function imitates a gateway callback; it transfers no money.
async function processDummyPaymentCallback(paymentId, userId) {
  if (!isDemoPaymentEnabled()) return;
  await pool.query(
    `UPDATE payments p
       JOIN students s ON s.id = p.student_id
        SET p.status = 'verified',
            p.paid_on = CURDATE(),
            p.verified_at = NOW(),
            p.callback_processed_at = NOW()
      WHERE p.id = ?
        AND s.user_id = ?
        AND p.source = 'demo'
        AND p.status = 'pending'
        AND p.callback_due_at <= NOW()`,
    [paymentId, userId]
  );
}

export async function getOwnPaymentStatus({ paymentId, userId }) {
  const [before] = await pool.query(
    `SELECT p.id, p.status, p.source, p.amount, p.reference_number,
            p.callback_due_at, p.callback_processed_at, p.verified_at,
            p.paid_on, p.review_notes
       FROM payments p
       JOIN students s ON s.id = p.student_id
      WHERE p.id = ? AND s.user_id = ?`,
    [paymentId, userId]
  );
  if (!before[0]) throw httpError(404, 'Payment record not found');
  if (before[0].source === 'demo' && before[0].status === 'pending') {
    await processDummyPaymentCallback(paymentId, userId);
  }
  const [after] = await pool.query(
    `SELECT p.id, p.status, p.source, p.amount, p.reference_number,
            p.callback_due_at, p.callback_processed_at, p.verified_at,
            p.paid_on, p.review_notes
       FROM payments p
       JOIN students s ON s.id = p.student_id
      WHERE p.id = ? AND s.user_id = ?`,
    [paymentId, userId]
  );
  if (!after[0]) throw httpError(404, 'Payment record not found');
  return after[0];
}

export async function reviewPayment({ paymentId, status, verifiedBy, reviewNotes }) {
  const [result] = await pool.query(
    `UPDATE payments
        SET status = ?, verified_by = ?, verified_at = NOW(), review_notes = ?
      WHERE id = ? AND status = 'pending' AND source = 'manual'`,
    [status, verifiedBy, reviewNotes, paymentId]
  );
  if (!result.affectedRows) {
    const [rows] = await pool.query('SELECT id FROM payments WHERE id = ?', [paymentId]);
    if (!rows[0]) throw httpError(404, 'Payment record not found');
    throw httpError(409, 'Only pending manually recorded payments can be reviewed');
  }
  return { success: true, id: Number(paymentId), status };
}
