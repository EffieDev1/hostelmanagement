-- Back up the database before running this migration.
-- Converts the original single-column user role model into roles + users.role_id.
USE hostel_management;
CREATE TABLE IF NOT EXISTS roles (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(40) NOT NULL UNIQUE,
 description VARCHAR(190) NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
INSERT IGNORE INTO roles(name,description) VALUES ('superadmin','Full system control and user administration'),('admin','Hostel and accommodation administration'),('student','Student self-service access');
ALTER TABLE users ADD COLUMN role_id BIGINT UNSIGNED NULL;
UPDATE users u JOIN roles r ON r.name=CASE WHEN u.role='student' THEN 'student' WHEN u.role='superadmin' THEN 'superadmin' ELSE 'admin' END SET u.role_id=r.id;
ALTER TABLE users MODIFY role_id BIGINT UNSIGNED NOT NULL;
ALTER TABLE users ADD CONSTRAINT fk_users_role FOREIGN KEY(role_id) REFERENCES roles(id);
ALTER TABLE users ADD COLUMN full_name VARCHAR(160) NOT NULL DEFAULT 'Account User', ADD COLUMN phone VARCHAR(30) NULL, ADD COLUMN email_verified_at DATETIME NULL, ADD COLUMN password_changed_at DATETIME NULL, ADD COLUMN last_login_at DATETIME NULL;
UPDATE users u JOIN students s ON s.user_id=u.id SET u.full_name=s.full_name;
ALTER TABLE users DROP COLUMN role;
ALTER TABLE students DROP COLUMN email, DROP COLUMN full_name, DROP COLUMN phone;
ALTER TABLE students MODIFY study_year TINYINT UNSIGNED NULL;
CREATE TABLE refresh_sessions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,token_hash CHAR(64) NOT NULL UNIQUE,expires_at DATETIME NOT NULL,revoked_at DATETIME NULL,replaced_by_hash CHAR(64) NULL,user_agent VARCHAR(500) NULL,ip_address VARCHAR(45) NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_refresh_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,INDEX idx_refresh_user_active(user_id,revoked_at,expires_at)
) ENGINE=InnoDB;
ALTER TABLE allocations ADD COLUMN active_student_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status='active' THEN student_id ELSE NULL END) STORED;
ALTER TABLE allocations ADD UNIQUE KEY uq_one_active_allocation_per_student(active_student_id);
CREATE TABLE idempotency_records (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,idempotency_key VARCHAR(128) NOT NULL,request_hash CHAR(64) NOT NULL,response_status SMALLINT UNSIGNED NULL,response_body JSON NULL,completed_at DATETIME NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_idempotency_user_key(user_id,idempotency_key),CONSTRAINT fk_idempotency_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
