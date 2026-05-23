import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ParserStructureError } from './parser-errors';
import {
  buildDriftMastersRoundsUrl,
  extractDriftMastersSeasonId,
  parseDriftMastersRounds,
} from './drift-masters.parser';

describe('Drift Masters parser', () => {
  const seasonFixturePath = join(
    __dirname,
    '__fixtures__',
    'drift-masters-season.html',
  );
  const roundsFixturePath = join(
    __dirname,
    '__fixtures__',
    'drift-masters-rounds.json',
  );
  const seasonHtml = readFileSync(seasonFixturePath, 'utf8');
  const roundsJson = JSON.parse(readFileSync(roundsFixturePath, 'utf8')) as unknown;

  it('extracts the Drift Masters season content id from the SeasonPage island', () => {
    expect(extractDriftMastersSeasonId(seasonHtml)).toBe(
      'de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26',
    );
  });

  it('builds the Drift Masters rounds Delivery API URL', () => {
    expect(
      buildDriftMastersRoundsUrl('de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26'),
    ).toBe(
      'https://dm.gp/umbraco/delivery/api/v2/content?fetch=descendants:de78e5bb-ebc3-4d79-abdf-fdcf4fd99c26&filter=contentType:roundPage&sort=roundNumber:asc',
    );
  });

  it('parses Drift Masters rounds into source events', () => {
    expect(parseDriftMastersRounds(roundsJson)).toEqual([
      {
        sourceKey: 'calendar-round-1-ferropolis',
        title: 'Round 1: Ferropolis',
        startsAt: '2026-05-08',
        endsAt: '2026-05-09',
        city: 'Grafenhainichen',
        country: 'Italy',
        sourceUrl: 'https://dm.gp/calendar/round-1-ferropolis/',
      },
      {
        sourceKey: 'calendar-round-2-riga',
        title: 'Round 2: Bikernieki Circuit',
        startsAt: '2026-07-31',
        endsAt: '2026-08-01',
        city: 'Riga',
        country: 'Poland',
        sourceUrl: 'https://dm.gp/calendar/round-2-riga/',
      },
    ]);
  });

  it('maps supported ISO3 country codes while parsing rounds', () => {
    expect(
      parseDriftMastersRounds({
        items: [
          {
            route: { path: '/calendar/round-3-spain/' },
            properties: {
              roundNumber: 3,
              roundNameLabel: 'Round',
              startDate: '2026-09-18',
              endDate: '2026-09-19',
              circuit: [
                {
                  properties: {
                    circuitName: 'Circuit Ricardo Tormo',
                    city: 'Valencia',
                    countryCode: 'ESP',
                  },
                },
              ],
            },
          },
        ],
      }),
    ).toEqual([
      {
        sourceKey: 'calendar-round-3-spain',
        title: 'Round 3: Circuit Ricardo Tormo',
        startsAt: '2026-09-18',
        endsAt: '2026-09-19',
        city: 'Valencia',
        country: 'Spain',
        sourceUrl: 'https://dm.gp/calendar/round-3-spain/',
      },
    ]);
  });

  it('throws a parser structure error when rounds items are empty', () => {
    expect(() => parseDriftMastersRounds({ items: [] })).toThrow(
      ParserStructureError,
    );
  });

  it('throws a parser structure error when the season id is missing', () => {
    expect(() =>
      extractDriftMastersSeasonId(
        '<astro-island component-url="/_astro/SeasonPage.m4l2mNAz.js" props="{&quot;content&quot;:[0,{}]}"></astro-island>',
      ),
    ).toThrow(ParserStructureError);
  });

  it('throws a parser structure error when SeasonPage props JSON is invalid', () => {
    expect(() =>
      extractDriftMastersSeasonId(
        '<astro-island component-url="/_astro/SeasonPage.m4l2mNAz.js" props="{bad json}"></astro-island>',
      ),
    ).toThrow(ParserStructureError);
  });

  it('throws a parser structure error when a required round field is missing', () => {
    expect(() =>
      parseDriftMastersRounds({
        items: [
          {
            route: {},
            properties: {},
          },
        ],
      }),
    ).toThrow(ParserStructureError);
  });

  it('throws a parser structure error when circuit array is empty', () => {
    expect(() =>
      parseDriftMastersRounds({
        items: [
          {
            route: { path: '/calendar/empty-circuit/' },
            properties: {
              roundNumber: 1,
              startDate: '2026-05-08',
              endDate: '2026-05-09',
              circuit: [],
            },
          },
        ],
      }),
    ).toThrow(ParserStructureError);
  });

  it('throws a parser structure error for an invalid date-only value', () => {
    expect(() =>
      parseDriftMastersRounds({
        items: [
          {
            route: { path: '/calendar/bad-date/' },
            properties: {
              roundNumber: 1,
              roundNameLabel: 'Round',
              startDate: '2026-02-30T00:00:00Z',
              endDate: '2026-03-01T00:00:00Z',
              circuit: [
                {
                  properties: {
                    circuitName: 'Bad Date Circuit',
                    city: 'Poznan',
                    countryCode: 'PL',
                  },
                },
              ],
            },
          },
        ],
      }),
    ).toThrow(ParserStructureError);
  });

  it('throws a parser structure error for a date with a garbage suffix', () => {
    expect(() =>
      parseDriftMastersRounds({
        items: [
          {
            route: { path: '/calendar/bad-date-suffix/' },
            properties: {
              roundNumber: 1,
              startDate: '2026-05-08garbage',
              endDate: '2026-05-09',
              circuit: [
                {
                  properties: {
                    circuitName: 'Bad Date Circuit',
                    city: 'Poznan',
                    countryCode: 'PL',
                  },
                },
              ],
            },
          },
        ],
      }),
    ).toThrow(ParserStructureError);
  });

  it.each(['https://evil.example/calendar/round-1/', '//evil.example/round-1/'])(
    'throws a parser structure error for external route path %s',
    (routePath) => {
      expect(() =>
        parseDriftMastersRounds({
          items: [
            {
              route: { path: routePath },
              properties: {
                roundNumber: 1,
                startDate: '2026-05-08',
                endDate: '2026-05-09',
                circuit: [
                  {
                    properties: {
                      circuitName: 'External Circuit',
                      city: 'Poznan',
                      countryCode: 'PL',
                    },
                  },
                ],
              },
            },
          ],
        }),
      ).toThrow(ParserStructureError);
    },
  );
});
