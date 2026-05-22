# Drift Racing DB MVP Design

Date: 2026-05-22

## Goal

Build a public API service for drift racing data. The strategic direction is a broader drift database covering events, pilots, and related racing data. The MVP is limited to event calendars for two series:

- Formula Drift: https://www.formulad.com/schedule
- Drift Masters: https://dm.gp/seasons/drift-masters-2026/

The service must expose event data through a documented API, support filtering by series, run through Docker Compose, and avoid local host-based runtime workflows.

## Non-Goals

- No authentication or API keys in the MVP.
- No pilots, teams, cars, standings, or results schema yet.
- No landing page in the MVP; use README/GitHub presentation first.
- No CI/CD deployment to VPS yet.
- No Telegram or external alerting yet.
- No raw HTML persistence from source websites.

## Architecture

Use a compact NestJS monolith. One application container owns:

- Public REST API under `/api/v1`
- Swagger UI under `/docs`
- Daily scraper scheduler
- Manual sync command executed inside the container
- Rate limiting

Postgres runs as a separate Docker Compose service. Prisma owns database schema, migrations, and application database access.

The VPS deployment model should keep this repository independent from `/home/crazytimon/repo/muntim-gateway/`. The app container will later join the external Docker network `muntim_gateway` with a stable alias such as `drift-racing-db-api`. Gateway Caddy changes happen in the gateway repository only.

## Components

### EventsModule

Exposes event list endpoints. It returns active and inactive event records depending on query parameters, with a dedicated upcoming alias for the most common use case.

### SeriesModule

Exposes available series so API clients do not hardcode supported slugs.

### DataSourcesModule

Exposes source health and freshness information for Formula Drift and Drift Masters.

### ScraperModule

Uses HTTP source fetchers. HTML pages are parsed with Cheerio/text extraction; exposed JSON endpoints used by the source website may be parsed directly when they are more stable than rendered markup. It includes:

- Formula Drift parser
- Drift Masters parser
- Daily scheduler
- Manual sync command
- Event upsert
- Soft-deactivation for events missing from a successful sync
- Sync run logging

### PrismaModule

Provides database access to Nest services.

### Rate Limiting

Use global Nest rate limiting as the MVP abuse protection. No auth or API keys.

## Data Model

Only MVP entities are modeled.

### Series

- `id`
- `slug`
- `name`
- `sourceUrl`
- timestamps

Initial slugs:

- `formula-drift`
- `drift-masters`

### Event

- `id`
- `seriesId`
- `sourceKey`
- `title`
- `startsAt`
- `endsAt`
- `country`
- `city`
- `sourceUrl`
- `isActive`
- timestamps

Use a unique key on `seriesId + sourceKey`.

### DataSource

- `id`
- `seriesId`
- `sourceUrl`
- `status`
- `lastSuccessfulSyncAt`
- `lastAttemptAt`
- `lastError`
- `staleAfterHours`
- timestamps

`staleAfterHours` is `48` for the MVP.

### SyncRun

- `id`
- `dataSourceId`
- `status`
- `startedAt`
- `finishedAt`
- `eventsFound`
- `eventsUpserted`
- `eventsDeactivated`
- `errorMessage`

Do not store raw HTML.

## Data Flow

Seed the database with two series and their data source records.

The scheduler runs once per day. For each source:

1. Fetch the official schedule page.
2. Parse minimal event fields: title, start date, end date, country, city, source URL.
3. Build a stable `sourceKey`.
4. Upsert events by `seriesId + sourceKey`.
5. Mark previously active events from the same series as inactive if they were not present in this successful sync.
6. Record `SyncRun` metadata.
7. Update `DataSource` freshness fields.

If a source does not provide a stable event URL, build `sourceKey` from normalized title, dates, and location.

Failed syncs do not delete or deactivate events. The API continues returning the last known data and exposes source status separately.

## Source Status

The API reports source freshness through `/api/v1/data-sources`.

- `healthy`: latest successful sync is newer than 48 hours and parser is working.
- `stale`: no successful sync for 48 hours or more, without a clear parser-break signal.
- `broken`: fetch succeeded but parser could not find expected event data, suggesting the source page structure changed.

`lastError` stores a short diagnostic message without raw HTML.

## API Contract

### `GET /api/v1/events`

Query parameters:

- `series`: optional series slug
- `status`: optional, one of `all`, `upcoming`, `past`; default `all`

Response item:

- `id`
- `seriesSlug`
- `seriesName`
- `title`
- `startsAt`
- `endsAt`
- `country`
- `city`
- `sourceUrl`
- `isActive`

Unknown `series` returns `400 Bad Request`.

### `GET /api/v1/events/upcoming`

Alias for active events with `startsAt` today or later.

Query parameters:

- `series`: optional series slug

### `GET /api/v1/series`

Response item:

- `slug`
- `name`
- `sourceUrl`

### `GET /api/v1/data-sources`

Response item:

- `seriesSlug`
- `sourceUrl`
- `status`
- `lastSuccessfulSyncAt`
- `lastAttemptAt`
- `lastError`
- `staleAfterHours`

### `GET /docs`

Swagger UI.

Rate-limited requests return `429`.

## Testing

MVP test coverage:

- Parser unit tests with fixed HTML fixtures for Formula Drift and Drift Masters.
- API e2e smoke tests for `/api/v1/events`, `/api/v1/events/upcoming`, series filtering, `/api/v1/series`, `/api/v1/data-sources`, and unknown series `400`.
- Service unit tests for source status calculation and soft-deactivation behavior.

Full Postgres integration tests are not required in the MVP.

## CI

GitHub Actions should run:

- `pnpm lint`
- `pnpm test`
- `pnpm build`
- `docker build`

No deploy job in the MVP.

## Repository And Runtime

Use TypeScript, NestJS, Swagger, Prisma, Postgres, Docker Compose, and pnpm.

The repository should include:

- Nest application source
- Prisma schema and migrations
- Dockerfile
- `docker-compose.yml`
- `.env.example`
- GitHub Actions workflow
- README
- Design and implementation plan docs

README commands should use Docker Compose. Host-based local runtime instructions are out of scope.

## Open Decisions For Implementation Plan

- Exact daily scheduler time.
- Exact rate limit values.
- Exact Docker Compose profile or override shape for attaching to `muntim_gateway`.
- Whether migrations run through an explicit deploy command or a dedicated one-shot Compose service.
