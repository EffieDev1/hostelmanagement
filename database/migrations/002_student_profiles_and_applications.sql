-- Back up the database before running this migration. Run exactly once after 001_roles_and_auth_sessions.sql.
USE hostel_management;

-- Check for duplicate pending applications first. Resolve any returned rows manually before continuing:
SELECT student_id, COUNT(*) AS pending_count
FROM applications
WHERE status = 'pending'
GROUP BY student_id
HAVING COUNT(*) > 1;

-- The generated column is NULL for non-pending applications, so the unique key
-- permits application history while enforcing at most one pending request per student.
ALTER TABLE applications
  ADD COLUMN pending_student_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (CASE WHEN status = 'pending' THEN student_id ELSE NULL END) STORED,
  ADD COLUMN review_notes TEXT NULL,
  ADD UNIQUE KEY uq_one_pending_application_per_student (pending_student_id);
