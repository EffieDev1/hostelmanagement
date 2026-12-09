import { Router } from 'express';
import pool from '../config/db.js';
import { allowRoles } from '../middleware/roleMiddleware.js';

const router = Router();
const managementRoles = allowRoles('superadmin', 'admin');
const MAX_ROOM_PRICE = 9999999999.99;

function normalizeRoomPrice(value) {
  const raw = String(value ?? '').trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > MAX_ROOM_PRICE) return null;
  return amount.toFixed(2);
}

const roomSelect = `SELECT rm.id, rm.hostel_id, rm.room_number, rm.floor, rm.capacity,
       rm.price, rm.status, rm.created_at, h.name AS hostel_name,
       h.code AS hostel_code, h.gender_policy,
       COALESCE(occupied.occupied, 0) AS occupied,
       CASE WHEN rm.status = 'available'
         THEN GREATEST(rm.capacity - COALESCE(occupied.occupied, 0), 0)
         ELSE 0 END AS available_beds
  FROM rooms rm
  JOIN hostels h ON h.id = rm.hostel_id
  LEFT JOIN (
    SELECT room_id, COUNT(*) AS occupied
      FROM allocations WHERE status = 'active' GROUP BY room_id
  ) occupied ON occupied.room_id = rm.id`;

router.get('/', async (req, res, next) => {
  try {
    const conditions = [];
    const params = [];
    if (req.user.role === 'student') {
      conditions.push(
        'h.is_active = 1',
        "rm.status = 'available'",
        'rm.price > 0',
        'rm.capacity > COALESCE(occupied.occupied, 0)'
      );
    }
    if (req.query.hostel_id) {
      conditions.push('rm.hostel_id = ?');
      params.push(req.query.hostel_id);
    }
    if (req.query.status && ['available', 'maintenance'].includes(req.query.status)) {
      conditions.push('rm.status = ?');
      params.push(req.query.status);
    }
    if (req.query.available_only === 'true') {
      conditions.push("rm.status = 'available' AND rm.capacity > COALESCE(occupied.occupied, 0)");
    }
    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const [rows] = await pool.query(`${roomSelect}${where} ORDER BY h.name, rm.room_number`, params);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const studentFilter = req.user.role === 'student'
      ? " AND h.is_active = 1 AND rm.status = 'available' AND rm.price > 0 AND rm.capacity > COALESCE(occupied.occupied, 0)"
      : '';
    const [rows] = await pool.query(`${roomSelect} WHERE rm.id = ?${studentFilter} LIMIT 1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ message: 'Room not found' });
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/', managementRoles, async (req, res, next) => {
  try {
    const { hostel_id: hostelId, room_number: roomNumber, floor, capacity, price } = req.body || {};
    const numericCapacity = Number(capacity);
    const normalizedPrice = normalizeRoomPrice(price);

    if (!hostelId || typeof roomNumber !== 'string' || !roomNumber.trim() ||
        !Number.isInteger(numericCapacity) || numericCapacity < 1 || numericCapacity > 255) {
      return res.status(400).json({ message: 'Hostel, room number and a valid bed capacity (1–255) are required' });
    }
    if (normalizedPrice === null) {
      return res.status(400).json({ message: 'Room price must be a positive amount with no more than two decimal places (maximum KES 9,999,999,999.99)' });
    }

    const [[hostel]] = await pool.query('SELECT id, is_active FROM hostels WHERE id = ?', [hostelId]);
    if (!hostel) return res.status(404).json({ message: 'Hostel not found' });
    if (!hostel.is_active) return res.status(409).json({ message: 'Rooms cannot be added to an inactive hostel' });

    const [result] = await pool.query(
      'INSERT INTO rooms (hostel_id, room_number, floor, capacity, price) VALUES (?, ?, ?, ?, ?)',
      [hostelId, roomNumber.trim(), typeof floor === 'string' ? floor.trim() || null : null, numericCapacity, normalizedPrice]
    );
    res.status(201).json({ id: result.insertId, price: Number(normalizedPrice), message: 'Room created successfully' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That room number already exists in this hostel' });
    next(error);
  }
});

router.put('/:id', managementRoles, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { hostel_id: hostelId, room_number: roomNumber, floor, capacity, price } = req.body || {};
    const numericCapacity = Number(capacity);
    const normalizedPrice = normalizeRoomPrice(price);

    if (!hostelId || typeof roomNumber !== 'string' || !roomNumber.trim() ||
        !Number.isInteger(numericCapacity) || numericCapacity < 1 || numericCapacity > 255) {
      return res.status(400).json({ message: 'Hostel, room number and a valid bed capacity (1–255) are required' });
    }
    if (normalizedPrice === null) {
      return res.status(400).json({ message: 'Room price must be a positive amount with no more than two decimal places (maximum KES 9,999,999,999.99)' });
    }

    await connection.beginTransaction();
    const [[room]] = await connection.query('SELECT * FROM rooms WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!room) {
      await connection.rollback();
      return res.status(404).json({ message: 'Room not found' });
    }
    if (Number(hostelId) !== Number(room.hostel_id)) {
      await connection.rollback();
      return res.status(409).json({ message: 'A room cannot be moved to a different hostel. Create a new room to preserve allocation history.' });
    }

    const [[occupied]] = await connection.query(
      "SELECT COUNT(*) AS total FROM allocations WHERE room_id = ? AND status = 'active'",
      [room.id]
    );
    if (numericCapacity < Number(occupied.total)) {
      await connection.rollback();
      return res.status(409).json({ message: `Capacity cannot be lower than the ${occupied.total} current occupants` });
    }

    const [[hostel]] = await connection.query('SELECT id, is_active FROM hostels WHERE id = ?', [hostelId]);
    if (!hostel || !hostel.is_active) {
      await connection.rollback();
      return res.status(400).json({ message: 'Select an active hostel' });
    }

    await connection.query(
      'UPDATE rooms SET room_number = ?, floor = ?, capacity = ?, price = ? WHERE id = ?',
      [roomNumber.trim(), typeof floor === 'string' ? floor.trim() || null : null, numericCapacity, normalizedPrice, room.id]
    );
    await connection.commit();
    res.json({ success: true, price: Number(normalizedPrice), message: 'Room updated successfully' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That room number already exists in this hostel' });
    next(error);
  } finally {
    connection.release();
  }
});

router.patch('/:id/status', managementRoles, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { status } = req.body || {};
    if (!['available', 'maintenance'].includes(status)) {
      return res.status(400).json({ message: 'Invalid room status' });
    }

    await connection.beginTransaction();
    const [[room]] = await connection.query(
      'SELECT rm.id, rm.price, h.is_active AS hostel_active FROM rooms rm JOIN hostels h ON h.id = rm.hostel_id WHERE rm.id = ? FOR UPDATE',
      [req.params.id]
    );
    if (!room) {
      await connection.rollback();
      return res.status(404).json({ message: 'Room not found' });
    }
    if (status === 'available' && !room.hostel_active) {
      await connection.rollback();
      return res.status(409).json({ message: 'Activate the hostel before making its rooms available.' });
    }
    if (status === 'available' && Number(room.price) <= 0) {
      await connection.rollback();
      return res.status(409).json({ message: 'Set a positive room price before making this room available for booking.' });
    }
    if (status === 'maintenance') {
      const [[occupied]] = await connection.query(
        "SELECT COUNT(*) AS total FROM allocations WHERE room_id = ? AND status = 'active'",
        [room.id]
      );
      if (Number(occupied.total) > 0) {
        await connection.rollback();
        return res.status(409).json({ message: 'A room with current occupants cannot be marked for maintenance' });
      }
    }

    await connection.query('UPDATE rooms SET status = ? WHERE id = ?', [status, room.id]);
    await connection.commit();
    res.json({ success: true, message: 'Room status updated' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.delete('/:id', managementRoles, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[room]] = await connection.query('SELECT id FROM rooms WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!room) {
      await connection.rollback();
      return res.status(404).json({ message: 'Room not found' });
    }
    const [[history]] = await connection.query('SELECT COUNT(*) AS total FROM allocations WHERE room_id = ?', [room.id]);
    if (Number(history.total) > 0) {
      await connection.rollback();
      return res.status(409).json({ message: 'This room has allocation history. Mark it for maintenance instead of deleting it.' });
    }
    await connection.query('DELETE FROM rooms WHERE id = ?', [room.id]);
    await connection.commit();
    res.json({ success: true, message: 'Room deleted' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

export default router;
