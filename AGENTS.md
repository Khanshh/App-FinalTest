# Repository Guidelines

## Sources and status

- Product requirements: `docs/PRD.md`; UI flows: `docs/DESIGN.md`; schema and migration workflow: `docs/DATABASE.md`; API contract status: `docs/API_SPEC.md`; architecture: `docs/ARCHITECTURE.md`; stack: `docs/TECH_STACK.md`; plan: `docs/ROADMAP.md`; Git workflow: `docs/GIT.md`.
- Five Identity tables have models and migration in the current workspace; OTP authentication, roles enforcement and business APIs are not implemented. Pending rules must not be invented from mock screens.
- Backend: `backend/app/` modular monolith; migration: `backend/alembic/versions/`; tests: `backend/tests/`; PostgreSQL: `infra/compose.yml`. Mobile: thin Expo Router routes in `mobile/src/app/`, features in `mobile/src/features/`.

## Development and testing

- Follow `backend/README.md` and `mobile/README.md` for setup. Backend: `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`; PostgreSQL integration uses a separate test database. Mobile: `npm ci`, `npx tsc --noEmit`, `npx jest --runInBand`.
- Two-space TypeScript and four-space Python indentation; PascalCase components/classes, camelCase TypeScript and snake_case Python/database. Thin routers, explicit response DTOs; modules interact through public services, not each other's repositories.
- Expo Router, TanStack Query, hooks/Context and Paper. Do not duplicate server data in Context. Follow `/api/v1`, camelCase JSON, string VND, Problem Details and agreed pagination.
- Real PostgreSQL tests for constraints, transactions and concurrency; clock injectable for time boundaries. Cover ownership, rollback, idempotency, revocation and account-switch cache isolation. DONE requires review and real integration.
- Use Alembic; never edit shared/applied revisions, use `create_all` as migration or reset data as normal synchronization. Preserve OTP/token secrets, database data, uncommitted changes and `.env`.
- Enforce role and ownership server-side; Admin is not an operational superuser. Booking/maintenance must share conflict protection if both are approved. No unapproved business rules.
