# Incubyte Event Ticket Booking System

A TypeScript, Express and PostgreSQL application for browsing events and booking tickets. The backend uses Prisma, JWT authentication, Zod validation and Vitest/Supertest. The React, TypeScript and Vite frontend connects to the API for user and admin workflows.

## Current features

- User registration and login with bcrypt password hashing and JWT sessions.
- Role protected event administration and public event search, including date and price filters.
- Ticket booking and cancellation backed by PostgreSQL transactions. A conditional seat decrement prevents overselling under concurrent requests; bookings retain the price paid.
- PostgreSQL schema and migration managed by Prisma.

## Structure

```text
backend/  Express API, Prisma schema/migrations, Vitest tests
frontend/ React/Vite client, component test and responsive styles
docs/     API, architecture and database notes
prompts/  Available Antigravity transcript records
```

## Requirements and setup

Use Node.js 22 or later and PostgreSQL. Create a local database named `event_ticket_booking`, then configure `backend/.env` based on `backend/.env.example`. Set a random JWT secret of at least 32 characters and a PostgreSQL `DATABASE_URL`. Never commit `.env`.

```sh
cd backend
npm ci
npx prisma migrate deploy
npx prisma generate
npm run dev
```

The API listens on port 5000 by default. Backend checks:

```sh
npm test
npm run build
npx prisma validate
npx prisma migrate status
```

There is no seed script. Public registration creates USER accounts only; configure an ADMIN account through a controlled local database process, and never expose admin credentials in the client.

## Frontend setup

```sh
cd frontend
npm ci
npm run dev
```

Vite serves the app on its default development port. The client calls `http://localhost:5000/api` by default. Set `VITE_API_URL` in a local frontend environment file to use a different API base URL.

## API

See [docs/api-contract.md](docs/api-contract.md). Authentication routes are under `/api/auth`; event routes are under `/api/events`; booking routes are under `/api/bookings`.

The initial repository findings are in [docs/audit-report.md](docs/audit-report.md), and actual checks run are in [docs/test-report.md](docs/test-report.md).

## Data model

See [docs/database-design.md](docs/database-design.md). The database stores UTC timestamps and `DECIMAL(10,2)` prices. Booking `totalPrice` is a snapshot and does not change when an event price changes.

## Current verification

At the time of this update: all 49 backend tests passed with local PostgreSQL access; the backend TypeScript build passed; Prisma schema validation and migration status passed. The frontend has 4 passing component interaction tests and a successful production build. Both npm audits report zero vulnerabilities. The assessment PDF was not present in the workspace. A full browser based user journey has not been run.

## Screenshots

Screenshots of the application UI are stored in [`screenshots/`](screenshots/).

| Event discovery | Sign in |
| --- | --- |
| ![Event discovery page](screenshots/screenshot-01.png) | ![Sign-in page](screenshots/screenshot-02.png) |

| Sign-in form | Account registration |
| --- | --- |
| ![Sign-in form](screenshots/screenshot-03.png) | ![Account registration form](screenshots/screenshot-04.png) |

| Signed-in event discovery | My bookings |
| --- | --- |
| ![Signed-in event discovery page](screenshots/screenshot-05.png) | ![My bookings page](screenshots/screenshot-06.png) |

| Sign-in prompt | Sign-in validation |
| --- | --- |
| ![Sign-in prompt](screenshots/screenshot-07.png) | ![Sign-in validation message](screenshots/screenshot-08.png) |

## Known limitations

- The frontend tests cover event listing, sign-in token storage, booking confirmation and cancellation requests. Admin form behavior, responsive behavior and a browser based end to end run still need broader verification.
- The transcript contains the original 298 Antigravity records and the raw Codex session event records captured for this work. Both sources were validated as JSONL after the final incremental merge.
- Deployment is not available.

## My AI Usage

Antigravity was used for the earlier project initialization and backend work recorded in `prompts/transcript_full.jsonl`. Codex was used to audit the repository, check the existing tests and API contract, correct event routes and filters, implement transaction-backed booking endpoints, and build the React client. Suggestions were reviewed against the existing Prisma schema and endpoint requirements, then verified with Vitest, TypeScript and Prisma commands. The database schema and booking concurrency approach were checked against PostgreSQL-backed tests. Raw Codex session records were obtained from the local Codex session log and appended to the original JSONL records without reconstruction. The developer should review and understand the transaction and authorization decisions before assessment submission. This AI-assisted work reinforced the value of conditional database updates and transactions for seat counts, plus testing against the real database. The assessment PDF was not available.
