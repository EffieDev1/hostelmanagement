# University Hostel Management System

A university hostel allocation platform built with Node.js, Express, MySQL, React, Vite, TypeScript and Tailwind CSS.

## Roles and account data

- **superadmin**: creates and manages administrative accounts and oversees the system.
- **admin**: manages hostels, rooms and accommodation operations, including student applications.
- **student**: maintains a student profile, browses active hostels and available room beds, and submits hostel applications.

All accounts are stored in \`users\` and reference \`roles.id\` through \`users.role_id\`. Student-specific details are stored in the one-to-one \`students\` profile table.

## Stack

- Backend: Node.js (ES modules), Express, MySQL 8, mysql2
- Authentication: bcrypt password hashes, short-lived JWT access tokens, rotating opaque refresh tokens in HTTP-only cookies
- Frontend: React, Vite, TypeScript, Tailwind CSS, React Router, Axios

## Setup

Use Node.js 20.19+ and MySQL 8.

1. Create a MySQL database by importing \`database/schema.sql\`. For an older database created from the original scaffold, back it up and run migrations in order: \`001_roles_and_auth_sessions.sql\`, then \`002_student_profiles_and_applications.sql\`.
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

Room availability is derived from active allocations, not a manually maintained counter. Capacity cannot be reduced below current occupancy. Rooms with allocation history are retained to preserve accommodation records; they can be marked for maintenance instead.

## Student profiles and applications

Students can view and update their own name, phone, course, study year and gender information. Their admission number and email are read-only in the student profile screen. Administrators and superadmins can view the registered-student directory.

- \`GET /api/students/me\` and \`PATCH /api/students/me\` — authenticated student profile.
- \`GET /api/students\` — admin/superadmin student directory.
- \`GET /api/applications\` — students see only their own applications; admins and superadmins see the application queue. An optional \`status\` filter is supported.
- \`POST /api/applications\` — submit a student application with an optional preferred hostel and notes.
- \`PATCH /api/applications/:id/withdraw\` — a student can withdraw their own pending application.
- \`PATCH /api/applications/:id/review\` — admin/superadmin approve or reject a pending application and optionally record review notes.

The backend obtains the student ID from the authenticated account, never from the application request body. Hostel activation and gender accommodation policies are checked by the API. The application table uses a generated unique key to enforce one pending application per student even when requests arrive concurrently. Previous withdrawn, approved or rejected applications remain in the audit history.

For databases upgraded from the previous version, back up first and run migration \`database/migrations/002_student_profiles_and_applications.sql\` after migration 001. The migration first reports duplicate pending applications; resolve any duplicates before applying its unique index.

## Booking integrity

The schema includes an idempotency record table and a unique generated column that prevents a student from holding more than one active allocation. See [docs/BOOKING_CONCURRENCY.md](docs/BOOKING_CONCURRENCY.md) for the transaction and room-row locking design for the later student booking endpoint. The documented design requires the idempotency record, capacity check and allocation insert to be handled in one transaction.

## Development sequence

1. Authentication and user management. **Implemented.**
2. Hostel and room management interfaces. **Implemented.**
3. Student registration, profiles and applications. **Implemented.**
4. Allocation and booking with capacity checks and idempotency.
5. Payment submission and verification.
6. Dashboards and reports.
