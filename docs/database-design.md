# Database Design

Prisma uses PostgreSQL. All timestamps use `TIMESTAMPTZ(6)` and are treated as UTC. Monetary values use `DECIMAL(10,2)`; the API serializes them as fixed two-decimal strings.

## Tables

- `users`: UUID primary key, name, unique email, bcrypt password hash, role (`USER` or `ADMIN`) and creation time.
- `events`: UUID primary key, unique event code, descriptive fields, start time, ticket price, total and available seat counts, timestamps. Category and event time are indexed.
- `bookings`: UUID primary key, user/event foreign keys, positive ticket quantity by application validation, total price captured when booked, status (`CONFIRMED` or `CANCELLED`) and timestamps. User and event foreign keys are indexed and restricted from deletion.

One user and one event can each have many bookings. A booking belongs to exactly one user and event. Event seat invariants are `0 <= availableSeats <= totalSeats`; reducing capacity preserves the number already booked. Booking quantity is validated as a positive safe integer.

No schema migration was needed for the booking implementation because the `Booking` model and relations were already present. `npx prisma validate` and `npx prisma migrate status` succeeded during this update.
