# Drift Racing DB MVP Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a Docker-first NestJS API that scrapes Formula Drift and Drift Masters 2026 event calendars into Postgres and exposes versioned Swagger-documented endpoints.

**Architecture:** Implement a compact NestJS monolith with Prisma-backed persistence, public REST controllers, a daily scheduled scraper, and a manual sync command. Use HTTP source adapters: Cheerio/text extraction for rendered HTML and direct JSON parsing when a source website already exposes a public JSON endpoint used by its own page.

**Tech Stack:** TypeScript, NestJS 11, pnpm, Prisma 6.x, Postgres, Cheerio, Docker Compose, Swagger, Jest, Supertest, GitHub Actions.

---

## Execution Rules

- Do not run the app, tests, migrations, or package manager directly on the host.
- Use Docker Compose for local verification commands.
- Do not commit unless the owner explicitly approves commits for that checkpoint.
- If the directory is still not a git repository, do not run `git init` unless the owner explicitly approves it.
- Keep the MVP schema limited to series, events, data sources, and sync runs.

## Defaults Chosen For Implementation

- Daily scraper time: `03:00 UTC`.
- Rate limit: `60` requests per `60` seconds per client IP.
- Date storage: Postgres `date` via Prisma `DateTime @db.Date`; API serializes dates as `YYYY-MM-DD`.
- Upcoming cutoff: current UTC date.
- App port: `3000`.
- Stable gateway alias for later VPS routing: `drift-racing-db-api`.

---

### Task 1: Scaffold Docker-First TypeScript Project

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.json`
- Create: `tsconfig.build.json`
- Create: `nest-cli.json`
- Create: `eslint.config.mjs`
- Create: `.prettierrc`
- Create: `.gitignore`
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `docker-compose.vps.yml`
- Create: `.env.example`

**Step 1: Create project metadata**

Use this `package.json` shape. Keep versions on stable majors; use `pnpm install` inside Docker to resolve exact patch versions into `pnpm-lock.yaml`.

```json
{
  "name": "drift-racing-db",
  "version": "0.1.0",
  "private": true,
  "license": "UNLICENSED",
  "scripts": {
    "build": "nest build",
    "format": "prettier --write \"src/**/*.ts\" \"test/**/*.ts\" \"prisma/**/*.ts\"",
    "lint": "eslint \"{src,test,prisma}/**/*.ts\"",
    "start": "node dist/main.js",
    "start:dev": "nest start --watch",
    "test": "jest",
    "test:watch": "jest --watch",
    "test:e2e": "jest --config ./test/jest-e2e.json",
    "prisma:generate": "prisma generate",
    "prisma:migrate:dev": "prisma migrate dev",
    "prisma:migrate:deploy": "prisma migrate deploy",
    "prisma:seed": "tsx prisma/seed.ts",
    "sync:events": "tsx src/cli/sync-events.ts"
  },
  "dependencies": {
    "@nestjs/common": "^11.0.0",
    "@nestjs/config": "^4.0.0",
    "@nestjs/core": "^11.0.0",
    "@nestjs/platform-express": "^11.0.0",
    "@nestjs/schedule": "^6.0.0",
    "@nestjs/swagger": "^11.0.0",
    "@nestjs/throttler": "^6.0.0",
    "@prisma/client": "^6.19.2",
    "cheerio": "^1.0.0",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.14.0",
    "reflect-metadata": "^0.2.0",
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@eslint/eslintrc": "^3.0.0",
    "@eslint/js": "^9.0.0",
    "@nestjs/cli": "^11.0.0",
    "@nestjs/schematics": "^11.0.0",
    "@nestjs/testing": "^11.0.0",
    "@types/express": "^5.0.0",
    "@types/jest": "^30.0.0",
    "@types/node": "^22.0.0",
    "@types/supertest": "^6.0.0",
    "eslint": "^9.0.0",
    "eslint-config-prettier": "^10.0.0",
    "globals": "^15.0.0",
    "jest": "^30.0.0",
    "prettier": "^3.0.0",
    "prisma": "^6.19.2",
    "source-map-support": "^0.5.21",
    "supertest": "^7.0.0",
    "ts-jest": "^29.2.0",
    "ts-loader": "^9.5.0",
    "ts-node": "^10.9.0",
    "tsx": "^4.0.0",
    "typescript": "^5.7.0",
    "typescript-eslint": "^8.0.0"
  },
  "jest": {
    "moduleFileExtensions": ["js", "json", "ts"],
    "rootDir": ".",
    "testRegex": ".*\\.spec\\.ts$",
    "transform": {
      "^.+\\.(t|j)s$": "ts-jest"
    },
    "collectCoverageFrom": ["src/**/*.(t|j)s"],
    "testEnvironment": "node"
  },
  "prisma": {
    "seed": "tsx prisma/seed.ts"
  }
}
```

**Step 2: Create Docker runtime**

`Dockerfile` should support dev, build, and production targets:

```dockerfile
FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml* ./
RUN if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile; else pnpm install; fi
COPY . .

FROM base AS dev
CMD ["pnpm", "start:dev"]

FROM base AS build
RUN pnpm prisma:generate
RUN pnpm build

FROM node:22-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml* ./
RUN if [ -f pnpm-lock.yaml ]; then pnpm install --prod --frozen-lockfile; else pnpm install --prod; fi
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

`docker-compose.yml` should run only project-owned services:

```yaml
services:
  api:
    build:
      context: .
      target: dev
    command: pnpm start:dev
    env_file: .env
    ports:
      - "${API_PORT:-3000}:3000"
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - .:/app
      - node_modules:/app/node_modules

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-drift_racing_db}
      POSTGRES_USER: ${POSTGRES_USER:-drift}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-drift}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-drift} -d ${POSTGRES_DB:-drift_racing_db}"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  node_modules:
  postgres_data:
```

`docker-compose.vps.yml` should only add gateway networking:

```yaml
services:
  api:
    networks:
      default:
      muntim_gateway:
        aliases:
          - drift-racing-db-api

networks:
  muntim_gateway:
    external: true
```

**Step 3: Generate dependency lockfile inside Docker**

Run:

```bash
cp .env.example .env
docker compose run --rm api pnpm install
```

Expected: `pnpm-lock.yaml` appears on the host, and dependencies install inside the `node_modules` Docker volume.

**Step 4: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json tsconfig.build.json nest-cli.json eslint.config.mjs .prettierrc .gitignore Dockerfile docker-compose.yml docker-compose.vps.yml .env.example
git commit -m "chore: scaffold docker-first nest project"
```

---

### Task 2: Add Nest Bootstrap, Swagger, Versioning, And Rate Limit

**Files:**
- Create: `src/main.ts`
- Create: `src/app.module.ts`
- Create: `src/app.controller.ts`
- Create: `src/config/app.config.ts`
- Create: `src/config/env.validation.ts`
- Create: `test/jest-e2e.json`
- Create: `test/app.e2e-spec.ts`

**Step 1: Write failing e2e smoke for docs-neutral root**

In `test/app.e2e-spec.ts`, create a minimal e2e test that verifies the app boots and returns JSON from `/api/v1/health`.

Expected request:

```ts
await request(app.getHttpServer())
  .get('/api/v1/health')
  .expect(200)
  .expect({ status: 'ok' });
```

**Step 2: Run test and verify failure**

Run:

```bash
docker compose run --rm api pnpm test:e2e -- --runInBand
```

Expected: FAIL because `src/main.ts` and health endpoint do not exist yet.

**Step 3: Implement bootstrap**

`src/main.ts` should:

- create the Nest app
- set global prefix `api`
- enable URI versioning with default version `1`
- enable `ValidationPipe({ transform: true, whitelist: true })`
- configure Swagger UI at `/docs`
- listen on `PORT || 3000`

Use the current Nest docs patterns: `DocumentBuilder`, `SwaggerModule.createDocument`, and `SwaggerModule.setup('docs', app, documentFactory)`.

`src/app.module.ts` should import:

- `ConfigModule.forRoot({ isGlobal: true, ... })`
- `ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }])`

Register global throttling:

```ts
{
  provide: APP_GUARD,
  useClass: ThrottlerGuard,
}
```

**Step 4: Implement health controller**

`src/app.controller.ts`:

```ts
import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class AppController {
  @Get()
  @ApiOkResponse({ schema: { example: { status: 'ok' } } })
  getHealth() {
    return { status: 'ok' };
  }
}
```

**Step 5: Run verification**

Run:

```bash
docker compose run --rm api pnpm test:e2e -- --runInBand
docker compose run --rm api pnpm lint
```

Expected: PASS.

**Step 6: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/main.ts src/app.module.ts src/app.controller.ts src/config test
git commit -m "feat: add nest api bootstrap"
```

---

### Task 3: Add Prisma Schema, Seed, And Prisma Module

**Files:**
- Create: `prisma/schema.prisma`
- Create: `prisma/seed.ts`
- Create: `src/prisma/prisma.module.ts`
- Create: `src/prisma/prisma.service.ts`
- Modify: `src/app.module.ts`

**Step 1: Create Prisma schema**

Use standard Prisma 6 `prisma-client-js` generation:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum DataSourceStatus {
  HEALTHY
  STALE
  BROKEN
}

enum SyncRunStatus {
  SUCCESS
  FAILED
}

model Series {
  id          String       @id @default(uuid())
  slug        String       @unique
  name        String
  sourceUrl   String
  events      Event[]
  dataSources DataSource[]
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt
}

model Event {
  id        String   @id @default(uuid())
  seriesId  String
  series    Series   @relation(fields: [seriesId], references: [id], onDelete: Cascade)
  sourceKey String
  title     String
  startsAt  DateTime @db.Date
  endsAt    DateTime @db.Date
  country   String
  city      String
  sourceUrl String
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([seriesId, sourceKey])
  @@index([startsAt])
  @@index([seriesId, startsAt])
  @@index([seriesId, isActive])
}

model DataSource {
  id                   String           @id @default(uuid())
  seriesId             String
  series               Series           @relation(fields: [seriesId], references: [id], onDelete: Cascade)
  sourceUrl            String
  status               DataSourceStatus @default(STALE)
  lastSuccessfulSyncAt DateTime?
  lastAttemptAt        DateTime?
  lastError            String?
  staleAfterHours      Int              @default(48)
  syncRuns             SyncRun[]
  createdAt            DateTime         @default(now())
  updatedAt            DateTime         @updatedAt

  @@unique([seriesId, sourceUrl])
}

model SyncRun {
  id                String        @id @default(uuid())
  dataSourceId      String
  dataSource        DataSource    @relation(fields: [dataSourceId], references: [id], onDelete: Cascade)
  status            SyncRunStatus
  startedAt         DateTime
  finishedAt        DateTime?
  eventsFound       Int           @default(0)
  eventsUpserted    Int           @default(0)
  eventsDeactivated Int           @default(0)
  errorMessage      String?
  createdAt         DateTime      @default(now())

  @@index([dataSourceId, startedAt])
}
```

**Step 2: Create seed script**

`prisma/seed.ts` must upsert exactly:

- `formula-drift`, `Formula Drift`, `https://www.formulad.com/schedule`
- `drift-masters`, `Drift Masters`, `https://dm.gp/seasons/drift-masters-2026/`

It should also upsert a `DataSource` for each series with `staleAfterHours: 48`.

**Step 3: Add Prisma service**

`src/prisma/prisma.service.ts`:

```ts
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

**Step 4: Generate migration in Docker**

Run:

```bash
docker compose up -d postgres
docker compose run --rm api pnpm prisma:migrate:dev -- --name init
docker compose run --rm api pnpm prisma:seed
```

Expected:

- `prisma/migrations/.../migration.sql` is created.
- Seed completes without duplicate records on repeat runs.

**Step 5: Run verification**

Run:

```bash
docker compose run --rm api pnpm prisma:generate
docker compose run --rm api pnpm build
```

Expected: PASS.

**Step 6: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add prisma src/prisma src/app.module.ts
git commit -m "feat: add prisma data model"
```

---

### Task 4: Add Domain Types And Utility Tests

**Files:**
- Create: `src/common/date-only.ts`
- Create: `src/common/slug.ts`
- Create: `src/common/countries.ts`
- Create: `src/scraper/source-event.ts`
- Create: `src/data-sources/source-status.ts`
- Create: `src/data-sources/source-status.spec.ts`

**Step 1: Write source status unit tests**

Cover:

- successful sync 1 hour ago returns `HEALTHY`
- successful sync 49 hours ago returns `STALE`
- parser break flag returns `BROKEN`
- no successful sync returns `STALE`

**Step 2: Run tests and verify failure**

Run:

```bash
docker compose run --rm api pnpm test -- source-status.spec.ts --runInBand
```

Expected: FAIL because utility does not exist.

**Step 3: Implement utilities**

Implement:

- `toDateOnlyString(date: Date): string`
- `fromDateOnlyString(value: string): Date`
- `normalizeSourceKey(parts: string[]): string`
- `countryNameFromIso2(code: string): string`
- `calculateSourceStatus(input): 'HEALTHY' | 'STALE' | 'BROKEN'`

Use uppercase enum strings matching Prisma enum names internally, and map to lowercase in API DTOs later.

**Step 4: Run verification**

Run:

```bash
docker compose run --rm api pnpm test -- source-status.spec.ts --runInBand
docker compose run --rm api pnpm lint
```

Expected: PASS.

**Step 5: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/common src/scraper/source-event.ts src/data-sources/source-status.ts src/data-sources/source-status.spec.ts
git commit -m "feat: add domain utilities"
```

---

### Task 5: Implement Series And Data Sources API

**Files:**
- Create: `src/series/series.module.ts`
- Create: `src/series/series.controller.ts`
- Create: `src/series/series.service.ts`
- Create: `src/series/dto/series-response.dto.ts`
- Create: `src/data-sources/data-sources.module.ts`
- Create: `src/data-sources/data-sources.controller.ts`
- Create: `src/data-sources/data-sources.service.ts`
- Create: `src/data-sources/dto/data-source-response.dto.ts`
- Modify: `src/app.module.ts`
- Modify: `test/app.e2e-spec.ts`

**Step 1: Extend e2e smoke with mocked services**

Test:

- `GET /api/v1/series` returns two seeded-like series.
- `GET /api/v1/data-sources` returns source health fields in lowercase status form.

Use Nest testing overrides for `SeriesService` and `DataSourcesService` so no Postgres integration is required.

**Step 2: Run tests and verify failure**

Run:

```bash
docker compose run --rm api pnpm test:e2e -- --runInBand
```

Expected: FAIL because modules/controllers do not exist.

**Step 3: Implement services and controllers**

`SeriesService.findAll()` should read `prisma.series.findMany({ orderBy: { name: 'asc' } })`.

`DataSourcesService.findAll()` should include series and return:

- `seriesSlug`
- `sourceUrl`
- `status` as lowercase
- `lastSuccessfulSyncAt`
- `lastAttemptAt`
- `lastError`
- `staleAfterHours`

Recompute stale status at read time using `calculateSourceStatus`, so a source can become stale even if no scheduler has written since the last success.

**Step 4: Run verification**

Run:

```bash
docker compose run --rm api pnpm test:e2e -- --runInBand
docker compose run --rm api pnpm test -- source-status.spec.ts --runInBand
docker compose run --rm api pnpm build
```

Expected: PASS.

**Step 5: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/series src/data-sources src/app.module.ts test/app.e2e-spec.ts
git commit -m "feat: expose series and data source APIs"
```

---

### Task 6: Implement Events API

**Files:**
- Create: `src/events/events.module.ts`
- Create: `src/events/events.controller.ts`
- Create: `src/events/events.service.ts`
- Create: `src/events/dto/event-response.dto.ts`
- Create: `src/events/dto/events-query.dto.ts`
- Create: `src/events/events.service.spec.ts`
- Modify: `src/app.module.ts`
- Modify: `test/app.e2e-spec.ts`

**Step 1: Write service unit tests**

Mock `PrismaService`. Cover:

- default `findEvents({})` returns all events sorted by `startsAt asc`
- `series=drift-masters` filters by series slug
- unknown series throws `BadRequestException`
- `status=upcoming` filters `isActive=true` and `startsAt >= today`
- `status=past` filters `startsAt < today`

**Step 2: Run tests and verify failure**

Run:

```bash
docker compose run --rm api pnpm test -- events.service.spec.ts --runInBand
```

Expected: FAIL.

**Step 3: Implement query DTO**

`status` enum values:

- `all`
- `upcoming`
- `past`

Default: `all`.

**Step 4: Implement controller**

Routes:

- `GET /api/v1/events`
- `GET /api/v1/events/upcoming`

Unknown series returns `400 Bad Request`. Dates serialize as `YYYY-MM-DD`.

**Step 5: Extend e2e smoke**

Add tests for:

- `GET /api/v1/events`
- `GET /api/v1/events?series=formula-drift`
- `GET /api/v1/events?series=unknown` returns `400`
- `GET /api/v1/events/upcoming`

Use mocked `EventsService`.

**Step 6: Run verification**

Run:

```bash
docker compose run --rm api pnpm test -- events.service.spec.ts --runInBand
docker compose run --rm api pnpm test:e2e -- --runInBand
docker compose run --rm api pnpm build
```

Expected: PASS.

**Step 7: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/events src/app.module.ts test/app.e2e-spec.ts
git commit -m "feat: expose events API"
```

---

### Task 7: Implement Parser Contracts And Formula Drift Parser

**Files:**
- Create: `src/scraper/parsers/parser-errors.ts`
- Create: `src/scraper/parsers/formula-drift.parser.ts`
- Create: `src/scraper/parsers/formula-drift.parser.spec.ts`
- Create: `src/scraper/parsers/__fixtures__/formula-drift-schedule.html`

**Step 1: Create minimal Formula Drift fixture**

Use a small handcrafted fixture based on current page structure, not a full page dump:

```html
<article>
  <a href="/schedule/2026/orlando" aria-label="View details for BATTLE AT THE SPRINGS"></a>
  <h3>ORLANDO, FLORIDA, USA</h3>
  <time dateTime="2026-05-29">MAY 29 - MAY 30</time>
</article>
<article>
  <a href="/schedule/2026/indianapolis" aria-label="View details for THROWDOWN"></a>
  <h3>INDIANAPOLIS, INDIANA, USA</h3>
  <time dateTime="2026-07-30">JUL 30 - AUG 01</time>
</article>
```

**Step 2: Write parser tests**

Expected first event:

```ts
{
  sourceKey: 'schedule-2026-orlando',
  title: 'BATTLE AT THE SPRINGS',
  startsAt: '2026-05-29',
  endsAt: '2026-05-30',
  city: 'Orlando',
  country: 'USA',
  sourceUrl: 'https://www.formulad.com/schedule/2026/orlando'
}
```

Also test month rollover from `JUL 30 - AUG 01`.

**Step 3: Run tests and verify failure**

Run:

```bash
docker compose run --rm api pnpm test -- formula-drift.parser.spec.ts --runInBand
```

Expected: FAIL.

**Step 4: Implement parser**

Use Cheerio to select `article` elements with `a[href^="/schedule/2026/"]`.

Parser rules:

- Title from `aria-label="View details for ..."` or the second heading fallback.
- Source key from href without leading slash, slash replaced by `-`.
- Start date from `time[dateTime]`.
- End date from visible text date range.
- Location from first heading, split by commas; city is first segment, country is last segment.
- Throw `ParserStructureError` if zero events are parsed.

**Step 5: Run verification**

Run:

```bash
docker compose run --rm api pnpm test -- formula-drift.parser.spec.ts --runInBand
docker compose run --rm api pnpm lint
```

Expected: PASS.

**Step 6: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/scraper/parsers/formula-drift.parser.ts src/scraper/parsers/formula-drift.parser.spec.ts src/scraper/parsers/parser-errors.ts src/scraper/parsers/__fixtures__
git commit -m "feat: parse formula drift schedule"
```

---

### Task 8: Implement Drift Masters Parser And Source API Discovery

**Files:**
- Create: `src/scraper/parsers/drift-masters.parser.ts`
- Create: `src/scraper/parsers/drift-masters.parser.spec.ts`
- Create: `src/scraper/parsers/__fixtures__/drift-masters-season.html`
- Create: `src/scraper/parsers/__fixtures__/drift-masters-rounds.json`

**Step 1: Create minimal fixtures**

`drift-masters-season.html` should include only the Astro `SeasonPage` island with `id`:

```html
<astro-island component-url="/_astro/SeasonPage.m4l2mNAz.js"
  props="{&quot;content&quot;:[0,{&quot;id&quot;:[0,&quot;de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26&quot;]}]}">
</astro-island>
```

`drift-masters-rounds.json` should include two representative `items` from the Umbraco Delivery API shape:

```json
{
  "items": [
    {
      "route": { "path": "/seasons/drift-masters-2026/round-1/" },
      "properties": {
        "roundNumber": 1,
        "roundNameLabel": "Round",
        "startDate": "2026-05-01T00:00:00Z",
        "endDate": "2026-05-02T00:00:00Z",
        "circuit": [
          {
            "properties": {
              "circuitName": "Circuit Example",
              "city": "Warsaw",
              "countryCode": "PL"
            }
          }
        ]
      }
    }
  ]
}
```

**Step 2: Write parser tests**

Cover:

- `extractDriftMastersSeasonId(html)` returns `de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26`
- `buildDriftMastersRoundsUrl(seasonId)` returns `https://dm.gp/umbraco/delivery/api/v2/content?fetch=descendants:<id>&filter=contentType:roundPage&sort=roundNumber:asc`
- `parseDriftMastersRounds(json)` returns source events with date-only values and country name `Poland`
- parser throws `ParserStructureError` when `items` is empty

**Step 3: Run tests and verify failure**

Run:

```bash
docker compose run --rm api pnpm test -- drift-masters.parser.spec.ts --runInBand
```

Expected: FAIL.

**Step 4: Implement parser**

Do not parse the rendered skeleton. The Drift Masters page currently uses its own public Umbraco Delivery API:

```text
https://dm.gp/umbraco/delivery/api/v2/content?fetch=descendants:<seasonId>&filter=contentType:roundPage&sort=roundNumber:asc
```

Use the season page HTML only to discover `seasonId`.

Event mapping:

- `sourceKey`: route path without leading/trailing slash, slash replaced by `-`
- `title`: `${roundNameLabel} ${roundNumber}: ${circuitName}`
- `startsAt`: first 10 chars of `startDate`
- `endsAt`: first 10 chars of `endDate`
- `city`: circuit city
- `country`: ISO country lookup from `countryCode`
- `sourceUrl`: `https://dm.gp${route.path}`

**Step 5: Run verification**

Run:

```bash
docker compose run --rm api pnpm test -- drift-masters.parser.spec.ts --runInBand
docker compose run --rm api pnpm lint
```

Expected: PASS.

**Step 6: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/scraper/parsers/drift-masters.parser.ts src/scraper/parsers/drift-masters.parser.spec.ts src/scraper/parsers/__fixtures__/drift-masters-*
git commit -m "feat: parse drift masters schedule"
```

---

### Task 9: Implement Scraper Fetchers, Sync Service, Scheduler, And CLI

**Files:**
- Create: `src/scraper/scraper.module.ts`
- Create: `src/scraper/scraper.service.ts`
- Create: `src/scraper/scraper.service.spec.ts`
- Create: `src/scraper/source-fetcher.service.ts`
- Create: `src/scraper/scraper.scheduler.ts`
- Create: `src/cli/sync-events.ts`
- Modify: `src/app.module.ts`

**Step 1: Write sync service unit tests**

Mock Prisma and fetchers. Cover:

- successful sync upserts parsed events
- missing previously active event is set `isActive=false`
- failed parser sync does not deactivate events
- failed parser sync writes failed `SyncRun`
- successful sync clears `lastError`

**Step 2: Run tests and verify failure**

Run:

```bash
docker compose run --rm api pnpm test -- scraper.service.spec.ts --runInBand
```

Expected: FAIL.

**Step 3: Implement source fetcher**

Use global `fetch` from Node 22 with:

- `User-Agent: drift-racing-db/0.1 (+public-api)`
- timeout via `AbortSignal.timeout(15000)`
- non-2xx responses become failed sync errors

For Formula Drift:

1. GET `https://www.formulad.com/schedule`
2. pass HTML to `parseFormulaDriftSchedule`

For Drift Masters:

1. GET `https://dm.gp/seasons/drift-masters-2026/`
2. extract season id
3. GET Umbraco rounds URL
4. pass JSON to `parseDriftMastersRounds`

**Step 4: Implement sync algorithm**

For each `DataSource`:

1. Create `SyncRun` with `startedAt`.
2. Fetch and parse source events.
3. Upsert each event by `seriesId_sourceKey`.
4. Deactivate active events for that series whose `sourceKey` was not returned.
5. Complete `SyncRun` with counts.
6. Update `DataSource` to `HEALTHY`, set `lastSuccessfulSyncAt` and `lastAttemptAt`, clear `lastError`.

On error:

1. Complete `SyncRun` as `FAILED`.
2. Set `lastAttemptAt`.
3. Set `lastError` to a short message.
4. Set `status` to `BROKEN` for `ParserStructureError`; otherwise leave status calculation to read-time stale logic or set `STALE`.

**Step 5: Implement scheduler and CLI**

`scraper.scheduler.ts`:

```ts
@Cron('0 3 * * *', { timeZone: 'UTC' })
async syncDaily() {
  await this.scraperService.syncAll();
}
```

`src/cli/sync-events.ts` should create an application context, call `ScraperService.syncAll()`, log a compact summary, and close the context.

**Step 6: Run verification**

Run:

```bash
docker compose run --rm api pnpm test -- scraper.service.spec.ts --runInBand
docker compose run --rm api pnpm test -- formula-drift.parser.spec.ts drift-masters.parser.spec.ts --runInBand
docker compose run --rm api pnpm build
```

Expected: PASS.

**Step 7: Manual sync smoke in containers**

Run:

```bash
docker compose up -d postgres
docker compose run --rm api pnpm prisma:migrate:deploy
docker compose run --rm api pnpm prisma:seed
docker compose run --rm api pnpm sync:events
```

Expected:

- command exits `0`
- output reports both data sources attempted
- at least one source succeeds with parsed event count

If one source fails due current source structure, do not hide it. Record it in final notes and keep API data source status behavior.

**Step 8: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add src/scraper src/cli src/app.module.ts
git commit -m "feat: add scheduled event scraper"
```

---

### Task 10: Add README And Public Repo Documentation

**Files:**
- Create: `README.md`
- Modify: `.env.example`

**Step 1: Write README**

README must cover:

- project goal
- MVP scope
- source attribution links
- API endpoints
- Swagger URL
- Docker-only local workflow
- migration and seed commands
- manual sync command
- data freshness semantics
- roadmap
- no auth in MVP
- rate limit value

Use commands like:

```bash
cp .env.example .env
docker compose run --rm api pnpm install
docker compose up -d postgres
docker compose run --rm api pnpm prisma:migrate:deploy
docker compose run --rm api pnpm prisma:seed
docker compose run --rm api pnpm sync:events
docker compose up api
```

**Step 2: Verify docs commands are consistent**

Run:

```bash
rg "pnpm|docker compose|/api/v1|/docs" README.md .env.example docker-compose.yml package.json
```

Expected: no host-only run instructions such as plain `pnpm start` in prose.

**Step 3: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add README.md .env.example
git commit -m "docs: add mvp usage guide"
```

---

### Task 11: Add GitHub Actions CI

**Files:**
- Create: `.github/workflows/ci.yml`

**Step 1: Create CI workflow**

Workflow:

- trigger on pull request and push
- use Node 22
- enable Corepack
- install pnpm dependencies with frozen lockfile
- run `pnpm lint`
- run `pnpm test -- --runInBand`
- run `pnpm build`
- run `docker build --target production -t drift-racing-db:ci .`

**Step 2: Run local CI-equivalent commands in container**

Run:

```bash
docker compose run --rm api pnpm lint
docker compose run --rm api pnpm test -- --runInBand
docker compose run --rm api pnpm build
docker build --target production -t drift-racing-db:ci .
```

Expected: PASS.

**Step 3: Checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add build and test workflow"
```

---

### Task 12: Final Verification

**Files:**
- No new files expected.

**Step 1: Full clean verification**

Run:

```bash
docker compose down --remove-orphans
docker compose up -d postgres
docker compose run --rm api pnpm prisma:migrate:deploy
docker compose run --rm api pnpm prisma:seed
docker compose run --rm api pnpm lint
docker compose run --rm api pnpm test -- --runInBand
docker compose run --rm api pnpm test:e2e -- --runInBand
docker compose run --rm api pnpm build
docker build --target production -t drift-racing-db:ci .
```

Expected: all commands exit `0`.

**Step 2: API runtime smoke**

Start the API in containers:

```bash
docker compose up -d api
```

Then check:

```bash
docker compose exec api wget -qO- http://localhost:3000/api/v1/health
docker compose exec api wget -qO- http://localhost:3000/api/v1/series
docker compose exec api wget -qO- http://localhost:3000/api/v1/data-sources
docker compose exec api wget -qO- http://localhost:3000/api/v1/events
```

Expected:

- health returns `{"status":"ok"}`
- series returns Formula Drift and Drift Masters
- data sources return freshness fields
- events returns JSON array

**Step 3: Scraper smoke**

Run:

```bash
docker compose run --rm api pnpm sync:events
docker compose exec api wget -qO- "http://localhost:3000/api/v1/events?series=formula-drift"
docker compose exec api wget -qO- "http://localhost:3000/api/v1/events?series=drift-masters"
```

Expected:

- sync command exits `0`
- successful sources populate events
- failed sources are visible via `/api/v1/data-sources`

**Step 4: Final checkpoint**

Do not commit without owner approval. If approval is given:

```bash
git status --short
git add .
git commit -m "feat: build drift racing events api mvp"
```

---

## Handoff Notes

- The current directory was empty and not a git repository when planning started.
- The design document is `docs/plans/2026-05-22-drift-racing-db-mvp-design.md`.
- Formula Drift currently exposes schedule data in rendered HTML/Next payload under `/schedule`.
- Drift Masters currently exposes season rounds through the public Umbraco Delivery API used by its own `SeasonPage` client component.
- Keep raw source HTML out of the database.
- If source structure changes during implementation, preserve the source status API behavior instead of hiding the failure.
