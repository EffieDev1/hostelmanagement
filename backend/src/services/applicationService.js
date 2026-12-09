import pool from '../config/db.js';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const allowedStatuses = ['pending', 'approved', 'rejected', 'withdrawn', 'allocated'];

export async function listApplications({ role, studentId, status }) {
  const conditions = [];
  const params = [];
  if (role === 'student') {
    if (!studentId) return [];
    conditions.push('a.student_id = ?');
    params.push(studentId);
  }
  if (status) {
    if (!allowedStatuses.includes(status)) throw httpError(400, 'Invalid application status filter');
    conditions.push('a.status = ?');
    params.push(status);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const sql = 'SELECT a.id, a.student_id, a.preferred_hostel_id, a.status, a.notes, a.review_notes, a.reviewed_at, a.created_at, s.admission_number, s.course, s.study_year, s.gender, u.full_name AS student_name, u.email AS student_email, u.phone AS student_phone, h.name AS preferred_hostel, reviewer.full_name AS reviewer_name FROM applications a JOIN students s ON s.id = a.student_id JOIN users u ON u.id = s.user_id LEFT JOIN hostels h ON h.id = a.preferred_hostel_id LEFT JOIN users reviewer ON reviewer.id = a.reviewed_by ' + where + " ORDER BY CASE WHEN a.status = 'pending' THEN 0 ELSE 1 END, a.created_at DESC";
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function createApplication({ studentId, preferredHostelId, notes }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Lock the student's row so simultaneous submissions are serialized.
    const [students] = await connection.query('SELECT id, gender FROM students WHERE id = ? FOR UPDATE', [studentId]);
    const student = students[0];
    if (!student) throw httpError(404, 'Student profile not found');

    if (preferredHostelId !== null) {
      const [hostels] = await connection.query('SELECT id, name, gender_policy, is_active FROM hostels WHERE id = ? FOR UPDATE', [preferredHostelId]);
      const hostel = hostels[0];
      if (!hostel || !hostel.is_active) throw httpError(400, 'The selected hostel is not available for applications');
      if (hostel.gender_policy !== 'mixed' && hostel.gender_policy !== student.gender) {
        throw httpError(403, 'The selected hostel does not match the accommodation policy on your student profile');
      }
    }

    const [result] = await connection.query('INSERT INTO applications (student_id, preferred_hostel_id, notes) VALUES (?, ?, ?)', [studentId, preferredHostelId, notes]);
    await connection.commit();
    return { id: result.insertId, status: 'pending' };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      throw httpError(409, 'You already have a pending hostel application. Withdraw it or wait for it to be reviewed.');
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function reviewApplication({ applicationId, reviewerId, status, reviewNotes }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query('SELECT id, status FROM applications WHERE id = ? FOR UPDATE', [applicationId]);
    const application = rows[0];
    if (!application) throw httpError(404, 'Application not found');
    if (application.status !== 'pending') throw httpError(409, 'Only pending applications can be reviewed');
    await connection.query('UPDATE applications SET status = ?, review_notes = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?', [status, reviewNotes, reviewerId, applicationId]);
    await connection.commit();
    return { success: true, id: Number(applicationId), status };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function withdrawApplication({ applicationId, studentId }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query('SELECT id, status FROM applications WHERE id = ? AND student_id = ? FOR UPDATE', [applicationId, studentId]);
    const application = rows[0];
    if (!application) throw httpError(404, 'Application not found');
    if (application.status !== 'pending') throw httpError(409, 'Only pending applications can be withdrawn');
    await connection.query("UPDATE applications SET status = 'withdrawn' WHERE id = ?", [applicationId]);
    await connection.commit();
    return { success: true, id: Number(applicationId), status: 'withdrawn' };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
