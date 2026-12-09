# Safe room booking and idempotency

The student booking endpoint is \`POST /api/allocations/book\`. It requires an authenticated student and an \`Idempotency-Key\` request header (8–128 characters). The key is scoped to the authenticated user and stored in \`idempotency_records\` with a SHA-256 hash of the normalized room request and the final HTTP response.

## Booking transaction

1. Begin a MySQL/InnoDB transaction.
2. Claim the user/key pair in \`idempotency_records\`. The unique key on \`(user_id, idempotency_key)\` serializes simultaneous retries. A completed matching request replays the stored status and response. Reusing a key with a different room request returns HTTP 409.
3. Lock the student's profile row. This serializes simultaneous booking attempts by the same student even when they use different idempotency keys.
4. Lock an approved application for that student. The student ID is taken from the authenticated session, never from the request body.
5. Lock the requested room row using \`SELECT ... FOR UPDATE\`. This serializes booking and administrative allocation attempts for the same room.
6. Check the hostel's active state and accommodation policy, check the student's active allocation, and count active allocations for that room while the room lock is held.
7. If the room has no available bed, store and commit a 409 response for the idempotency key. Otherwise insert the allocation, mark the approved application as allocated, store the successful response and commit.

The room-row lock handles the 20-students/one-bed-left race: only one transaction can perform the capacity check and allocation at a time for that room. Other transactions see the committed allocation count and receive a room-full response. Idempotency alone is not a capacity lock; both protections are required.

Administrative allocation uses the same student lock, approved-application check, room lock and capacity checks. Ending an allocation also locks the room before changing its status so booking and release operations follow a consistent room lock order.

## Database constraints

The generated \`allocations.active_student_id\` column has a unique index. It allows only one active allocation per student while permitting multiple historical completed/cancelled allocations (generated values are NULL for non-active records).

The generated \`applications.pending_student_id\` column enforces at most one pending application per student.

## Concurrency verification

The CI workflow starts a disposable MySQL 8 service and runs \`npm run test:allocation-concurrency\`. The integration test launches 20 simultaneous booking requests against one remaining bed and asserts that exactly one allocation is created, same-key retries replay the original result, and key reuse with a different room is rejected.

The idempotency record, capacity check and allocation insert are kept in one transaction. Capacity must never be checked outside the transaction and then inserted later.
