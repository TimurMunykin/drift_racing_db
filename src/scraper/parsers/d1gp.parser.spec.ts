import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ParserStructureError } from './parser-errors';
import { parseD1GpSchedule } from './d1gp.parser';

describe('parseD1GpSchedule', () => {
  const fixturePath = join(__dirname, '__fixtures__', 'd1gp-schedule.html');
  const fixtureHtml = readFileSync(fixturePath, 'utf8');

  it('parses D1 Grand Prix schedule links and ignores D1 Lights', () => {
    expect(parseD1GpSchedule(fixtureHtml)).toEqual([
      {
        sourceKey: 'category-gp-2026-d1gp-gp26-kick-off-drift',
        title: 'D1GP Kick Off Drift',
        startsAt: '2026-01-10',
        endsAt: '2026-01-11',
        country: 'Japan',
        city: 'TBA',
        sourceUrl:
          'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-kick-off-drift/',
      },
      {
        sourceKey: 'category-gp-2026-d1gp-gp26-rd0-fuji',
        title: 'D1GP RD.ZERO Fuji',
        startsAt: '2026-04-19',
        endsAt: '2026-04-19',
        country: 'Japan',
        city: 'Oyama',
        sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-rd0-fuji/',
      },
      {
        sourceKey: 'category-gp-2026-d1gp-gp26-0102',
        title: 'D1GP RD.1&2 Aichi',
        startsAt: '2026-05-09',
        endsAt: '2026-05-10',
        country: 'Japan',
        city: 'Tokoname',
        sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-0102/',
      },
      {
        sourceKey: 'category-gp-2026-d1gp-gp26-0304',
        title: 'D1GP RD.3&4 Tsukuba',
        startsAt: '2026-06-27',
        endsAt: '2026-06-28',
        country: 'Japan',
        city: 'Shimotsuma',
        sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-0304/',
      },
      {
        sourceKey: 'category-gp-2026-d1gp-gp26-0910',
        title: 'D1GP RD.9&10 T.B.A',
        startsAt: '2026-11-14',
        endsAt: '2026-11-15',
        country: 'Japan',
        city: 'TBA',
        sourceUrl: 'https://d1gp.co.jp/category/gp/2026-d1gp/gp26-0910/',
      },
    ]);
  });

  it('deduplicates repeated schedule links', () => {
    const repeatedHtml = `${fixtureHtml}${fixtureHtml}`;

    expect(parseD1GpSchedule(repeatedHtml)).toHaveLength(5);
  });

  it('throws a parser structure error when no D1GP schedule links are found', () => {
    expect(() => parseD1GpSchedule('<main></main>')).toThrow(
      ParserStructureError,
    );
  });
});
