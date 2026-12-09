# University Hostel Management System

A university hostel allocation platform built with Node.js, Express, MySQL, React, Vite, TypeScript and Tailwind CSS.

## Roles and account data

- **superadmin**: creates and manages administrative accounts and oversees the system.
- **admin**: manages hostels, rooms and accommodation operations, including student applications and room allocations.
- **student**: maintains a student profile, browses active hostels and available room beds, submits hostel applications and books a room after approval.

All accounts are stored in \`users\` and reference \`roles.id\` through \`users.role_id\`. Student-specific details are stored in the one-to-one \`students\` profile table.

## Stack

- Backend: Node.js (ES modules), Express, MySQL 8, mysql2
- Authentication: bcrypt password hashes, short-lived JWT access tokens, rotating opaque refresh tokens in HTTP-only cookies
- Frontend: React, Vite, TypeScript, Tailwind CSS, React Router, Axios

## Setup

Use Node.js 20.19+ and MySQL 8.

1. Create a MySQL database by importing \`database/schema.sql\`. For an older database created from the original scaffold, back it up and run migrations in order: \`001_roles_and_auth_sessions.sql\`, \`002_student_profiles_and_applications.sql\`, \`003_payment_management_and_demo_callbacks.sql\`, then \`004_room_pricing_and_allocation_price_snapshots.sql\`.
2. Copy \`backend/.env.example\` to \`backend/.env\`. Set database details, a unique JWT access secret of at least 32 random characters, and the initial superadmin credentials. Never commit the real \`.env\` file.
3. Copy \`frontend/.env.example\` to \`frontend/.env\` and set \`VITE_API_URL\`.
4. From the repository root run \`npm install\`.
5. Run \`npm run seed:superadmin\` to create the first superadmin. It uses credentials from \`backend/.env\`; no default password is provided.
6. Run \`npm run dev\`.

Frontend: \`http://localhost:5173\`  
API: \`http://localhost:5000/api\`  
Health check: \`http://localhost:5000/api/health\`

## Authentication API

- \`POST /api/auth/register\` — public student registration; creates the user and student profile in one transaction.
- \`POST /api/auth/login\` — verifies credentials and returns a short-lived access JWT; refresh token is set as an HTTP-only cookie.
- \`POST /api/auth/refresh\` — rotates the refresh session and returns a new access JWT.
- \`POST /api/auth/logout\` — revokes the refresh session and clears its cookie.
- \`GET /api/auth/me\` — returns the current authenticated account.
- \`POST /api/auth/change-password\` — changes the password, increments the token version and revokes refresh sessions.
- \`GET /api/users\` and \`POST /api/users\` — superadmin-only user administration.
- \`PATCH /api/users/:id/status\` and \`PATCH /api/users/:id/role\` — superadmin-only account controls.

The frontend keeps the access JWT in memory. Refresh tokens are never exposed to JavaScript or stored in localStorage. Production deployment requires HTTPS, strong secrets and a narrow \`CLIENT_URL\` allow-list.

## Hostel and room management

Authenticated users can view active hostels and rooms with available beds. Administrators and superadmins can create, edit and deactivate hostels, and create, edit, place rooms into maintenance or delete rooms that have no allocation history.

- \`GET /api/hostels\`, \`GET /api/hostels/:id\`
- \`POST /api/hostels\`, \`PUT /api/hostels/:id\`, \`PATCH /api/hostels/:id/status\`
- \`GET /api/rooms\`, \`GET /api/rooms/:id\`
- \`POST /api/rooms\`, \`PUT /api/rooms/:id\`, \`PATCH /api/rooms/:id/status\`, \`DELETE /api/rooms/:id\`

Each room has its own **price per bed/student** in KES and a bed capacity (for example, a two-bed or four-bed room). Occupancy is the count of active allocations; beds are not stored as separate room records. Administrators must set a positive price with at most two decimal places. The backend rejects zero, negative, malformed and out-of-range prices, and students only see rooms with a configured price. Room availability is derived from active allocations, not a manually maintained counter. Capacity cannot be reduced below current occupancy. Rooms with allocation history are retained; they can be marked for maintenance instead. When a student is allocated, the current room price is saved on that allocation so later room price changes do not change an existing student's rate.

## Student profiles and applications

Students can view and update their own name, phone, course, study year and gender information. Their admission number and email are read-only in the student profile screen. Administrators and superadmins can view the registered-student directory.

- \`GET /api/students/me\` and \`PATCH /api/students/me\` — authenticated student profile.
- \`GET /api/students\` — admin/superadmin student directory.
- \`GET /api/applications\` — students see only their own applications; admins and superadmins see the application queue. An optional \`status\` filter is supported.
- \`POST /api/applications\` — submit a student application with an optional preferred hostel and notes.
- \`PATCH /api/applications/:id/withdraw\` — a student can withdraw their own pending application.
- \`PATCH /api/applications/:id/review\` — admin/superadmin approve or reject a pending application and optionally record review notes.

The backend obtains the student ID from the authenticated account, never from the application request body. Hostel activation and gender accommodation policies are checked by the API. A generated unique key enforces one pending application per student.

## Room allocation and booking

A student with an approved application can book an available room from **My room allocation**. The student booking endpoint derives the student and allocating user IDs from the authenticated session and requires an \`Idempotency-Key\` header.

- \`GET /api/allocations\` — students see their own allocation history; admins/superadmins see all allocations.
- \`POST /api/allocations/book\` — student self-service booking with a required idempotency key.
- \`POST /api/allocations\` — admin/superadmin assignment using an approved application.
- \`PATCH /api/allocations/:id/end\` — admin/superadmin completes an active allocation and releases its capacity.

Both booking paths use `READ COMMITTED` transactions, lock the student's profile row, verify an approved application, and lock the room before checking capacity. The room lock is held across the capacity check and allocation insert, preventing over-allocation when multiple students try to claim the last bed. Idempotency keys replay the original booking response after a lost network response; a unique database key also prevents a student from holding multiple active allocations.

See [docs/BOOKING_CONCURRENCY.md](docs/BOOKING_CONCURRENCY.md) for the locking sequence and the CI concurrency test.

## Payment management and verification

Administrators and superadmins can record payments received by bank transfer, mobile money, cash or another method. Staff-entered payments start as **pending** and must be verified or rejected after checking supporting evidence.

- `GET /api/payments` — students see only their own payment records; administrators see the payment register. Optional status filter: `pending`, `verified` or `rejected`.
- `POST /api/payments/manual` — admin/superadmin records a payment. An optional allocation must belong to the selected student.
- `PATCH /api/payments/:id/status` — admin/superadmin verifies or rejects a pending manually entered payment.
- `POST /api/payments/demo` — student starts a simulated payment for their own active allocation. The server calculates the amount from the room-price snapshot saved on the student's allocation; the student cannot submit or change the amount.
- `GET /api/payments/:id/status` — student polls their own payment. In development, after the configured delay, polling processes a dummy callback and updates the demo payment to verified.

The demo flow does not contact a payment provider, charge an account or transfer money. Set `DEMO_PAYMENT_ENABLED=true` only for local development. The backend forcibly disables it when `NODE_ENV=production`, even if the flag is mistakenly enabled. Configure `DEMO_PAYMENT_CALLBACK_DELAY_SECONDS`. The demo payment amount comes from the allocated room's saved price, not a global environment value. A unique database key prevents multiple pending demo payments for the same allocation. Do not use demo verification for real payments; production verification must use a trusted payment institution or staff reconciliation.


## Dashboards and reporting

- `GET /api/dashboard/summary` — role-aware live dashboard. Students receive only their own application, allocation and payment statistics. Administrators and superadmins receive student totals, active hostel/room capacity, current occupancy, application queue counts, payment totals, recent payments and a recent monthly payment trend.
- `GET /api/dashboard/reports` — admin/superadmin-only payment and application report. Supports `from` and `to` query parameters in `YYYY-MM-DD` format (defaults to the current month; maximum range is 366 days).
- `GET /api/dashboard/reports/occupancy` — admin/superadmin-only current occupancy by active hostel, with room count, total beds, occupied beds, available beds, occupancy percentage, average bed price, full-capacity rate value and allocated-bed rate value. These pricing values are estimates based on configured per-bed rates, not evidence of payments received.

The reporting page includes date filters and CSV export. Historical payment/application activity is grouped by record creation date. Hostel occupancy is explicitly a current snapshot; it is not presented as historical occupancy. Student dashboard queries are scoped to the authenticated student's own profile and do not return institution-wide statistics.

## Development sequence

1. Authentication and user management. **Implemented.**
2. Hostel and room management interfaces. **Implemented.**
3. Student registration, profiles and applications. **Implemented.**
4. Room allocation and booking with capacity checks and idempotency. **Implemented.**
5. Payment management and verification. **Implemented.**
6. Dashboards and reports. **Implemented.**
