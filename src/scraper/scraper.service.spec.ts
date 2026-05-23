import { DataSourceStatus, SyncRunStatus } from '@prisma/client';
import { fromDateOnlyString } from '../common/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { ParserStructureError } from './parsers/parser-errors';
import { ScraperService } from './scraper.service';
import { SourceFetcherService } from './source-fetcher.service';

describe('ScraperService', () => {
  const transactionMock = {
    dataSource: {
      update: jest.fn(),
    },
    event: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    syncRun: {
      update: jest.fn(),
    },
  };

  const prismaMock = {
    $transaction: jest.fn(),
    dataSource: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    event: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    syncRun: {
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const fetcherMock = {
    fetchEvents: jest.fn(),
  };

  const dataSource = {
    id: 'source-1',
    seriesId: 'series-1',
    sourceUrl: 'https://www.formulad.com/schedule',
    status: DataSourceStatus.STALE,
    lastSuccessfulSyncAt: null,
    lastAttemptAt: null,
    lastError: 'previous error',
    staleAfterHours: 48,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    series: {
      id: 'series-1',
      slug: 'formula-drift',
      name: 'Formula Drift',
      sourceUrl: 'https://www.formulad.com/schedule',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  };

  let service: ScraperService;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-05-23T12:34:56.000Z'));
    jest.clearAllMocks();

    service = new ScraperService(
      prismaMock as unknown as PrismaService,
      fetcherMock as unknown as SourceFetcherService,
    );

    prismaMock.dataSource.findMany.mockResolvedValue([dataSource]);
    prismaMock.syncRun.create.mockResolvedValue({ id: 'run-1' });
    prismaMock.$transaction.mockImplementation(
      async (callback: (tx: typeof transactionMock) => Promise<unknown>) =>
        callback(transactionMock),
    );
    transactionMock.event.upsert.mockResolvedValue({});
    transactionMock.event.updateMany.mockResolvedValue({ count: 0 });
    transactionMock.syncRun.update.mockResolvedValue({});
    transactionMock.dataSource.update.mockResolvedValue({});
    prismaMock.syncRun.update.mockResolvedValue({});
    prismaMock.dataSource.update.mockResolvedValue({});
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('successfully syncs and upserts parsed events', async () => {
    fetcherMock.fetchEvents.mockResolvedValue([
      {
        sourceKey: 'schedule-2026-round-1',
        title: 'Round 1',
        startsAt: '2026-04-04',
        endsAt: '2026-04-05',
        country: 'United States',
        city: 'Long Beach',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-1',
      },
      {
        sourceKey: 'schedule-2026-round-2',
        title: 'Round 2',
        startsAt: '2026-05-08',
        endsAt: '2026-05-09',
        country: 'United States',
        city: 'Atlanta',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-2',
      },
    ]);

    await expect(service.syncAll()).resolves.toEqual({
      total: 1,
      succeeded: 1,
      failed: 0,
      runs: [
        {
          dataSourceId: 'source-1',
          seriesSlug: 'formula-drift',
          sourceUrl: 'https://www.formulad.com/schedule',
          success: true,
          eventsFound: 2,
          eventsUpserted: 2,
          eventsDeactivated: 0,
        },
      ],
    });

    expect(prismaMock.dataSource.findMany).toHaveBeenCalledWith({
      include: { series: true },
      orderBy: [{ series: { name: 'asc' } }, { sourceUrl: 'asc' }],
    });
    expect(prismaMock.syncRun.create).toHaveBeenCalledWith({
      data: {
        dataSourceId: 'source-1',
        startedAt: new Date('2026-05-23T12:34:56.000Z'),
        status: SyncRunStatus.FAILED,
      },
    });
    expect(fetcherMock.fetchEvents).toHaveBeenCalledWith({
      seriesSlug: 'formula-drift',
      sourceUrl: 'https://www.formulad.com/schedule',
    });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionMock.event.upsert).toHaveBeenNthCalledWith(1, {
      where: {
        seriesId_sourceKey: {
          seriesId: 'series-1',
          sourceKey: 'schedule-2026-round-1',
        },
      },
      update: {
        title: 'Round 1',
        startsAt: fromDateOnlyString('2026-04-04'),
        endsAt: fromDateOnlyString('2026-04-05'),
        country: 'United States',
        city: 'Long Beach',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-1',
        isActive: true,
      },
      create: {
        seriesId: 'series-1',
        sourceKey: 'schedule-2026-round-1',
        title: 'Round 1',
        startsAt: fromDateOnlyString('2026-04-04'),
        endsAt: fromDateOnlyString('2026-04-05'),
        country: 'United States',
        city: 'Long Beach',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-1',
        isActive: true,
      },
    });
    expect(transactionMock.event.upsert).toHaveBeenCalledTimes(2);
    expect(prismaMock.event.upsert).not.toHaveBeenCalled();
    expect(transactionMock.syncRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: {
        status: SyncRunStatus.SUCCESS,
        finishedAt: new Date('2026-05-23T12:34:56.000Z'),
        eventsFound: 2,
        eventsUpserted: 2,
        eventsDeactivated: 0,
        errorMessage: null,
      },
    });
    expect(prismaMock.syncRun.update).not.toHaveBeenCalled();
  });

  it('sets previously active missing events inactive', async () => {
    fetcherMock.fetchEvents.mockResolvedValue([
      {
        sourceKey: 'schedule-2026-round-1',
        title: 'Round 1',
        startsAt: '2026-04-04',
        endsAt: '2026-04-05',
        country: 'United States',
        city: 'Long Beach',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-1',
      },
    ]);
    transactionMock.event.updateMany.mockResolvedValue({ count: 3 });

    await expect(service.syncAll()).resolves.toMatchObject({
      runs: [
        {
          eventsDeactivated: 3,
        },
      ],
    });

    expect(transactionMock.event.updateMany).toHaveBeenCalledWith({
      where: {
        seriesId: 'series-1',
        isActive: true,
        sourceKey: {
          notIn: ['schedule-2026-round-1'],
        },
      },
      data: { isActive: false },
    });
    expect(prismaMock.event.updateMany).not.toHaveBeenCalled();
  });

  it('clears lastError after a successful sync', async () => {
    fetcherMock.fetchEvents.mockResolvedValue([
      {
        sourceKey: 'schedule-2026-round-1',
        title: 'Round 1',
        startsAt: '2026-04-04',
        endsAt: '2026-04-05',
        country: 'United States',
        city: 'Long Beach',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-1',
      },
    ]);

    await service.syncAll();

    expect(transactionMock.dataSource.update).toHaveBeenCalledWith({
      where: { id: 'source-1' },
      data: {
        status: DataSourceStatus.HEALTHY,
        lastSuccessfulSyncAt: new Date('2026-05-23T12:34:56.000Z'),
        lastAttemptAt: new Date('2026-05-23T12:34:56.000Z'),
        lastError: null,
      },
    });
    expect(prismaMock.dataSource.update).not.toHaveBeenCalled();
  });

  it('does not deactivate events when parser sync fails', async () => {
    fetcherMock.fetchEvents.mockRejectedValue(
      new ParserStructureError('No Formula Drift schedule events found'),
    );

    await expect(service.syncAll()).resolves.toMatchObject({
      total: 1,
      succeeded: 0,
      failed: 1,
      runs: [
        {
          success: false,
          eventsFound: 0,
          eventsUpserted: 0,
          eventsDeactivated: 0,
          errorMessage: 'No Formula Drift schedule events found',
        },
      ],
    });

    expect(prismaMock.event.upsert).not.toHaveBeenCalled();
    expect(prismaMock.event.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('writes a failed SyncRun when parser sync fails', async () => {
    fetcherMock.fetchEvents.mockRejectedValue(
      new ParserStructureError('No Drift Masters rounds found'),
    );

    await service.syncAll();

    expect(prismaMock.syncRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: {
        status: SyncRunStatus.FAILED,
        finishedAt: new Date('2026-05-23T12:34:56.000Z'),
        errorMessage: 'No Drift Masters rounds found',
      },
    });
    expect(prismaMock.dataSource.update).toHaveBeenCalledWith({
      where: { id: 'source-1' },
      data: {
        status: DataSourceStatus.BROKEN,
        lastAttemptAt: new Date('2026-05-23T12:34:56.000Z'),
        lastError: 'No Drift Masters rounds found',
      },
    });
  });

  it('writes failed state outside the transaction when success persistence fails', async () => {
    fetcherMock.fetchEvents.mockResolvedValue([
      {
        sourceKey: 'schedule-2026-round-1',
        title: 'Round 1',
        startsAt: '2026-04-04',
        endsAt: '2026-04-05',
        country: 'United States',
        city: 'Long Beach',
        sourceUrl: 'https://www.formulad.com/schedule/2026/round-1',
      },
    ]);
    prismaMock.$transaction.mockRejectedValueOnce(
      new Error('deadlock while writing events'),
    );

    await expect(service.syncAll()).resolves.toMatchObject({
      total: 1,
      succeeded: 0,
      failed: 1,
      runs: [
        {
          success: false,
          eventsFound: 0,
          eventsUpserted: 0,
          eventsDeactivated: 0,
          errorMessage: 'deadlock while writing events',
        },
      ],
    });

    expect(prismaMock.syncRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: {
        status: SyncRunStatus.FAILED,
        finishedAt: new Date('2026-05-23T12:34:56.000Z'),
        errorMessage: 'deadlock while writing events',
      },
    });
    expect(prismaMock.dataSource.update).toHaveBeenCalledWith({
      where: { id: 'source-1' },
      data: {
        status: DataSourceStatus.STALE,
        lastAttemptAt: new Date('2026-05-23T12:34:56.000Z'),
        lastError: 'deadlock while writing events',
      },
    });
  });
});
