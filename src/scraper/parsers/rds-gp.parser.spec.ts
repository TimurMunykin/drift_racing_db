import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ParserStructureError } from './parser-errors';
import { parseRdsGpCalendar } from './rds-gp.parser';

describe('parseRdsGpCalendar', () => {
  const fixturePath = join(__dirname, '__fixtures__', 'rds-gp-calendar.html');
  const fixtureHtml = readFileSync(fixturePath, 'utf8');

  it('parses RDS GP calendar cards and sidebar items', () => {
    expect(parseRdsGpCalendar(fixtureHtml)).toEqual([
      {
        sourceKey: '2-2026-05-23-igora-drive',
        title: 'RDS GP Stage 2: Igora Drive',
        startsAt: '2026-05-23',
        endsAt: '2026-05-24',
        country: 'Russia',
        city: 'Saint Petersburg',
        sourceUrl: 'https://rdsgp.com/calendar/#2-2026-05-23-igora-drive',
      },
      {
        sourceKey: '3-2026-06-13-nizhny-novgorod-ring',
        title: 'RDS GP Stage 3: Nizhny Novgorod Ring',
        startsAt: '2026-06-13',
        endsAt: '2026-06-14',
        country: 'Russia',
        city: 'Nizhny Novgorod',
        sourceUrl:
          'https://rdsgp.com/calendar/#3-2026-06-13-nizhny-novgorod-ring',
      },
      {
        sourceKey: '4-2026-07-11-adm-raceway',
        title: 'RDS GP Stage 4: ADM Raceway',
        startsAt: '2026-07-11',
        endsAt: '2026-07-12',
        country: 'Russia',
        city: 'Moscow',
        sourceUrl: 'https://rdsgp.com/calendar/#4-2026-07-11-adm-raceway',
      },
    ]);
  });

  it('throws a parser structure error when no RDS GP calendar items are found', () => {
    expect(() => parseRdsGpCalendar('<main></main>')).toThrow(
      ParserStructureError,
    );
  });
});
