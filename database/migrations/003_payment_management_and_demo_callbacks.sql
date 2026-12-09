-- Run after migrations 001 and 002 on an existing database. Back up first.
ALTER TABLE payments
  ADD COLUMN source ENUM('manual','demo') NOT NULL DEFAULT 'manual' AFTER status,
  ADD COLUMN recorded_by BIGINT UNSIGNED NULL AFTER source,
  ADD COLUMN review_notes TEXT NULL AFTER verified_at,
  ADD COLUMN callback_due_at DATETIME NULL AFTER review_notes,
  ADD COLUMN callback_reference VARCHAR(100) NULL AFTER callback_due_at,
  ADD COLUMN callback_processed_at DATETIME NULL AFTER callback_reference,
  ADD COLUMN pending_demo_allocation_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN source = 'demo' AND status = 'pending' AND allocation_id IS NOT NULL
      THEN allocation_id ELSE NULL END
    ) STORED,
  ADD UNIQUE KEY uq_payment_callback_reference (callback_reference),
  ADD UNIQUE KEY uq_pending_demo_allocation (pending_demo_allocation_id),
  ADD INDEX idx_payments_student_status_created (student_id, status, created_at),
  ADD CONSTRAINT fk_payment_recorder FOREIGN KEY (recorded_by) REFERENCES users(id);
