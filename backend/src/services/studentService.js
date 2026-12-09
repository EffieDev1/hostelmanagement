import pool from '../config/db.js';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const profileSelect = 'SELECT s.id AS student_id, s.admission_number, s.course, s.study_year, s.gender, s.created_at AS student_since, u.id AS user_id, u.full_name, u.email, u.phone FROM students s JOIN users u ON u.id = s.user_id';

export async function getStudentProfile(studentId) {
  const [rows] = await pool.query(profileSelect + ' WHERE s.id = ? LIMIT 1', [studentId]);
  return rows[0] || null;
}

export async function updateStudentProfile(studentId, input) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(profileSelect + ' WHERE s.id = ? FOR UPDATE', [studentId]);
    const current = rows[0];
    if (!current) throw httpError(404, 'Student profile not found');

    const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
    const fullName = has('fullName') ? input.fullName : current.full_name;
    const phone = has('phone') ? input.phone : current.phone;
    const course = has('course') ? input.course : current.course;
    const rawYear = has('studyYear') ? input.studyYear : current.study_year;
    const gender = has('gender') ? input.gender : current.gender;

    if (typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length > 160) {
      throw httpError(400, 'Full name is required and must be at most 160 characters');
    }
    if (phone !== null && phone !== undefined && (typeof phone !== 'string' || phone.trim().length > 30)) {
      throw httpError(400, 'Phone must be text with at most 30 characters');
    }
    if (course !== null && course !== undefined && (typeof course !== 'string' || course.trim().length > 120)) {
      throw httpError(400, 'Course must be text with at most 120 characters');
    }

    const studyYear = rawYear === '' || rawYear === null || rawYear === undefined ? null : Number(rawYear);
    if (studyYear !== null && (!Number.isInteger(studyYear) || studyYear < 1 || studyYear > 12)) {
      throw httpError(400, 'Study year must be a whole number between 1 and 12, or left blank');
    }
    if (!['male', 'female', 'unspecified'].includes(gender)) {
      throw httpError(400, 'Select a valid gender value');
    }

    await connection.query('UPDATE users SET full_name = ?, phone = ? WHERE id = ?', [fullName.trim(), phone?.trim() || null, current.user_id]);
    await connection.query('UPDATE students SET course = ?, study_year = ?, gender = ? WHERE id = ?', [course?.trim() || null, studyYear, gender, studentId]);
    const [updatedRows] = await connection.query(profileSelect + ' WHERE s.id = ? LIMIT 1', [studentId]);
    await connection.commit();
    return updatedRows[0];
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function listStudents() {
  const [rows] = await pool.query('SELECT s.id AS student_id, s.admission_number, s.course, s.study_year, s.gender, s.created_at AS student_since, u.id AS user_id, u.full_name, u.email, u.phone, u.is_active FROM students s JOIN users u ON u.id = s.user_id ORDER BY u.full_name ASC');
  return rows;
}
