# Repository Guidelines

> Confirmed product changes: register with Gmail, password (minimum eight characters), and a six-digit email OTP; log in with Gmail and password; recover a forgotten password by verifying an email OTP before setting a new password. Keep the existing five-minute OTP expiry, 60-second resend wait and five-failure/15-minute lock. Existing OTP-only accounts set their first password through recovery. Passwords are stored only as hashes. There is no 24-hour cancellation cutoff. Customers may cancel their confirmed bookings, including app-paid bookings, without a refund; release the slots, retain payment/history, return to Upcoming and show the booking under Cancelled. Preserve the existing status/time eligibility otherwise; slot duration remains unresolved.

> Product scope is being revised to follow `pendev/untitled.pen`; see `docs/DESIGN.md` for the new direction and unresolved decisions. Existing PRD, API, database, architecture, and roadmap details below reflect the previous scope and must be reconciled before implementing changed business contracts. Do not invent missing decisions.

## Sources and status

- Product requirements: `docs/PRD.md`; UI flows: `docs/DESIGN.md`; schema and migration workflow: `docs/DATABASE.md`; API contract status: `docs/API_SPEC.md`; architecture: `docs/ARCHITECTURE.md`; stack: `docs/TECH_STACK.md`; plan: `docs/ROADMAP.md`; Git workflow: `docs/GIT.md`.
- Check the current source and tests for Identity, OTP and notification implementation status; role enforcement and remaining business rules must not be inferred from mock screens.
- Backend: `backend/app/` modular monolith; migration: `backend/alembic/versions/`; tests: `backend/tests/`; PostgreSQL: `infra/compose.yml`. Mobile: thin Expo Router routes in `mobile/src/app/`, features in `mobile/src/features/`.

## Development and testing

- `mobile/src/app/`: Expo Router routes; keep route files thin.
- `mobile/src/features/`: feature code and colocated tests; shared UI in `mobile/src/components/`, assets in `mobile/assets/`.
- `backend/app/`: modular monolith packages `identity`, `ownerapplication`, `venue`, `booking`, `media`, `common`.
- `backend/alembic/versions/`: Alembic migrations; backend tests belong in `backend/tests/`.
- `infra/compose.yml`: PostgreSQL.

## Build, Test, and Development Commands

Align React/React Native versions with Expo and follow the setup instructions in the backend and mobile READMEs.

- Root: follow `backend/README.md` for the current Docker Compose environment and database commands.
- `backend/`: `uvicorn app.main:app --reload --port 8080` starts API; `pytest` runs tests.
- `mobile/`: `npm ci` requires an existing lockfile; `npx expo start` starts Metro; `npx expo run:android` builds/installs Android.
- Once configured: `npx tsc --noEmit` checks types; `npx jest --runInBand` tests mobile.

## Coding Style & Naming Conventions

Use two-space indentation for TypeScript and four for Python. Use PascalCase components/classes, camelCase TypeScript variables/functions, and snake_case Python variables/functions and database identifiers. Keep routers thin; modules communicate through public services, not cross-module repositories. Return explicit response schemas, never ORM entities.

Use Expo Router, TanStack Query, hooks/Context, and Paper; do not duplicate server data in Context or add Redux/Zustand. Follow `/api/v1`, camelCase JSON, string-encoded VND, Problem Details, and API_SPEC pagination.

## Testing Guidelines

Use pytest/unittest.mock, Jest/jest-expo, and React Native Testing Library. Name tests `test_*.py`, `*.test.ts(x)`; configure PostgreSQL integration-test execution. Test constraints/concurrency on real PostgreSQL; use an injectable clock for time boundaries. Cover ownership, rollback, idempotency, revocation, post-approval roles, and account-switch cache isolation. Separate test/demo data; no percentage target exists.

## Commit & Pull Request Guidelines

Suggested prefixes: `feat:`, `fix:`, `test:`, `docs:`. Respect task dependencies. PRs reference task IDs, describe behavior, report actual checks, and include UI screenshots. DONE requires review and real integration, not mocks or file creation alone.

## Security & Configuration

Never commit credentials/tokens; `EXPO_PUBLIC_API_URL` is public. Enforce roles and ownership server-side: owners may own multiple venues; Admin is not an operational superuser. Use Alembic and PostgreSQL mapping tests; preserve applied migrations. Bookings/maintenance share occupancy protection and transactions. Preserve idempotency keys when retrying the same intent. Stay within approved MVP scope.
- Follow `backend/README.md` and `mobile/README.md` for setup. Backend: `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`; PostgreSQL integration uses a separate test database. Mobile: `npm ci`, `npx tsc --noEmit`, `npx jest --runInBand`.
- Two-space TypeScript and four-space Python indentation; PascalCase components/classes, camelCase TypeScript and snake_case Python/database. Thin routers, explicit response DTOs; modules interact through public services, not each other's repositories.
- Expo Router, TanStack Query, hooks/Context and Paper. Do not duplicate server data in Context. Follow `/api/v1`, camelCase JSON, string VND, Problem Details and agreed pagination.
- Real PostgreSQL tests for constraints, transactions and concurrency; clock injectable for time boundaries. Cover ownership, rollback, idempotency, revocation and account-switch cache isolation. DONE requires review and real integration.
- Use Alembic; never edit shared/applied revisions, use `create_all` as migration or reset data as normal synchronization. Preserve OTP/token secrets, database data, uncommitted changes and `.env`.
- Enforce role and ownership server-side; Admin is not an operational superuser. Booking/maintenance must share conflict protection if both are approved. No unapproved business rules.
