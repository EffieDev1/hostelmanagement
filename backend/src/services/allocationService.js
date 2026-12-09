import { createHash } from 'node:crypto';
import pool from '../config/db.js';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requestHash(roomId) {
  return createHash('sha256')
    .update(JSON.stringify({ room_id: Number(roomId) }))
    .digest('hex');
}

function parseJson(value) {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? JSON.parse(value) : value;
}

async function storeIdempotentResponse(connection, recordId, status, body) {
  await connection.query(
    'UPDATE idempotency_records SET response_status = ?, response_body = ?, completed_at = NOW() WHERE id = ?',
    [status, JSON.stringify(body), recordId]
  );
  await connection.commit();
  return { status, body, replayed: false };
}

async function prepareAllocation(connection, { studentId, roomId, allocatedBy, applicationId = null }) {
  // Student row serializes different booking requests for the same student.
  const [students] = await connection.query(
    'SELECT id, gender FROM students WHERE id = ? FOR UPDATE',
    [studentId]
  );
  const student = students[0];
  if (!student) return { status: 404, body: { message: 'Student profile not found' } };

  let applications;
  if (applicationId === null) {
    [applications] = await connection.query(
      "SELECT id, preferred_hostel_id FROM applications WHERE student_id = ? AND status = 'approved' ORDER BY id DESC LIMIT 1",
      [studentId]
    );
  } else {
    [applications] = await connection.query(
      "SELECT id, preferred_hostel_id FROM applications WHERE id = ? AND student_id = ? AND status = 'approved'",
      [applicationId, studentId]
    );
  }
  const application = applications[0];
  if (!application) {
    return { status: 409, body: { message: 'An approved hostel application is required before a room can be allocated' } };
  }

  // Every allocation path locks the same room row before checking occupancy.
  const [rooms] = await connection.query(
    'SELECT id, hostel_id, room_number, capacity, price, status FROM rooms WHERE id = ? FOR UPDATE',
    [roomId]
  );
  const room = rooms[0];
  if (!room) return { status: 404, body: { message: 'Room not found' } };

  // Read hostel policy separately. Avoid a joined locking read that can acquire
  // room and hostel locks in an optimizer-dependent order under high concurrency.
  const [hostels] = await connection.query(
    'SELECT id, name, is_active, gender_policy FROM hostels WHERE id = ?',
    [room.hostel_id]
  );
  const hostel = hostels[0];
  if (!hostel || !hostel.is_active) return { status: 409, body: { message: 'The hostel is inactive and cannot receive allocations' } };
  if (room.status !== 'available') return { status: 409, body: { message: 'This room is not available for allocation' } };\n  const roomPrice = Number(room.price);\n  if (!Number.isFinite(roomPrice) || roomPrice <= 0) return { status: 409, body: { message: 'The room must have a valid price configured before it can be allocated' } };

  if (hostel.gender_policy !== 'mixed' && hostel.gender_policy !== student.gender) {
    return { status: 403, body: { message: 'This room does not match the hostel accommodation policy on your student profile' } };
  }
  if (application.preferred_hostel_id !== null && Number(application.preferred_hostel_id) !== Number(room.hostel_id)) {
    return { status: 409, body: { message: 'The selected room is not in the hostel approved in this application' } };
  }

  // The room lock is held until commit. All allocation inserts lock this row first.
  const [activeRows] = await connection.query(
    'SELECT id FROM allocations WHERE active_student_id = ? LIMIT 1 FOR UPDATE',
    [studentId]
  );
  if (activeRows[0]) {
    return { status: 409, body: { message: 'This student already has an active room allocation' } };
  }

  const [counts] = await connection.query(
    "SELECT COUNT(*) AS occupied FROM allocations WHERE room_id = ? AND status = 'active'",
    [roomId]
  );
  const occupied = Number(counts[0].occupied);
  if (occupied >= Number(room.capacity)) {
    return { status: 409, body: { message: 'This room has no available beds' } };
  }

  const [inserted] = await connection.query(
    'INSERT INTO allocations (student_id, room_id, allocated_by, room_price) VALUES (?, ?, ?, ?)',
    [studentId, roomId, allocatedBy, roomPrice]
  );
  await connection.query(
    "UPDATE applications SET status = 'allocated' WHERE id = ? AND status = 'approved'",
    [application.id]
  );

  return {
    status: 201,
    body: {
      id: inserted.insertId,
      student_id: Number(studentId),
      room_id: Number(room.id),
      room_number: room.room_number,
      hostel_name: hostel.name,
      room_price: roomPrice,
      status: 'active'
    }
  };
}

export async function bookRoom({ userId, studentId, roomId, idempotencyKey }) {
  const connection = await pool.getConnection();
  const hash = requestHash(roomId);
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();

    // This unique insert serializes retries of the same user/key pair.
    await connection.query(
      'INSERT INTO idempotency_records (user_id, idempotency_key, request_hash) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)',
      [userId, idempotencyKey, hash]
    );
    const [records] = await connection.query(
      'SELECT id, request_hash, response_status, response_body, completed_at FROM idempotency_records WHERE user_id = ? AND idempotency_key = ? FOR UPDATE',
      [userId, idempotencyKey]
    );
    const record = records[0];
    if (!record) throw new Error('Unable to create or load the idempotency record');

    if (record.request_hash !== hash) {
      await connection.rollback();
      return {
        status: 409,
        body: { message: 'This Idempotency-Key was already used for a different booking request' },
        replayed: false
      };
    }

    if (record.completed_at) {
      const body = parseJson(record.response_body);
      await connection.rollback();
      return { status: Number(record.response_status), body, replayed: true };
    }

    const result = await prepareAllocation(connection, {
      studentId,
      roomId,
      allocatedBy: userId
    });
    return await storeIdempotentResponse(connection, record.id, result.status, result.body);
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return {
        status: 409,
        body: { message: 'This student already has an active room allocation' },
        replayed: false
      };
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function allocateApprovedApplication({ studentId, roomId, applicationId, allocatedBy }) {
  const connection = await pool.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const result = await prepareAllocation(connection, {
      studentId,
      roomId,
      applicationId,
      allocatedBy
    });
    if (result.status !== 201) {
      await connection.rollback();
      throw httpError(result.status, result.body.message);
    }
    await connection.commit();
    return result.body;
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      throw httpError(409, 'This student already has an active room allocation');
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function listAllocations({ role, userId }) {
  const conditions = [];
  const params = [];
  if (role === 'student') {
    conditions.push('s.user_id = ?');
    params.push(userId);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const sql = "SELECT a.id, a.student_id, a.room_id, a.allocated_by, a.allocated_at, a.end_date, a.status, s.admission_number, u.full_name AS student_name, rm.room_number, rm.floor, COALESCE(a.room_price, rm.price) AS room_price, h.name AS hostel_name FROM allocations a JOIN students s ON s.id = a.student_id JOIN users u ON u.id = s.user_id JOIN rooms rm ON rm.id = a.room_id JOIN hostels h ON h.id = rm.hostel_id " + where + " ORDER BY CASE WHEN a.status = 'active' THEN 0 ELSE 1 END, a.allocated_at DESC";
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function endAllocation(allocationId) {
  const connection = await pool.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const [initialRows] = await connection.query(
      'SELECT room_id FROM allocations WHERE id = ?',
      [allocationId]
    );
    const initial = initialRows[0];
    if (!initial) {
      await connection.rollback();
      throw httpError(404, 'Allocation not found');
    }

    // Use the same room-then-allocation lock order as booking operations.
    const [roomRows] = await connection.query(
      'SELECT id FROM rooms WHERE id = ? FOR UPDATE',
      [initial.room_id]
    );
    if (!roomRows[0]) {
      await connection.rollback();
      throw httpError(404, 'The room for this allocation no longer exists');
    }
    const [allocationRows] = await connection.query(
      "SELECT id FROM allocations WHERE id = ? AND status = 'active' FOR UPDATE",
      [allocationId]
    );
    if (!allocationRows[0]) {
      await connection.rollback();
      throw httpError(404, 'Active allocation not found');
    }

    await connection.query(
      "UPDATE allocations SET status = 'completed', end_date = CURDATE() WHERE id = ?",
      [allocationId]
    );
    await connection.commit();
    return { success: true, id: Number(allocationId), status: 'completed' };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
