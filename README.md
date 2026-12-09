# University Hostel Management System

A university hostel allocation platform built with Node.js, Express, MySQL, React, Vite, TypeScript and Tailwind CSS.

## Roles

- **superadmin**: creates and manages administrative accounts, controls access and oversees the system.
- **admin**: manages hostel operations and accommodation data.
- **student**: registers for an account, applies for accommodation and uses student self-service features as those modules are delivered.

Roles are normalized in the `roles` table. Every account is stored in `users` and references `roles.id` using `users.role_id`. Student-only details are stored in the one-to-one `students` profile table.

## Stack

- Backend: Node.js (ES modules), Express, MySQL 8, mysql2
- Authentication: bcrypt password hashes, short-lived JWT access tokens, rotating opaque refresh tokens in HTTP-only cookies
- Frontend: React, Vite, TypeScript, Tailwind CSS, React Router, Axios

## Setup

Use Node.js 20.19+ and MySQL 8.

1. Create a MySQL database by importing `database/schema.sql`. For a database created from the original scaffold, back it up and run `database/migrations/001_roles_and_auth_sessions.sql` instead.
2. Copy `backend/.env.example` to `backend/.env` and set database details, a unique JWT access secret of at least 32 random characters, and the initial superadmin credentials. Do not commit your real `.env` file.
3. Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL`.
4. From the repository root run `npm install`.
5. Run `npm run seed:superadmin` to create the initial superadmin. This command does not print or set a default password; it uses the values in `backend/.env`.
6. Run `npm run dev`.

Frontend: `http://localhost:5173`  
API: `http://localhost:5000/api`  
Health check: `http://localhost:5000/api/health`

## Authentication API

- `POST /api/auth/register` — public student registration; creates a user and student profile in one transaction.
- `POST /api/auth/login` — verifies credentials and returns a short-lived access JWT; refresh token is set as an HTTP-only cookie.
- `POST /api/auth/refresh` — rotates the refresh session and returns a new access JWT.
- `POST /api/auth/logout` — revokes the refresh session and clears its cookie.
- `GET /api/auth/me` — returns the current authenticated account.
- `POST /api/auth/change-password` — changes the password and revokes all refresh sessions.
- `GET /api/users` and `POST /api/users` — superadmin-only user administration.
- `PATCH /api/users/:id/status` and `PATCH /api/users/:id/role` — superadmin-only account controls.

The frontend keeps the access JWT in memory and sends it as a bearer token. Refresh tokens are never exposed to JavaScript or stored in localStorage. Production deployment must use HTTPS, a strong secret, a narrow `CLIENT_URL` allow-list, and secure cookie settings.

## Booking integrity

The schema includes an idempotency record table and a unique generated column that prevents a student from having more than one active allocation. See [docs/BOOKING_CONCURRENCY.md](docs/BOOKING_CONCURRENCY.md) for the transaction and room-row locking design used by the booking module. The student booking endpoint is part of the later allocation stage; the scaffold's administrative allocation endpoint is not a substitute for that idempotent booking workflow.

## Development sequence

1. Authentication and user management.
2. Hostel and room management interfaces.
3. Student registration and applications.
4. Allocation and booking with capacity checks and idempotency.
5. Payment submission and verification.
6. Dashboards and reports.
