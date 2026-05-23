import { BadRequestException, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { DataSourcesService } from '../src/data-sources/data-sources.service';
import { EventResponseDto } from '../src/events/dto/event-response.dto';
import { EventsQueryDto, EventStatus } from '../src/events/dto/events-query.dto';
import { EventsService } from '../src/events/events.service';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { SeriesService } from '../src/series/series.service';

describe('AppController (e2e)', () => {
  let app: INestApplication;
  const prismaServiceMock = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const eventResponses: EventResponseDto[] = [
    {
      id: 'event-1',
      seriesSlug: 'formula-drift',
      seriesName: 'Formula Drift',
      title: 'Road Atlanta',
      startsAt: '2026-05-08',
      endsAt: '2026-05-09',
      country: 'United States',
      city: 'Braselton, GA',
      sourceUrl: 'https://www.formulad.com/schedule',
      isActive: true,
    },
    {
      id: 'event-2',
      seriesSlug: 'drift-masters',
      seriesName: 'Drift Masters',
      title: 'Mondello Park',
      startsAt: '2026-06-13',
      endsAt: '2026-06-14',
      country: 'Ireland',
      city: 'Kildare',
      sourceUrl: 'https://dm.gp/calendar',
      isActive: true,
    },
    {
      id: 'event-3',
      seriesSlug: 'd1gp',
      seriesName: 'D1GP',
      title: 'D1GP RD.3&4 Tsukuba',
      startsAt: '2026-06-27',
      endsAt: '2026-06-28',
      country: 'Japan',
      city: 'Shimotsuma',
      sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-0304/',
      isActive: true,
    },
    {
      id: 'event-4',
      seriesSlug: 'rds-gp',
      seriesName: 'RDS GP',
      title: 'RDS GP Stage 3: Nizhny Novgorod Ring',
      startsAt: '2026-06-13',
      endsAt: '2026-06-14',
      country: 'Russia',
      city: 'Nizhny Novgorod',
      sourceUrl:
        'https://rdsgp.com/calendar/#3-2026-06-13-nizhny-novgorod-ring',
      isActive: true,
    },
  ];

  beforeEach(async () => {
    const eventsServiceMock = {
      findEvents: jest.fn((query: EventsQueryDto) => {
        if (query.series === 'unknown') {
          throw new BadRequestException('Unknown series: unknown');
        }

        let events = eventResponses;

        if (query.series) {
          events = events.filter((event) => event.seriesSlug === query.series);
        }

        if (query.status === EventStatus.Upcoming) {
          events = events.filter((event) => event.startsAt >= '2026-05-23');
        }

        return Promise.resolve(events);
      }),
    };

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaServiceMock)
      .overrideProvider(SeriesService)
      .useValue({
        findAll: jest.fn().mockResolvedValue([
          {
            slug: 'formula-drift',
            name: 'Formula Drift',
            sourceUrl: 'https://www.formulad.com/schedule',
          },
          {
            slug: 'drift-masters',
            name: 'Drift Masters',
            sourceUrl: 'https://dm.gp/calendar',
          },
          {
            slug: 'd1gp',
            name: 'D1GP',
            sourceUrl: 'https://d1gp.co.jp/',
          },
          {
            slug: 'rds-gp',
            name: 'RDS GP',
            sourceUrl: 'https://rdsgp.com/calendar/',
          },
        ]),
      })
      .overrideProvider(DataSourcesService)
      .useValue({
        findAll: jest.fn().mockResolvedValue([
          {
            seriesSlug: 'formula-drift',
            sourceUrl: 'https://www.formulad.com/schedule',
            status: 'healthy',
            lastSuccessfulSyncAt: new Date('2026-05-23T10:00:00.000Z'),
            lastAttemptAt: new Date('2026-05-23T10:00:00.000Z'),
            lastError: null,
            staleAfterHours: 48,
          },
          {
            seriesSlug: 'd1gp',
            sourceUrl: 'https://d1gp.co.jp/',
            status: 'healthy',
            lastSuccessfulSyncAt: new Date('2026-05-23T10:00:00.000Z'),
            lastAttemptAt: new Date('2026-05-23T10:00:00.000Z'),
            lastError: null,
            staleAfterHours: 48,
          },
        ]),
      })
      .overrideProvider(EventsService)
      .useValue(eventsServiceMock)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns ok', async () => {
    const server = app.getHttpServer() as Server;

    await request(server)
      .get('/api/v1/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('GET /api/v1/series returns seeded-like series', async () => {
    const server = app.getHttpServer() as Server;

    await request(server)
      .get('/api/v1/series')
      .expect(200)
      .expect([
        {
          slug: 'formula-drift',
          name: 'Formula Drift',
          sourceUrl: 'https://www.formulad.com/schedule',
        },
        {
          slug: 'drift-masters',
          name: 'Drift Masters',
          sourceUrl: 'https://dm.gp/calendar',
        },
        {
          slug: 'd1gp',
          name: 'D1GP',
          sourceUrl: 'https://d1gp.co.jp/',
        },
        {
          slug: 'rds-gp',
          name: 'RDS GP',
          sourceUrl: 'https://rdsgp.com/calendar/',
        },
      ]);
  });

  it('GET /api/v1/data-sources returns source health fields', async () => {
    const server = app.getHttpServer() as Server;

    await request(server)
      .get('/api/v1/data-sources')
      .expect(200)
      .expect([
        {
          seriesSlug: 'formula-drift',
          sourceUrl: 'https://www.formulad.com/schedule',
          status: 'healthy',
          lastSuccessfulSyncAt: '2026-05-23T10:00:00.000Z',
          lastAttemptAt: '2026-05-23T10:00:00.000Z',
          lastError: null,
          staleAfterHours: 48,
        },
        {
          seriesSlug: 'd1gp',
          sourceUrl: 'https://d1gp.co.jp/',
          status: 'healthy',
          lastSuccessfulSyncAt: '2026-05-23T10:00:00.000Z',
          lastAttemptAt: '2026-05-23T10:00:00.000Z',
          lastError: null,
          staleAfterHours: 48,
        },
      ]);
  });

  it('GET /api/v1/events returns event fields with date-only dates', async () => {
    const server = app.getHttpServer() as Server;

    await request(server).get('/api/v1/events').expect(200).expect([
      {
        id: 'event-1',
        seriesSlug: 'formula-drift',
        seriesName: 'Formula Drift',
        title: 'Road Atlanta',
        startsAt: '2026-05-08',
        endsAt: '2026-05-09',
        country: 'United States',
        city: 'Braselton, GA',
        sourceUrl: 'https://www.formulad.com/schedule',
        isActive: true,
      },
      {
        id: 'event-2',
        seriesSlug: 'drift-masters',
        seriesName: 'Drift Masters',
        title: 'Mondello Park',
        startsAt: '2026-06-13',
        endsAt: '2026-06-14',
        country: 'Ireland',
        city: 'Kildare',
        sourceUrl: 'https://dm.gp/calendar',
        isActive: true,
      },
      {
        id: 'event-3',
        seriesSlug: 'd1gp',
        seriesName: 'D1GP',
        title: 'D1GP RD.3&4 Tsukuba',
        startsAt: '2026-06-27',
        endsAt: '2026-06-28',
        country: 'Japan',
        city: 'Shimotsuma',
        sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-0304/',
        isActive: true,
      },
      {
        id: 'event-4',
        seriesSlug: 'rds-gp',
        seriesName: 'RDS GP',
        title: 'RDS GP Stage 3: Nizhny Novgorod Ring',
        startsAt: '2026-06-13',
        endsAt: '2026-06-14',
        country: 'Russia',
        city: 'Nizhny Novgorod',
        sourceUrl:
          'https://rdsgp.com/calendar/#3-2026-06-13-nizhny-novgorod-ring',
        isActive: true,
      },
    ]);
  });

  it('GET /api/v1/events?series=formula-drift filters events', async () => {
    const server = app.getHttpServer() as Server;

    await request(server)
      .get('/api/v1/events?series=formula-drift')
      .expect(200)
      .expect([
        {
          id: 'event-1',
          seriesSlug: 'formula-drift',
          seriesName: 'Formula Drift',
          title: 'Road Atlanta',
          startsAt: '2026-05-08',
          endsAt: '2026-05-09',
          country: 'United States',
          city: 'Braselton, GA',
          sourceUrl: 'https://www.formulad.com/schedule',
          isActive: true,
        },
      ]);
  });

  it('GET /api/v1/events?series=unknown returns 400', async () => {
    const server = app.getHttpServer() as Server;

    await request(server).get('/api/v1/events?series=unknown').expect(400);
  });

  it('GET /api/v1/events/upcoming returns upcoming events', async () => {
    const server = app.getHttpServer() as Server;

    await request(server)
      .get('/api/v1/events/upcoming')
      .expect(200)
      .expect([
        {
          id: 'event-2',
          seriesSlug: 'drift-masters',
          seriesName: 'Drift Masters',
          title: 'Mondello Park',
          startsAt: '2026-06-13',
          endsAt: '2026-06-14',
          country: 'Ireland',
          city: 'Kildare',
          sourceUrl: 'https://dm.gp/calendar',
          isActive: true,
        },
        {
          id: 'event-3',
          seriesSlug: 'd1gp',
          seriesName: 'D1GP',
          title: 'D1GP RD.3&4 Tsukuba',
          startsAt: '2026-06-27',
          endsAt: '2026-06-28',
          country: 'Japan',
          city: 'Shimotsuma',
          sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-0304/',
          isActive: true,
        },
        {
          id: 'event-4',
          seriesSlug: 'rds-gp',
          seriesName: 'RDS GP',
          title: 'RDS GP Stage 3: Nizhny Novgorod Ring',
          startsAt: '2026-06-13',
          endsAt: '2026-06-14',
          country: 'Russia',
          city: 'Nizhny Novgorod',
          sourceUrl:
            'https://rdsgp.com/calendar/#3-2026-06-13-nizhny-novgorod-ring',
          isActive: true,
        },
      ]);
  });
});
