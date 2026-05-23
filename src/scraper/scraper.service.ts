import { Inject, Injectable } from '@nestjs/common';
import { DataSourceStatus, Prisma, SyncRunStatus } from '@prisma/client';
import { fromDateOnlyString } from '../common/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { ParserStructureError } from './parsers/parser-errors';
import { SourceEvent } from './source-event';
import { SourceFetcherService } from './source-fetcher.service';

const MAX_ERROR_MESSAGE_LENGTH = 500;

type DataSourceWithSeries = Prisma.DataSourceGetPayload<{
  include: { series: true };
}>;

export interface DataSourceSyncResult {
  dataSourceId: string;
  seriesSlug: string;
  sourceUrl: string;
  success: boolean;
  eventsFound: number;
  eventsUpserted: number;
  eventsDeactivated: number;
  errorMessage?: string;
}

export interface SyncAllResult {
  total: number;
  succeeded: number;
  failed: number;
  runs: DataSourceSyncResult[];
}

@Injectable()
export class ScraperService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(SourceFetcherService)
    private readonly sourceFetcher: SourceFetcherService,
  ) {}

  async syncAll(): Promise<SyncAllResult> {
    const dataSources = await this.prisma.dataSource.findMany({
      include: { series: true },
      orderBy: [{ series: { name: 'asc' } }, { sourceUrl: 'asc' }],
    });
    const runs: DataSourceSyncResult[] = [];

    for (const dataSource of dataSources) {
      runs.push(await this.syncDataSource(dataSource));
    }

    const succeeded = runs.filter((run) => run.success).length;

    return {
      total: runs.length,
      succeeded,
      failed: runs.length - succeeded,
      runs,
    };
  }

  private async syncDataSource(
    dataSource: DataSourceWithSeries,
  ): Promise<DataSourceSyncResult> {
    const startedAt = new Date();
    const syncRun = await this.prisma.syncRun.create({
      data: {
        dataSourceId: dataSource.id,
        startedAt,
        status: SyncRunStatus.FAILED,
      },
    });

    try {
      const events = await this.sourceFetcher.fetchEvents({
        seriesSlug: dataSource.series.slug,
        sourceUrl: dataSource.sourceUrl,
      });

      if (events.length === 0) {
        throw new ParserStructureError(
          `No events returned for ${dataSource.series.slug}`,
        );
      }

      const transactionResult = await this.prisma.$transaction(async (tx) => {
        for (const event of events) {
          await this.upsertEvent(tx, dataSource.seriesId, event);
        }

        const sourceKeys = uniqueSourceKeys(events);
        const deactivateResult = await tx.event.updateMany({
          where: {
            seriesId: dataSource.seriesId,
            isActive: true,
            sourceKey: {
              notIn: sourceKeys,
            },
          },
          data: { isActive: false },
        });
        const finishedAt = new Date();

        await tx.syncRun.update({
          where: { id: syncRun.id },
          data: {
            status: SyncRunStatus.SUCCESS,
            finishedAt,
            eventsFound: events.length,
            eventsUpserted: events.length,
            eventsDeactivated: deactivateResult.count,
            errorMessage: null,
          },
        });
        await tx.dataSource.update({
          where: { id: dataSource.id },
          data: {
            status: DataSourceStatus.HEALTHY,
            lastSuccessfulSyncAt: finishedAt,
            lastAttemptAt: finishedAt,
            lastError: null,
          },
        });

        return {
          eventsDeactivated: deactivateResult.count,
        };
      });

      return {
        dataSourceId: dataSource.id,
        seriesSlug: dataSource.series.slug,
        sourceUrl: dataSource.sourceUrl,
        success: true,
        eventsFound: events.length,
        eventsUpserted: events.length,
        eventsDeactivated: transactionResult.eventsDeactivated,
      };
    } catch (error) {
      const finishedAt = new Date();
      const errorMessage = toShortErrorMessage(error);

      await this.prisma.syncRun.update({
        where: { id: syncRun.id },
        data: {
          status: SyncRunStatus.FAILED,
          finishedAt,
          errorMessage,
        },
      });
      await this.prisma.dataSource.update({
        where: { id: dataSource.id },
        data: {
          status:
            error instanceof ParserStructureError
              ? DataSourceStatus.BROKEN
              : DataSourceStatus.STALE,
          lastAttemptAt: finishedAt,
          lastError: errorMessage,
        },
      });

      return {
        dataSourceId: dataSource.id,
        seriesSlug: dataSource.series.slug,
        sourceUrl: dataSource.sourceUrl,
        success: false,
        eventsFound: 0,
        eventsUpserted: 0,
        eventsDeactivated: 0,
        errorMessage,
      };
    }
  }

  private async upsertEvent(
    tx: Prisma.TransactionClient,
    seriesId: string,
    event: SourceEvent,
  ): Promise<void> {
    const eventData = {
      title: event.title,
      startsAt: fromDateOnlyString(event.startsAt),
      endsAt: fromDateOnlyString(event.endsAt),
      country: event.country,
      city: event.city,
      sourceUrl: event.sourceUrl,
      isActive: true,
    };

    await tx.event.upsert({
      where: {
        seriesId_sourceKey: {
          seriesId,
          sourceKey: event.sourceKey,
        },
      },
      update: eventData,
      create: {
        seriesId,
        sourceKey: event.sourceKey,
        ...eventData,
      },
    });
  }
}

function uniqueSourceKeys(events: SourceEvent[]): string[] {
  return Array.from(new Set(events.map((event) => event.sourceKey)));
}

function toShortErrorMessage(error: unknown): string {
  const message =
    error instanceof Error ? error.message : `Unknown sync error: ${String(error)}`;
  const trimmedMessage = message.trim();

  if (!trimmedMessage) {
    return 'Unknown sync error';
  }

  if (trimmedMessage.length <= MAX_ERROR_MESSAGE_LENGTH) {
    return trimmedMessage;
  }

  return trimmedMessage.slice(0, MAX_ERROR_MESSAGE_LENGTH - 1).trimEnd();
}
