import * as cheerio from 'cheerio';
import { fromDateOnlyString, toDateOnlyString } from '../../common/date-only';
import { normalizeSourceKey } from '../../common/slug';
import { SourceEvent } from '../source-event';
import { ParserStructureError } from './parser-errors';

const RDS_GP_CALENDAR_URL = 'https://rdsgp.com/calendar/';
const RDS_GP_DEFAULT_YEAR = 2026;

const MONTHS: Record<string, number> = {
  января: 1,
  февраля: 2,
  марта: 3,
  апреля: 4,
  мая: 5,
  июня: 6,
  июля: 7,
  августа: 8,
  сентября: 9,
  октября: 10,
  ноября: 11,
  декабря: 12,
};

const CITIES: Record<string, string> = {
  'Нижний Новгород': 'Nizhny Novgorod',
  Москва: 'Moscow',
  Красноярск: 'Krasnoyarsk',
  'Санкт-Петербург': 'Saint Petersburg',
};

const CIRCUITS: Record<string, string> = {
  'НИЖЕГОРОДСКОЕ КОЛЬЦО': 'Nizhny Novgorod Ring',
  'ADM RACEWAY': 'ADM Raceway',
  'КРАСНОЕ КОЛЬЦО': 'Krasnoe Koltso',
  'MOSCOW RACEWAY': 'Moscow Raceway',
  'ИГОРА-ДРАЙВ': 'Igora Drive',
};

interface RdsGpCandidate {
  heading: string;
  explicitDateRange?: string;
}

interface RdsGpEventParts {
  stageNumber: string;
  city: string;
  circuit: string;
  startsAt: string;
  endsAt: string;
}

export function parseRdsGpCalendar(html: string): SourceEvent[] {
  const $ = cheerio.load(html);
  const eventsBySourceKey = new Map<string, SourceEvent>();

  $('.well.well-sm').each((_, element) => {
    addCandidate(
      eventsBySourceKey,
      parseCandidate({
        heading: headingWithBreaks($(element).find('h4').first()),
        explicitDateRange: $(element).find('p').first().text(),
      }),
    );
  });

  $('.b_schedule ._item ._title').each((_, element) => {
    addCandidate(
      eventsBySourceKey,
      parseCandidate({
        heading: headingWithBreaks($(element)),
      }),
    );
  });

  const events = Array.from(eventsBySourceKey.values()).sort((left, right) =>
    left.startsAt.localeCompare(right.startsAt),
  );

  if (events.length === 0) {
    throw new ParserStructureError('No RDS GP calendar events found');
  }

  return events;
}

function addCandidate(
  eventsBySourceKey: Map<string, SourceEvent>,
  event: SourceEvent,
): void {
  if (!eventsBySourceKey.has(event.sourceKey)) {
    eventsBySourceKey.set(event.sourceKey, event);
  }
}

function parseCandidate(candidate: RdsGpCandidate): SourceEvent {
  const parts = parseEventParts(candidate);
  const sourceKey = normalizeSourceKey([
    `${parts.stageNumber} ${parts.startsAt} ${parts.circuit}`,
  ]);

  return {
    sourceKey,
    title: `RDS GP Stage ${parts.stageNumber}: ${parts.circuit}`,
    startsAt: parts.startsAt,
    endsAt: parts.endsAt,
    country: 'Russia',
    city: parts.city,
    sourceUrl: `${RDS_GP_CALENDAR_URL}#${sourceKey}`,
  };
}

function parseEventParts(candidate: RdsGpCandidate): RdsGpEventParts {
  const lines = candidate.heading
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const [stageLine, venueLine] = lines;

  if (!stageLine || !venueLine) {
    throw new ParserStructureError(
      `Invalid RDS GP calendar item: ${candidate.heading}`,
    );
  }

  const stageMatch = /^(?<stage>\d+)\s+этап\s*\/\s*(?<city>.+)$/i.exec(
    stageLine,
  );
  const venueMatch = /^(?<date>.+?)\s*\/\s*(?<circuit>.+)$/i.exec(venueLine);

  if (!stageMatch?.groups || !venueMatch?.groups) {
    throw new ParserStructureError(
      `Invalid RDS GP calendar item: ${candidate.heading}`,
    );
  }

  const dateRange = candidate.explicitDateRange
    ? parseExplicitDateRange(candidate.explicitDateRange)
    : parseShortDateRange(venueMatch.groups.date);
  const circuit = normalizeCircuit(venueMatch.groups.circuit);

  return {
    stageNumber: stageMatch.groups.stage,
    city: normalizeCity(stageMatch.groups.city),
    circuit,
    startsAt: dateRange.startsAt,
    endsAt: dateRange.endsAt,
  };
}

function parseExplicitDateRange(value: string): {
  startsAt: string;
  endsAt: string;
} {
  const match =
    /с\s*(?<startDay>\d{2})\.(?<startMonth>\d{2})\.(?<startYear>\d{4})\s*по\s*(?<endDay>\d{2})\.(?<endMonth>\d{2})\.(?<endYear>\d{4})/i.exec(
      value,
    );

  if (!match?.groups) {
    throw new ParserStructureError(`Invalid RDS GP date range: ${value}`);
  }

  return {
    startsAt: buildDateOnly(
      Number(match.groups.startYear),
      Number(match.groups.startMonth),
      Number(match.groups.startDay),
      value,
    ),
    endsAt: buildDateOnly(
      Number(match.groups.endYear),
      Number(match.groups.endMonth),
      Number(match.groups.endDay),
      value,
    ),
  };
}

function parseShortDateRange(value: string): { startsAt: string; endsAt: string } {
  const match =
    /(?<startDay>\d{1,2})(?:-(?<endDay>\d{1,2}))?\s+(?<month>[а-яё]+)/i.exec(
      value,
    );

  if (!match?.groups) {
    throw new ParserStructureError(`Invalid RDS GP short date range: ${value}`);
  }

  const month = MONTHS[match.groups.month.toLowerCase()];

  if (!month) {
    throw new ParserStructureError(
      `Unknown RDS GP month: ${match.groups.month}`,
    );
  }

  const startDay = Number(match.groups.startDay);
  const endDay = Number(match.groups.endDay ?? match.groups.startDay);

  return {
    startsAt: buildDateOnly(RDS_GP_DEFAULT_YEAR, month, startDay, value),
    endsAt: buildDateOnly(RDS_GP_DEFAULT_YEAR, month, endDay, value),
  };
}

function buildDateOnly(
  year: number,
  month: number,
  day: number,
  source: string,
): string {
  try {
    const value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    return toDateOnlyString(fromDateOnlyString(value));
  } catch (error) {
    if (error instanceof RangeError) {
      throw new ParserStructureError(`Invalid RDS GP date: ${source}`);
    }

    throw error;
  }
}

function normalizeCity(value: string): string {
  const trimmedValue = value.trim();

  return CITIES[trimmedValue] ?? trimmedValue;
}

function normalizeCircuit(value: string): string {
  const trimmedValue = value.trim().toUpperCase();

  return CIRCUITS[trimmedValue] ?? value.trim();
}

function headingWithBreaks($element: { html(): string | null }): string {
  const html = $element.html() ?? '';
  const text = cheerio.load(`<div>${html.replace(/<br\s*\/?>/gi, '\n')}</div>`)(
    'div',
  )
    .text()
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!text) {
    throw new ParserStructureError('Missing RDS GP calendar heading');
  }

  return text;
}
