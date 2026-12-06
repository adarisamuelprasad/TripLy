# CLAUDE.md

Rules for working in the TripLy backend. The layout and commands are in [README.md](README.md).

## Code layout

- Code is organised by feature: `com.triply.triplybackend.<feature>`. A feature package holds its controller,
  service, entity, repository and a `dto/` subpackage. Never recreate layer folders (`controller/`, `service/`,
  `entity/`, `repository/`) at the top level.
- A new business area gets its own package. If it doesn't clearly belong to an existing feature, ask before adding it.
- `core/` holds shared plumbing only (security, exception handling, web config, `ApiResponse`).
  `core/` never imports from a feature package. Check with:
  `grep -rn "import com.triply.triplybackend\.[a-z]*\." src/main/java/com/triply/triplybackend/core | grep -v "triplybackend.core\."`
  (must print nothing).
- Scheduled jobs (`@Scheduled`) live in the feature whose data they change, named `<Thing>Job`
  (e.g. `booking/BookingExpiryJob`), like a Django app's own `tasks.py`.
- Calls to outside APIs go in `integration/`, one class per provider. Features call those classes, never the
  provider's SDK or HTTP API directly.
- Controllers stay thin: parse the request, call a service, return a response. Business rules and `@Transactional`
  belong in services.

## Configuration

- Configuration values live only in `src/main/resources/application*.properties`. Never hard-code hosts, URLs,
  credentials, API keys, timeouts, limits or feature flags in Java code.
- Code reads settings only through `@ConfigurationProperties` records with the `triply.` prefix (see
  `core/security/JwtProperties` for the pattern). Never use `@Value`, `System.getenv` or `System.getProperty` for
  configuration.
- A setting that differs per environment reads an env variable: `triply.x.y=${X_Y:local-default}`. Secrets get no
  default in `application.properties`.
- Profiles: `application.properties` (shared), `application-local.properties` (gitignored, per developer),
  `application-prod.properties` (overrides only), `application-test.properties` under `src/test/resources`.
- A new env variable is added to: `application.properties`, `application-local.properties.example` if a developer
  needs it, `render.yaml`, and the settings table in `README.md`.
- Fixed domain values that never change per environment (status names, the 6-seat limit) are constants or enums in
  their feature, not configuration.

## Outbound calls (timeouts)

- Every call that leaves the process has a connect and read timeout: HTTP APIs, Stripe, webhooks, email, any SDK.
  Libraries often wait forever or for minutes by default.
- Use `core/config/HttpClientProperties` (`triply.http.*`). A call that needs a different value gets its own
  setting, never a literal number in code.
- A timeout is handled, not left to crash the request: log it, then fall back (as `GoogleMapsService` does with
  straight-line distance) or return a clear error (504 for an upstream timeout).
- Tests cover the fallback path with the outside service mocked.

## HTTP responses and errors

- Use `org.springframework.http.HttpStatus` constants, never bare numbers, in code and in tests:
  `throw new ApiException(HttpStatus.CONFLICT, "Not enough seats available")`, `status().isUnauthorized()`.
- Expected failures throw `ApiException`; `core/exception/GlobalExceptionHandler` turns them into responses. Don't
  build error responses by hand in controllers.
- Never return stack traces, SQL, password hashes or other users' emails and phone numbers in a response.

## Database

- Flyway owns the schema: `src/main/resources/db/migration/V<n>__<description>.sql`.
- Never edit a migration that has already run anywhere. Change the schema with a new, higher-numbered file.
- An entity change and its migration go in the same commit. `./mvnw test` must pass: Hibernate validates the
  entities against the migrated schema (`ddl-auto=validate`).
- Never set `ddl-auto` to `update`, `create` or `create-drop` outside tests.
- Keep SQL portable between PostgreSQL and H2 (PostgreSQL mode); tests run migrations on H2.

## Testing

- JUnit 5 + Mockito + AssertJ (all in `spring-boot-starter-test`). A test lives in the same package as the class it
  tests.
- Service rules: plain unit tests with `@ExtendWith(MockitoExtension.class)`, no Spring context.
- Endpoints: `@SpringBootTest` + `@AutoConfigureMockMvc` + `@ActiveProfiles("test")`, against H2.
- Mock outside services (Stripe, maps). Tests never call real APIs or need a running database.
- Every bug fix adds a test that fails without the fix.
- Run `./mvnw test` before every commit. For changes to booking, payment or tracking flows, also run the end-to-end
  suites in `../e2e` against a local server.

## Git

- Conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
- Work on a branch; `main` is what gets deployed.

## Do NOT

- Commit `application-local.properties`, `.env` files, keys or real passwords.
- Accept or configure a live Stripe key (`sk_live_...`). TripLy runs Stripe in test mode only.
- Let the demo admin act on real (non-demo) accounts.
- Trust amounts, user ids or roles sent by the client. The server reads them from the database or the JWT.
