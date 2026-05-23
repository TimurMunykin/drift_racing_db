import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SourceFetcherService, SourceFetchError } from './source-fetcher.service';

describe('SourceFetcherService', () => {
  const formulaFixturePath = join(
    __dirname,
    'parsers',
    '__fixtures__',
    'formula-drift-schedule.html',
  );
  const driftMastersSeasonFixturePath = join(
    __dirname,
    'parsers',
    '__fixtures__',
    'drift-masters-season.html',
  );
  const driftMastersRoundsFixturePath = join(
    __dirname,
    'parsers',
    '__fixtures__',
    'drift-masters-rounds.json',
  );
  const d1gpFixturePath = join(
    __dirname,
    'parsers',
    '__fixtures__',
    'd1gp-schedule.html',
  );
  const rdsGpFixturePath = join(
    __dirname,
    'parsers',
    '__fixtures__',
    'rds-gp-calendar.html',
  );
  const formulaHtml = readFileSync(formulaFixturePath, 'utf8');
  const driftMastersSeasonHtml = readFileSync(
    driftMastersSeasonFixturePath,
    'utf8',
  );
  const driftMastersRoundsJson = JSON.parse(
    readFileSync(driftMastersRoundsFixturePath, 'utf8'),
  ) as unknown;
  const d1gpHtml = readFileSync(d1gpFixturePath, 'utf8');
  const rdsGpHtml = readFileSync(rdsGpFixturePath, 'utf8');
  const originalFetch = globalThis.fetch;

  let fetchMock: jest.MockedFunction<typeof fetch>;
  let service: SourceFetcherService;

  beforeEach(() => {
    fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    globalThis.fetch = fetchMock;
    service = new SourceFetcherService();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('fetches Formula Drift events from the data source URL', async () => {
    fetchMock.mockResolvedValueOnce(textResponse(formulaHtml));

    await expect(
      service.fetchEvents({
        seriesSlug: 'formula-drift',
        sourceUrl: 'https://calendar.example/formula-drift',
      }),
    ).resolves.toHaveLength(2);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://calendar.example/formula-drift',
      expect.objectContaining({
        headers: {
          'User-Agent': 'drift-racing-db/0.1 (+public-api)',
        },
      }),
    );
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('fetches Drift Masters season HTML from the data source URL and rounds JSON from the discovered URL', async () => {
    fetchMock
      .mockResolvedValueOnce(textResponse(driftMastersSeasonHtml))
      .mockResolvedValueOnce(jsonResponse(driftMastersRoundsJson));

    await expect(
      service.fetchEvents({
        seriesSlug: 'drift-masters',
        sourceUrl: 'https://calendar.example/drift-masters-season',
      }),
    ).resolves.toHaveLength(2);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://calendar.example/drift-masters-season',
      expect.any(Object),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://dm.gp/umbraco/delivery/api/v2/content?fetch=descendants:de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26&filter=contentType:roundPage&sort=roundNumber:asc',
      expect.any(Object),
    );
  });

  it('fetches D1GP events from the data source URL', async () => {
    fetchMock.mockResolvedValueOnce(textResponse(d1gpHtml));

    await expect(
      service.fetchEvents({
        seriesSlug: 'd1gp',
        sourceUrl: 'https://calendar.example/d1gp',
      }),
    ).resolves.toHaveLength(5);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://calendar.example/d1gp',
      expect.any(Object),
    );
  });

  it('fetches RDS GP events from the data source URL', async () => {
    fetchMock.mockResolvedValueOnce(textResponse(rdsGpHtml));

    await expect(
      service.fetchEvents({
        seriesSlug: 'rds-gp',
        sourceUrl: 'https://calendar.example/rds-gp',
      }),
    ).resolves.toHaveLength(3);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://calendar.example/rds-gp',
      expect.any(Object),
    );
  });

  it('throws a fetch error for non-2xx responses', async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
      }),
    );

    await expect(
      service.fetchEvents({
        seriesSlug: 'formula-drift',
        sourceUrl: 'https://calendar.example/formula-drift',
      }),
    ).rejects.toThrow(
      'Failed to fetch https://calendar.example/formula-drift: HTTP 503 Service Unavailable',
    );
  });

  it('throws a fetch error for unsupported sources', async () => {
    await expect(
      service.fetchEvents({
        seriesSlug: 'unknown-series',
        sourceUrl: 'https://calendar.example/unknown',
      }),
    ).rejects.toThrow(SourceFetchError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('wraps text body read failures with URL context', async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        text: jest.fn().mockRejectedValue(new Error('stream aborted')),
      }),
    );

    await expect(
      service.fetchEvents({
        seriesSlug: 'formula-drift',
        sourceUrl: 'https://calendar.example/formula-drift',
      }),
    ).rejects.toThrow(
      'Failed to read response body from https://calendar.example/formula-drift: stream aborted',
    );
  });

  it('wraps JSON body parse failures with URL context', async () => {
    fetchMock
      .mockResolvedValueOnce(textResponse(driftMastersSeasonHtml))
      .mockResolvedValueOnce(
        response({
          json: jest.fn().mockRejectedValue(new SyntaxError('bad json')),
        }),
      );

    await expect(
      service.fetchEvents({
        seriesSlug: 'drift-masters',
        sourceUrl: 'https://calendar.example/drift-masters-season',
      }),
    ).rejects.toThrow(
      'Failed to parse JSON from https://dm.gp/umbraco/delivery/api/v2/content?fetch=descendants:de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26&filter=contentType:roundPage&sort=roundNumber:asc: bad json',
    );
  });
});

function textResponse(body: string): Response {
  return response({
    text: jest.fn().mockResolvedValue(body),
  });
}

function jsonResponse(body: unknown): Response {
  return response({
    json: jest.fn().mockResolvedValue(body),
  });
}

function response(overrides: Partial<Response>): Response {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    text: jest.fn(),
    json: jest.fn(),
    ...overrides,
  } as unknown as Response;
}
