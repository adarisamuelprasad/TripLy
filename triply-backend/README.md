# TripLy backend

Spring Boot 3.4 REST + WebSocket API for TripLy. See the [main README](../README.md) for what the app does and how to deploy it.

## Code layout: one package per feature

The code is organised by **feature**, not by layer. Everything about bookings sits in `booking/`; you don't have to jump between `controller/`, `service/`, `repository/` and `entity/` folders.

```
com.triply.triplybackend
├── TriplyBackendApplication.java
├── auth/           register, login, refresh token        (+ dto/)
├── user/           profile, password, vehicles, roles    (+ dto/)
├── ride/           publish and search rides               (+ dto/, RideMapper)
├── booking/        seat requests, approval, cancellation, expiry job
├── payment/        cash and Stripe payments, history      (+ dto/)
├── review/         ratings between people who shared a ride (+ dto/)
├── tracking/       live trip GPS, public share links
├── chat/           ride-scoped messages
├── notification/   real-time pushes over STOMP
├── file/           image uploads, stored in Postgres
├── report/         CSV and PDF exports
├── stats/          public landing-page numbers
├── admin/          admin console, announcements           (+ dto/)
├── integration/    outside APIs: Stripe, OpenRouteService
├── demo/           demo accounts, sample data, refresh job
└── core/           shared plumbing, imports no feature
    ├── config/     WebSocket, CORS and HTTP-timeout settings
    ├── security/   JWT, Spring Security config
    ├── exception/  ApiException + global error handler
    └── web/        ApiResponse wrapper
```

A feature package usually holds:

| File | Role | Django equivalent |
|---|---|---|
| `XController` | HTTP endpoints (`@RestController`) | `views.py` + `urls.py` |
| `XService` | business rules, transactions | `services/` |
| `XRepository` | database queries (Spring Data JPA) | `selectors/`, the ORM manager |
| `X` (entity) | table mapping (`@Entity`) | `models.py` |
| `dto/` | request and response shapes | `serializers.py` |
| `XJob` | scheduled background work (`@Scheduled`) | `tasks.py` (Celery beat) |

Features may use each other's services and entities. `core/` must not depend on any feature.

## Settings

| File | Used when | Holds |
|---|---|---|
| `application.properties` | always | shared settings; values come from env variables with local-friendly defaults |
| `application-local.properties` | `SPRING_PROFILES_ACTIVE=local` | your machine's DB password and JWT secret. **Gitignored.** Copy it from `application-local.properties.example` |
| `application-prod.properties` | `SPRING_PROFILES_ACTIVE=prod` (set in `render.yaml`) | production overrides: no localhost fallbacks, no error details |
| `src/test/resources/application-test.properties` | tests (`@ActiveProfiles("test")`) | in-memory H2, a fixed test JWT secret |

TripLy's own settings sit under `triply.*` and are read through typed, validated classes (`@ConfigurationProperties`), never with `@Value` or `System.getenv`:

| Prefix | Class | Env variables |
|---|---|---|
| `triply.jwt` | `core/security/JwtProperties` | `JWT_SECRET` (32+ characters, checked at startup) |
| `triply.cors` | `core/config/CorsProperties` | `ALLOWED_ORIGINS` |
| `triply.http` | `core/config/HttpClientProperties` | `HTTP_CONNECT_TIMEOUT`, `HTTP_READ_TIMEOUT` |
| `triply.demo` | `demo/DemoProperties` | `DEMO_SEED` |
| `triply.auth` | `auth/AuthLimitsProperties` | `AUTH_MAX_FAILED_LOGINS`, `AUTH_LOCKOUT`, `AUTH_MAX_REGISTRATIONS_PER_HOUR` |
| `triply.upload` | `file/UploadProperties` | `UPLOAD_MAX_PER_HOUR_PER_IP`, `UPLOAD_MAX_BYTES_PER_DAY` |
| `triply.stripe` | `integration/StripeProperties` | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` |
| `triply.routing` | `integration/RoutingProperties` | `OPENROUTE_API_KEY` |

The database uses `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` and `DB_POOL_SIZE`.

## Database migrations (Flyway)

Flyway owns the schema. SQL files live in `src/main/resources/db/migration` and run in version order on startup. Hibernate only **validates** that the tables match the entities (`ddl-auto=validate`), and the app refuses to start if they don't.

To change the schema:

1. Change the entity.
2. Add a new file, `V2__add_ride_notes.sql`, `V3__...`. **Never edit a migration that has already run** anywhere: Flyway checksums them.
3. Start the app or run `./mvnw test`. Both apply the migration and validate the entities against it.

Databases created before Flyway was added were marked as already at V1 (`baseline-on-migrate`).

## Commands

```bash
./mvnw -v                                         # check Maven + JDK (needs JAVA_HOME set)
./mvnw test                                       # all tests, no database server needed
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run   # run on port 8081
./mvnw package -DskipTests                        # build target/triply-backend-0.0.1-SNAPSHOT.jar
```

On Windows PowerShell, use `.\mvnw.cmd` and `$env:SPRING_PROFILES_ACTIVE="local"; .\mvnw.cmd spring-boot:run`.

## Tests

| Test | Kind | What it proves |
|---|---|---|
| `booking/BookingServiceTest` | unit (Mockito) | booking rules, last-seat race, partial-route fares |
| `auth/AuthApiTest` | HTTP through the full stack (MockMvc + H2) | register/login, 401/403 guards, input validation |
| `core/security/JwtUtilTest` | unit | forged, expired and wrongly-signed tokens are rejected |
| `core/config/ConfigValidationTest` | unit | bad settings stop startup |
| `integration/IntegrationServicesTest` | unit | Stripe demo mode, live-key refusal, distance fallback |
| `TriplyBackendApplicationTests` | full context | every bean wires, migrations apply, schema validates |

End-to-end suites against a running server are in [`../e2e`](../e2e).
