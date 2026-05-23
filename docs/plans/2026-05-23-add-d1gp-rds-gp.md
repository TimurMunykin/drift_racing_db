# Add D1GP And RDS GP Sources Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add D1GP and RDS GP as first post-MVP event calendar sources.

**Architecture:** Keep the existing monolith and schema. Add parser modules that produce `SourceEvent[]`, route them through `SourceFetcherService`, and seed two new `Series`/`DataSource` records. Parser structure failures must keep using `ParserStructureError` so source health reports `broken` without deactivating old events.

**Tech Stack:** TypeScript, NestJS, Prisma, Cheerio, Jest, Docker Compose.

---

### Task 1: Add D1GP Parser

**Files:**
- Create: `src/scraper/parsers/d1gp.parser.ts`
- Create: `src/scraper/parsers/d1gp.parser.spec.ts`
- Create: `src/scraper/parsers/__fixtures__/d1gp-schedule.html`

Steps:
1. Build a minimal fixture from the official D1 page shape.
2. Test that only D1 Grand Prix entries are parsed, not D1 Lights.
3. Map Japanese venues/cities for known 2026 D1GP entries.
4. Throw `ParserStructureError` when no D1GP entries are found.
5. Verify with `docker compose run --rm api pnpm test -- d1gp.parser.spec.ts --runInBand`.

### Task 2: Add RDS GP Parser

**Files:**
- Create: `src/scraper/parsers/rds-gp.parser.ts`
- Create: `src/scraper/parsers/rds-gp.parser.spec.ts`
- Create: `src/scraper/parsers/__fixtures__/rds-gp-calendar.html`

Steps:
1. Build a minimal fixture from the official RDS GP calendar page.
2. Test explicit date ranges like `с 13.06.2026 по 14.06.2026`.
3. Parse event title, city, circuit, startsAt, endsAt, sourceUrl.
4. Throw `ParserStructureError` when no RDS GP entries are found.
5. Verify with `docker compose run --rm api pnpm test -- rds-gp.parser.spec.ts --runInBand`.

### Task 3: Wire New Sources

**Files:**
- Modify: `prisma/seed.ts`
- Modify: `src/scraper/source-fetcher.service.ts`
- Modify: `src/scraper/source-fetcher.service.spec.ts`
- Modify: `README.md`
- Modify: `test/app.e2e-spec.ts` if mocks need new source examples.

Steps:
1. Add `d1gp` and `rds-gp` seeds with official source URLs.
2. Route the two new slugs in `SourceFetcherService`.
3. Add fetcher unit coverage for both sources.
4. Update README source list and example filters.
5. Run parser/fetcher/unit/e2e/build checks in Docker.

### Task 4: Live Smoke And Publish

Steps:
1. Run migrations/seed in Docker.
2. Run `docker compose run --rm api pnpm sync:events`.
3. Confirm D1GP/RDS GP either sync successfully or report actionable source errors.
4. If checks pass, commit and push to the current PR branch.
