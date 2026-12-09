# Safe room booking and idempotency design

The booking endpoint must require an `Idempotency-Key` request header. The key is scoped to the authenticated user and stored in `idempotency_records` with a SHA-256 hash of the normalized request and the final HTTP response.

## Booking transaction

1. Begin a MySQL/InnoDB transaction.
2. Claim the user/key pair in `idempotency_records`. The unique key on `(user_id, idempotency_key)` makes simultaneous retries of the same request converge on one record. Lock and read an existing record: return its stored response when the request hash matches; return HTTP 409 when the same key is reused with a different request body.
3. Lock the requested `rooms` row using `SELECT ... FOR UPDATE`. This serializes all booking attempts for the same room, including attempts with different keys from different students.
4. Count active allocations for that room while the room row remains locked. If occupied beds equal capacity, store and commit a 409 response for this idempotency key. Otherwise insert the allocation, store its response in the idempotency record and commit.
5. Return the stored response. If the network response is lost after commit, retrying with the same key returns the original result rather than allocating another bed.

The room-row lock handles the 20-students/one-bed-left race: only one transaction can perform the capacity check and allocation at a time for that room. The other transactions see the committed allocation count and receive a full-room response. Idempotency alone is not a capacity lock; both protections are required.

The generated `allocations.active_student_id` column has a unique index. It allows only one active allocation per student while permitting multiple historical completed/cancelled allocations (generated values are NULL for non-active records).

The booking implementation must keep the idempotency record, capacity check and allocation insert in the same transaction. It must never check capacity outside the transaction and then insert later.
