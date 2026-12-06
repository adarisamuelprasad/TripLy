# TripLy

A ride-sharing and carpooling platform for intercity trips in India. Drivers publish the seats they have free; passengers search, request a seat, pay, and follow the trip live.

Built during the **Infosys Springboard Internship 6.0** (Java Technology Stack track, November 2025 to January 2026) by **Adari Samuel Prasad** (team lead) and **Mothkuri Ranvitha**, then extended and made deployable in 2026.

**Live demo:** _link added after deployment_ · One click on the login page signs you in as a demo passenger, driver or admin (password `Demo@1234`). The free backend sleeps when idle, so the first request can take up to a minute.

## What it does

- **Accounts and roles:** JWT authentication with passenger, driver and admin roles (Spring Security).
- **Rides:** drivers post rides with a vehicle and a price per seat; passengers search by place name (matched by name or within 25 km, geocoded with OpenStreetMap Nominatim) and date.
- **Booking lifecycle:** `PENDING` (seat held) → `APPROVED` by the driver → `CONFIRMED` once paid → `COMPLETED` when the trip ends. Rejected, cancelled and expired bookings give their seats back.
- **Payments:** cash at pickup, or card through Stripe (test mode). Without Stripe keys the app runs a clearly labelled demo payment instead.
- **Live trips:** the driver starts the trip and shares GPS; passengers and anyone with a share link follow the car on a Leaflet map over WebSockets (STOMP + SockJS).
- **Chat and notifications** between passenger and driver over the same authenticated socket.
- **Reviews** between people who actually shared a ride, a driver wallet, CSV and PDF booking reports (Apache PDFBox), tickets and invoices (jsPDF), and an admin console.

## Engineering notes

- **No overbooking.** Seats are held with one conditional `UPDATE ... SET available_seats = available_seats - n WHERE available_seats >= n`. In the end-to-end test, five users racing for the last seat produce exactly one booking.
- **The server owns the money.** The amount always comes from the booking row. A card payment is confirmed only after the backend retrieves the PaymentIntent from Stripe and checks its status, amount and booking id. Confirmation takes a row lock and is idempotent, so a retry never pays the driver twice. Cancelling refunds through Stripe.
- **Notifications after commit.** Pushes are queued until the transaction commits, so a rolled-back booking never notifies anyone and a failed push never fails a booking.
- **Built for free hosting.** Uploaded images live in Postgres (the host's disk is wiped on restart), uploads are checked by file signature, and geocoding is cached and throttled to Nominatim's one-request-per-second policy.
- **A safe public demo.** Demo accounts are re-seeded on every boot with a rolling week of rides and one booking in each state worth trying. Their passwords can't be changed, and the demo admin can manage only sample users, never real sign-ups.

## Stack

| Part | Technologies |
|---|---|
| Backend (`triply-backend`) | Java 17, Spring Boot 3.4, Spring Security, Spring Data JPA, PostgreSQL, JJWT, WebSocket (STOMP), Stripe Java, Apache PDFBox, MapStruct, Spring Scheduling, Actuator |
| Frontend (`triply-frontend`) | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, Axios, SockJS + STOMP, Leaflet, Stripe Elements, Recharts, jsPDF |
| Hosting | Render (Docker) for the API, Neon for PostgreSQL, Vercel for the frontend |

## Run it locally

Backend on port 8081 (needs JDK 17+ and PostgreSQL). Secrets come from environment variables or a gitignored local file, never from the repository. The backend's own guide, [triply-backend/README.md](triply-backend/README.md), explains the code layout, settings, migrations and tests.

```bash
cd triply-backend
cp src/main/resources/application-local.properties.example src/main/resources/application-local.properties
# fill in your database password and a 32+ character JWT secret, then:
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```

Flyway creates the tables on first start.

Frontend on port 8080:

```bash
cd triply-frontend
cp .env.example .env.local   # VITE_API_URL=http://localhost:8081
npm install
npm run dev
```

## Tests

Two layers:

- **`./mvnw test`** in `triply-backend`: 33 unit and integration tests on an in-memory H2 database, so no PostgreSQL is needed. They cover booking rules and fares, auth and role guards over real HTTP, JWT forgery, startup config validation, and the Flyway migrations.
- **End-to-end** against a running backend: `e2e/api_e2e.py` (204 API checks, standard library only: login and roles, password-hash leaks, payment forgery, the last-seat race, cancellation, trip tracking, reviews, admin guards, uploads and reports) and `e2e/ws_e2e.mjs` (28 live WebSocket checks: chat, notifications, tracking, share links).

```bash
python e2e/api_e2e.py http://localhost:8081
node e2e/ws_e2e.mjs http://localhost:8081   # after npm install in triply-frontend
```

## Deploy

| Piece | Where | Settings |
|---|---|---|
| Database | Neon (free) | Copy the JDBC host, database, user and password |
| API | Render, from `render.yaml` (Docker, `triply-backend/`) | `DB_URL=jdbc:postgresql://<host>/<db>?sslmode=require`, `DB_USERNAME`, `DB_PASSWORD`, `ALLOWED_ORIGINS=https://<your-app>.vercel.app`; `JWT_SECRET` is generated |
| Frontend | Vercel, root directory `triply-frontend` | `VITE_API_URL=https://<your-api>.onrender.com` |

Railway works too: point a service at `triply-backend` (it builds the same Dockerfile) and set the same variables.

## Internship deliverables

`Milestone-3.pdf` is the milestone report submitted for the internship. `task.md` tracks the milestone checklist.
