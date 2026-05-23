# Drift Racing DB

Public API for drift racing calendar data. The long-term goal is a broader drift racing database with events, pilots, teams, cars, standings, and related metadata. The current MVP is intentionally narrow: it stores and serves event calendars for selected drift series.

## MVP Scope

- Series:
  - Formula Drift: https://www.formulad.com/schedule
  - Drift Masters: https://dm.gp/seasons/drift-masters-2026/
  - D1GP: https://d1gp.co.jp/
  - RDS GP: https://rdsgp.com/calendar/
- Public REST API under `/api/v1`.
- Swagger UI under `/docs`.
- Postgres persistence through Prisma migrations.
- Daily scraper at `03:00 UTC`.
- Manual scraper command for operational refreshes.
- Basic abuse protection through global rate limiting: `60` requests per `60` seconds per client IP.
- No authentication, API keys, pilots, teams, standings, or results in the MVP.

Source data belongs to the official series websites linked above. This service stores normalized event fields and does not store raw source HTML.

## API

After starting the API, Swagger is available at:

```bash
http://localhost:3000/docs
```

Main endpoints:

```text
GET /api/v1/health
GET /api/v1/series
GET /api/v1/data-sources
GET /api/v1/events
GET /api/v1/events/upcoming
```

Event filters:

```text
GET /api/v1/events?series=formula-drift
GET /api/v1/events?series=drift-masters
GET /api/v1/events?series=d1gp
GET /api/v1/events?series=rds-gp
GET /api/v1/events?status=upcoming
GET /api/v1/events?status=past
GET /api/v1/events/upcoming?series=drift-masters
```

`series` is optional. Unknown series slugs return `400 Bad Request`. `status` accepts `all`, `upcoming`, or `past`; the default is `all`.

## Docker-Only Local Workflow

Do not run project package scripts directly on the host. Use Docker Compose for install, database, sync, tests, and the API runtime.

```bash
cp .env.example .env
docker compose run --rm api pnpm install
docker compose up -d postgres
docker compose run --rm api pnpm prisma:migrate:deploy
docker compose run --rm api pnpm prisma:seed
docker compose run --rm api pnpm sync:events
docker compose up api
```

Useful verification commands:

```bash
docker compose run --rm api pnpm lint
docker compose run --rm api pnpm test -- --runInBand
docker compose run --rm api pnpm test:e2e -- --runInBand
docker compose run --rm api pnpm build
docker build --target production -t drift-racing-db:ci .
```

Manual scraper refresh:

```bash
docker compose run --rm api pnpm sync:events
```

The command prints a compact per-source summary and exits non-zero if any source fails.

## Data Freshness

`GET /api/v1/data-sources` exposes source health separately from event data.

- `healthy`: latest successful sync is still fresh and the parser is working.
- `stale`: no recent successful sync, or the latest failure was fetch/runtime related.
- `broken`: the source page was reachable enough to parse, but expected structure was missing. This usually means the source site changed markup or API shape.

The MVP freshness window is `48` hours. Failed syncs do not delete or deactivate existing events; the API continues serving the last known data while source status and `lastError` show the problem.

## VPS Deployment Note

`docker-compose.vps.yml` only attaches the API container to the external `muntim_gateway` network and gives it the stable alias `drift-racing-db-api`.

Gateway routing belongs in the separate `muntim-gateway` repository. This repo should not contain Caddy config from that project.

## Roadmap

- Add a small public landing page once the API contract stabilizes.
- Add more drift series and historical seasons.
- Add pilots, teams, cars, standings, and results.
- Add Telegram or another alert path for parser/source breakage.
- Add API keys or stronger abuse controls if traffic requires it.
- Add source ownership to events before supporting multiple data sources per same series.
