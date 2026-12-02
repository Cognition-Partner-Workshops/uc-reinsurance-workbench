# Reinsurance Workbench

Classic ASP.NET MVC/Web API 2 reinsurance workbench targeting .NET Framework 4.7.2.

The solution is intentionally structured like a SmartStore-style legacy application:
domain entities and EF mappings are split by business area, repositories and save hooks
sit below the services layer, and the MVC/Web API host composes the cross-cutting
dependencies with Autofac.

## Local workflow

To run the whole stack (SQL Server, API on Mono, web UI) on macOS or Linux with
one command, see [docs/DOCKER.md](docs/DOCKER.md): `tools/init-env.sh && docker compose up --build`.

Windows workflow:

```powershell
tools\db-up.ps1
tools\build.ps1
tools\test.ps1
tools\run-api.ps1
```

By default, `tools\test.ps1` runs unit and planted-incident tests while excluding
the integration category:

```powershell
.\tools\test.ps1
```

Run the integration suite against the running API with:

```powershell
.\tools\test.ps1 -Integration
```

To pass a VSTest filter explicitly, use `-Filter`:

```powershell
.\tools\test.ps1 -Filter "TestCategory=PlantedIncident"
```

No database password is committed. `tools\db-up.ps1` generates random `SA_PASSWORD` and
`REINSURANCE_DB_PASSWORD` values in the git-ignored `.env` on first run (or uses
`MSSQL_SA_PASSWORD` / `REINSURANCE_DB_PASSWORD` from the environment), and
`tools\run-api.ps1` passes `REINSURANCE_DB_PASSWORD` to the API. The API connects as the
least-privilege `reinsurance_app` login created by `tools/sql/init-app-login.sql`
(`db_datareader`, `db_datawriter` and `db_ddladmin` on `ReinsuranceWorkbench` only) and
refuses to start as `sa` or without a password. `sa` is used only to bootstrap the
database. Set `REINSURANCE_DB` to override the connection string (without a password).

The default local database is SQL Server on `localhost,14330`. `tools/db-up.ps1`
starts the `reinsurance-sql` container, creates the database and the `reinsurance_app`
login, and the API applies the explicit EF6
`InitialCreate` migration before deterministic demo data is seeded.

Useful endpoints include `/api/health`, `/api/submissions`, submission exposure and
cat-model views, treaty pricing, treaty binding, and the guarded
`POST /api/admin/reseed` operation. Reseed requires an `underwriter` bearer token (see
[Authentication](#authentication)) and the `X-Admin-Key` header matching
`REINSURANCE_ADMIN_KEY` (16+ characters). There is no default key: with a valid token the
endpoint answers 503 until the variable is set, and locks an address out for 15 minutes
after five wrong keys.

## Authentication

Every `/api` endpoint except `GET /api/health` requires `Authorization: Bearer <token>`.
Tokens are configured on the API host in `REINSURANCE_API_TOKENS` as
`name:role:token` entries separated by `;`, for example
`tomas:underwriter:<token>;audit:viewer:<token>` (generate each token with
`openssl rand -hex 32`; tokens shorter than 24 characters are ignored).

- `viewer` may call `GET` endpoints only.
- `underwriter` may also call the state-changing `POST` endpoints (create, transition, price, bind).

If the variable is unset or has no valid entry the API rejects every protected
request with 401. Missing or invalid tokens get 401, a `viewer` calling a `POST`
endpoint gets 403. The web UI asks for the token on a sign-in screen, keeps it in
`sessionStorage` for the tab and returns to sign-in on 401. Integration tests read
an underwriter token from `REINSURANCE_API_TOKEN`.

Sentry setup, environment variables, trace correlation, reproduction steps, and
the Devin webhook workflow are documented in [docs/SENTRY.md](docs/SENTRY.md).

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

- `backend` (`windows-latest`): NuGet restore, MSBuild of `src/ReinsuranceWorkbench.sln`
  (Debug), and the NUnit unit run with `TestCategory!=Integration` — the same filter
  `tools\test.ps1` uses without `-Integration`, so `PlantedIncident` tests are included.
- `web` (`ubuntu-latest`): Node 20, `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.

Integration tests need SQL Server and IIS Express and remain local-only via
`tools\test.ps1 -Integration`.

## Web UI

The React/TypeScript workbench is under `web/` and uses Vite with a development
proxy to the API on `http://localhost:5055`. Vite 7 needs Node 20.19+ or 22.12+:

```powershell
cd web
npm ci
npm run dev
```

The frontend scripts are `dev`, `build`, `preview`, `test`, `lint`, `typecheck`,
and `format`. Start the SQL container and API with the commands above before
opening the UI at `http://localhost:5173`.
