import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from './events.service';

describe('EventsService', () => {
  const prismaMock = {
    series: {
      findUnique: jest.fn(),
    },
    event: {
      findMany: jest.fn(),
    },
  };

  let service: EventsService;

  beforeEach(async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-05-23T12:34:56.000Z'));
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        EventsService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = moduleRef.get(EventsService);
    prismaMock.event.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns all events sorted by startsAt asc by default', async () => {
    await service.findEvents({});

    expect(prismaMock.series.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.event.findMany).toHaveBeenCalledWith({
      where: {},
      include: { series: true },
      orderBy: { startsAt: 'asc' },
    });
  });

  it('filters by series slug', async () => {
    prismaMock.series.findUnique.mockResolvedValue({ id: 'series-1' });

    await service.findEvents({ series: 'drift-masters' });

    expect(prismaMock.series.findUnique).toHaveBeenCalledWith({
      where: { slug: 'drift-masters' },
      select: { id: true },
    });
    expect(prismaMock.event.findMany).toHaveBeenCalledWith({
      where: { seriesId: 'series-1' },
      include: { series: true },
      orderBy: { startsAt: 'asc' },
    });
  });

  it('maps Prisma events with included series to API DTOs', async () => {
    prismaMock.event.findMany.mockResolvedValue([
      {
        id: 'event-1',
        seriesId: 'series-1',
        sourceKey: 'dmec-2026-r1',
        title: 'Round 1',
        startsAt: new Date('2026-05-08T00:00:00.000Z'),
        endsAt: new Date('2026-05-09T00:00:00.000Z'),
        country: 'Ireland',
        city: 'Mondello Park',
        sourceUrl: 'https://dm.gp/events/round-1',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        series: {
          id: 'series-1',
          slug: 'drift-masters',
          name: 'Drift Masters',
          sourceUrl: 'https://dm.gp',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        },
      },
    ]);

    await expect(service.findEvents({})).resolves.toEqual([
      {
        id: 'event-1',
        seriesSlug: 'drift-masters',
        seriesName: 'Drift Masters',
        title: 'Round 1',
        startsAt: '2026-05-08',
        endsAt: '2026-05-09',
        country: 'Ireland',
        city: 'Mondello Park',
        sourceUrl: 'https://dm.gp/events/round-1',
        isActive: true,
      },
    ]);
  });

  it('throws BadRequestException for unknown series', async () => {
    prismaMock.series.findUnique.mockResolvedValue(null);

    await expect(
      service.findEvents({ series: 'unknown' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prismaMock.event.findMany).not.toHaveBeenCalled();
  });

  it('filters upcoming events to active events starting today or later', async () => {
    await service.findEvents({ status: 'upcoming' });

    expect(prismaMock.event.findMany).toHaveBeenCalledWith({
      where: {
        isActive: true,
        startsAt: { gte: new Date('2026-05-23T00:00:00.000Z') },
      },
      include: { series: true },
      orderBy: { startsAt: 'asc' },
    });
  });

  it('filters past events to events starting before today', async () => {
    await service.findEvents({ status: 'past' });

    expect(prismaMock.event.findMany).toHaveBeenCalledWith({
      where: {
        startsAt: { lt: new Date('2026-05-23T00:00:00.000Z') },
      },
      include: { series: true },
      orderBy: { startsAt: 'asc' },
    });
  });
});
