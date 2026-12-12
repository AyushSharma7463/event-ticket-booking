# Architecture

The backend is a single Express application divided by feature: authentication, events and bookings. Controllers validate HTTP inputs and map requests to services. Services own business rules and Prisma queries. Authentication middleware validates JWTs and role middleware protects admin routes. The app builder does not bind a port, so Supertest can exercise routes directly.

PostgreSQL is the source of truth. Prisma models users, events and bookings. Booking creation uses a database transaction with a conditional `UPDATE` (`available_seats >= requested`) before writing the booking. PostgreSQL evaluates the predicate while serializing concurrent row updates, so competing requests cannot consume the same remaining seats. Cancellation changes a confirmed booking and restores its seats in the same transaction. This keeps status and capacity consistent if either write fails.

The React frontend has not yet been implemented. No deployment architecture is configured.
