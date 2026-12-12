# API Contract

Base path: `/api`. JSON requests and responses. Error responses use `{ "error": { "message": string } }` and validation errors may include `details`. Dates are ISO 8601 UTC. Admin event mutation requires a bearer token for an ADMIN user; public registration always assigns USER.

| Method | Path | Access | Behavior |
|---|---|---|---|
| GET | `/health` | Public | Health status and timestamp |
| POST | `/auth/register` | Public | Create a USER; body `name`, `email`, `password` |
| POST | `/auth/login` | Public | Return `{ user, token }` |
| GET | `/auth/me` | Authenticated | Current public user profile |
| POST | `/events` | Admin | Create event; available seats start at total seats |
| GET | `/events` | Public | List upcoming events; supports filters below |
| GET | `/events/search` | Public | Search using the same filters as event listing |
| GET | `/events/:id` | Public | Event details |
| PUT | `/events/:id` | Admin | Update event fields |
| DELETE | `/events/:id` | Admin | Delete only if there is no booking history |
| POST | `/events/:id/add-seats` | Admin | Body `{ "seats": positiveInteger }`; increases total and available seats |
| POST | `/events/:id/book` | Authenticated | Body `{ "tickets": positiveInteger }`; creates a confirmed booking |
| GET | `/bookings/me` | Authenticated | List only the caller's bookings with event details |
| POST | `/bookings/:id/cancel` | Owner | Cancel before event start and restore seats once |

Event list/search query parameters: `search` (name, venue, category or event code), `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, and `upcoming` (`true` by default; `false` includes past events). Ranges are inclusive. `PUT` and `POST add-seats` are the required assessment routes; legacy PATCH aliases remain available.

Booking errors: 400 for invalid quantity or event timing, 401 without authentication, 403 for another owner's cancellation, 404 for missing records, and 409 for insufficient seats or an already-cancelled booking. Prices are returned as two-decimal strings.
