-- Run after migrations 001, 002 and 003 on an existing database. Back up first.
-- A zero room price marks an existing room as not yet priced. Admins must set a
-- positive rate before students can see or book it.
ALTER TABLE rooms
  ADD COLUMN price DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER capacity,
  ADD CONSTRAINT chk_rooms_price_nonnegative CHECK (price >= 0);

-- Snapshot the price on new allocations. Existing rows remain NULL and use the
-- current room price only when their first demo payment is started.
ALTER TABLE allocations
  ADD COLUMN room_price DECIMAL(12,2) NULL AFTER allocated_by,
  ADD CONSTRAINT chk_allocations_room_price_nonnegative
    CHECK (room_price IS NULL OR room_price >= 0);
