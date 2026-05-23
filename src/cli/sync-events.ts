import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ScraperService, SyncAllResult } from '../scraper/scraper.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const scraperService = app.get(ScraperService);
    const result = await scraperService.syncAll();

    logSummary(result);

    if (result.failed > 0) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(formatError(error));
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

function logSummary(result: SyncAllResult): void {
  console.log(
    `sync-events: ${result.succeeded}/${result.total} data sources succeeded`,
  );

  for (const run of result.runs) {
    if (run.success) {
      console.log(
        `- ${run.seriesSlug}: ok, found=${run.eventsFound}, upserted=${run.eventsUpserted}, deactivated=${run.eventsDeactivated}`,
      );
      continue;
    }

    console.log(
      `- ${run.seriesSlug}: failed, error=${run.errorMessage ?? 'Unknown sync error'}`,
    );
  }
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }

  return String(error);
}

void main();
