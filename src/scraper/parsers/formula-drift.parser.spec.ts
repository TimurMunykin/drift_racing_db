import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ParserStructureError } from './parser-errors';
import { parseFormulaDriftSchedule } from './formula-drift.parser';

describe('parseFormulaDriftSchedule', () => {
  const fixturePath = join(
    __dirname,
    '__fixtures__',
    'formula-drift-schedule.html',
  );
  const fixtureHtml = readFileSync(fixturePath, 'utf8');

  it('parses Formula Drift schedule events from the current page structure', () => {
    const events = parseFormulaDriftSchedule(fixtureHtml);

    expect(events[0]).toEqual({
      sourceKey: 'schedule-2026-orlando',
      title: 'BATTLE AT THE SPRINGS',
      startsAt: '2026-05-29',
      endsAt: '2026-05-30',
      city: 'Orlando',
      country: 'USA',
      sourceUrl: 'https://www.formulad.com/schedule/2026/orlando',
    });
    expect(events).toHaveLength(2);
  });

  it('parses end dates that roll over into the next month', () => {
    const events = parseFormulaDriftSchedule(fixtureHtml);

    expect(events[1]).toMatchObject({
      sourceKey: 'schedule-2026-indianapolis',
      startsAt: '2026-07-30',
      endsAt: '2026-08-01',
      city: 'Indianapolis',
      country: 'USA',
    });
  });

  it('falls back to the second heading when aria-label has no event title', () => {
    const html = `
      <article>
        <a href="/schedule/2026/seattle" aria-label="View details"></a>
        <h3>SEATTLE, WASHINGTON, USA</h3>
        <h4>THE GAUNTLET</h4>
        <time dateTime="2026-08-07">AUG 07 - AUG 08</time>
      </article>
    `;

    expect(parseFormulaDriftSchedule(html)[0]).toMatchObject({
      sourceKey: 'schedule-2026-seattle',
      title: 'THE GAUNTLET',
    });
  });

  it('emits one event from a live-like article with repeated links and nested time', () => {
    const html = `
      <article>
        <a href="/schedule/2026/st-louis" aria-label="View details"></a>
        <div>
          <a href="/schedule/2026/st-louis">Event details</a>
          <h3>ST. LOUIS, MISSOURI, USA</h3>
          <h4>CROSSROADS</h4>
          <p>
            <span>
              <time dateTime="2026-09-24">SEP 24 - 26</time>
            </span>
          </p>
        </div>
        <a href="/schedule/2026/st-louis">Tickets</a>
      </article>
    `;

    expect(parseFormulaDriftSchedule(html)).toEqual([
      {
        sourceKey: 'schedule-2026-st-louis',
        title: 'CROSSROADS',
        startsAt: '2026-09-24',
        endsAt: '2026-09-26',
        city: 'St. Louis',
        country: 'USA',
        sourceUrl: 'https://www.formulad.com/schedule/2026/st-louis',
      },
    ]);
  });

  it('parses same-month shorthand end dates', () => {
    const html = `
      <article>
        <a href="/schedule/2026/irwindale" aria-label="View details for TITLE FIGHT"></a>
        <h3>IRWINDALE, CALIFORNIA, USA</h3>
        <time dateTime="2026-09-24">SEP 24 - 26</time>
      </article>
    `;

    expect(parseFormulaDriftSchedule(html)[0]).toMatchObject({
      startsAt: '2026-09-24',
      endsAt: '2026-09-26',
    });
  });

  it('parses end dates that roll over into the next year', () => {
    const html = `
      <article>
        <a href="/schedule/2026/year-end" aria-label="View details for FINAL BOUT"></a>
        <h3>LONG BEACH, CALIFORNIA, USA</h3>
        <time dateTime="2026-12-31">DEC 31 - JAN 02</time>
      </article>
    `;

    expect(parseFormulaDriftSchedule(html)[0]).toMatchObject({
      startsAt: '2026-12-31',
      endsAt: '2027-01-02',
    });
  });

  it('throws a parser structure error for an invalid datetime value', () => {
    const html = `
      <article>
        <a href="/schedule/2026/bad-date" aria-label="View details for BAD DATE"></a>
        <h3>ORLANDO, FLORIDA, USA</h3>
        <time dateTime="2026-02-30">FEB 30 - MAR 01</time>
      </article>
    `;

    expect(() => parseFormulaDriftSchedule(html)).toThrow(
      ParserStructureError,
    );
  });

  it('throws a parser structure error for an invalid end date', () => {
    const html = `
      <article>
        <a href="/schedule/2026/bad-end" aria-label="View details for BAD END"></a>
        <h3>ORLANDO, FLORIDA, USA</h3>
        <time dateTime="2026-04-30">APR 30 - APR 31</time>
      </article>
    `;

    expect(() => parseFormulaDriftSchedule(html)).toThrow(
      ParserStructureError,
    );
  });

  it('throws a parser structure error when the event title is missing', () => {
    const html = `
      <article>
        <a href="/schedule/2026/missing-title" aria-label="View details"></a>
        <h3>ORLANDO, FLORIDA, USA</h3>
        <time dateTime="2026-05-29">MAY 29 - MAY 30</time>
      </article>
    `;

    expect(() => parseFormulaDriftSchedule(html)).toThrow(
      ParserStructureError,
    );
  });

  it('throws a parser structure error when the location is missing', () => {
    const html = `
      <article>
        <a href="/schedule/2026/missing-location" aria-label="View details for NO LOCATION"></a>
        <time dateTime="2026-05-29">MAY 29 - MAY 30</time>
      </article>
    `;

    expect(() => parseFormulaDriftSchedule(html)).toThrow(
      ParserStructureError,
    );
  });

  it('throws a parser structure error when no schedule events are found', () => {
    expect(() => parseFormulaDriftSchedule('<main></main>')).toThrow(
      ParserStructureError,
    );
  });
});
