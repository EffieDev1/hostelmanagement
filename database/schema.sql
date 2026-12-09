CREATE DATABASE IF NOT EXISTS hostel_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hostel_management;
CREATE TABLE roles (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(40) NOT NULL UNIQUE,description VARCHAR(190) NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;
INSERT INTO roles(name,description) VALUES ('superadmin','Full system control and user administration'),('admin','Hostel and accommodation administration'),('student','Student self-service access');
CREATE TABLE users (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,role_id BIGINT UNSIGNED NOT NULL,full_name VARCHAR(160) NOT NULL,email VARCHAR(190) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,phone VARCHAR(30) NULL,is_active BOOLEAN NOT NULL DEFAULT TRUE,email_verified_at DATETIME NULL,password_changed_at DATETIME NULL,token_version INT UNSIGNED NOT NULL DEFAULT 0,last_login_at DATETIME NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,CONSTRAINT fk_users_role FOREIGN KEY(role_id) REFERENCES roles(id),INDEX idx_users_role_active(role_id,is_active)) ENGINE=InnoDB;
CREATE TABLE students (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL UNIQUE,admission_number VARCHAR(60) NOT NULL UNIQUE,course VARCHAR(120) NULL,study_year TINYINT UNSIGNED NULL,gender ENUM('male','female','unspecified') NOT NULL DEFAULT 'unspecified',created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT fk_students_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB;
CREATE TABLE refresh_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,token_hash CHAR(64) NOT NULL UNIQUE,expires_at DATETIME NOT NULL,revoked_at DATETIME NULL,replaced_by_hash CHAR(64) NULL,user_agent VARCHAR(500) NULL,ip_address VARCHAR(45) NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT fk_refresh_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,INDEX idx_refresh_user_active(user_id,revoked_at,expires_at)) ENGINE=InnoDB;
CREATE TABLE hostels (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(120) NOT NULL,code VARCHAR(30) NOT NULL UNIQUE,gender_policy ENUM('male','female','mixed') NOT NULL DEFAULT 'mixed',description TEXT NULL,is_active BOOLEAN NOT NULL DEFAULT TRUE,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;
CREATE TABLE rooms (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,hostel_id BIGINT UNSIGNED NOT NULL,room_number VARCHAR(30) NOT NULL,floor VARCHAR(20) NULL,capacity TINYINT UNSIGNED NOT NULL,price DECIMAL(12,2) NOT NULL DEFAULT 0.00,status ENUM('available','maintenance') NOT NULL DEFAULT 'available',created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_room(hostel_id,room_number),CHECK(capacity>0),CHECK(price>=0),CONSTRAINT fk_rooms_hostel FOREIGN KEY(hostel_id) REFERENCES hostels(id)) ENGINE=InnoDB;
CREATE TABLE applications (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,student_id BIGINT UNSIGNED NOT NULL,preferred_hostel_id BIGINT UNSIGNED NULL,status ENUM('pending','approved','rejected','withdrawn','allocated') NOT NULL DEFAULT 'pending',pending_student_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status='pending' THEN student_id ELSE NULL END) STORED,notes TEXT NULL,review_notes TEXT NULL,reviewed_by BIGINT UNSIGNED NULL,reviewed_at DATETIME NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_one_pending_application_per_student(pending_student_id),INDEX idx_application_student_status(student_id,status),CONSTRAINT fk_app_student FOREIGN KEY(student_id) REFERENCES students(id),CONSTRAINT fk_app_hostel FOREIGN KEY(preferred_hostel_id) REFERENCES hostels(id),CONSTRAINT fk_app_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(id)) ENGINE=InnoDB;
CREATE TABLE allocations (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,student_id BIGINT UNSIGNED NOT NULL,room_id BIGINT UNSIGNED NOT NULL,allocated_by BIGINT UNSIGNED NOT NULL,allocated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,room_price DECIMAL(12,2) NULL,end_date DATE NULL,status ENUM('active','completed','cancelled') NOT NULL DEFAULT 'active',active_student_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status='active' THEN student_id ELSE NULL END) STORED,UNIQUE KEY uq_one_active_allocation_per_student(active_student_id),INDEX idx_allocation_room_status(room_id,status),CONSTRAINT fk_allocation_student FOREIGN KEY(student_id) REFERENCES students(id),CONSTRAINT fk_allocation_room FOREIGN KEY(room_id) REFERENCES rooms(id),CHECK(room_price IS NULL OR room_price>=0),CONSTRAINT fk_allocation_actor FOREIGN KEY(allocated_by) REFERENCES users(id)) ENGINE=InnoDB;
CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  allocation_id BIGINT UNSIGNED NULL,
  amount DECIMAL(12,2) NOT NULL,
  payment_method ENUM('bank','mobile_money','cash','other') NOT NULL,
  reference_number VARCHAR(100) NOT NULL UNIQUE,
  paid_on DATE NULL,
  status ENUM('pending','verified','rejected') NOT NULL DEFAULT 'pending',
  source ENUM('manual','demo') NOT NULL DEFAULT 'manual',
  recorded_by BIGINT UNSIGNED NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  review_notes TEXT NULL,
  callback_due_at DATETIME NULL,
  callback_reference VARCHAR(100) NULL UNIQUE,
  callback_processed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  pending_demo_allocation_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN source = 'demo' AND status = 'pending' AND allocation_id IS NOT NULL
      THEN allocation_id ELSE NULL END
    ) STORED,
  UNIQUE KEY uq_pending_demo_allocation (pending_demo_allocation_id),
  INDEX idx_payments_student_status_created (student_id, status, created_at),
  CHECK(amount > 0),
  CONSTRAINT fk_payment_student FOREIGN KEY(student_id) REFERENCES students(id),
  CONSTRAINT fk_payment_allocation FOREIGN KEY(allocation_id) REFERENCES allocations(id),
  CONSTRAINT fk_payment_verifier FOREIGN KEY(verified_by) REFERENCES users(id),
  CONSTRAINT fk_payment_recorder FOREIGN KEY(recorded_by) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE idempotency_records (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,idempotency_key VARCHAR(128) NOT NULL,request_hash CHAR(64) NOT NULL,response_status SMALLINT UNSIGNED NULL,response_body JSON NULL,completed_at DATETIME NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_idempotency_user_key(user_id,idempotency_key),CONSTRAINT fk_idempotency_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB;
