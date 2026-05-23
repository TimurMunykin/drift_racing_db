import * as cheerio from 'cheerio';
import { fromDateOnlyString, toDateOnlyString } from '../../common/date-only';
import { SourceEvent } from '../source-event';
import { ParserStructureError } from './parser-errors';

const D1GP_BASE_URL = 'https://d1gp.co.jp';
const D1GP_SEASON_YEAR = 2026;

const VENUES: Record<string, { name: string; city: string }> = {
  'KICK OFF DRIFT': { name: 'Kick Off Drift', city: 'TBA' },
  富士: { name: 'Fuji', city: 'Oyama' },
  愛知: { name: 'Aichi', city: 'Tokoname' },
  筑波: { name: 'Tsukuba', city: 'Shimotsuma' },
  エビス: { name: 'Ebisu', city: 'Nihonmatsu' },
  オートポリス: { name: 'Autopolis', city: 'Hita' },
  'T.B.A': { name: 'T.B.A', city: 'TBA' },
};

interface ParsedD1GpLabel {
  roundLabel: string;
  venueKey: string;
  dateText: string;
}

export function parseD1GpSchedule(html: string): SourceEvent[] {
  const $ = cheerio.load(html);
  const eventsBySourceKey = new Map<string, SourceEvent>();

  $('a[href*="/category/gp/2026-d1gp/gp26-"]').each((_, element) => {
    const $link = $(element);
    const href = requireRequiredText($link.attr('href'), 'href');
    const text = textWithBreaks($link);

    if (!hasScheduleDate(text)) {
      return;
    }

    const eventUrl = parseEventUrl(href);
    const sourceKey = buildSourceKey(eventUrl);

    if (!eventsBySourceKey.has(sourceKey)) {
      eventsBySourceKey.set(sourceKey, parseD1GpEvent(text, eventUrl, sourceKey));
    }
  });

  const events = Array.from(eventsBySourceKey.values());

  if (events.length === 0) {
    throw new ParserStructureError('No D1GP schedule events found');
  }

  return events;
}

function parseD1GpEvent(
  text: string,
  eventUrl: URL,
  sourceKey: string,
): SourceEvent {
  const label = parseLabel(text);
  const dateRange = parseDateRange(label.dateText);
  const venue = venueFromKey(label.venueKey);

  return {
    sourceKey,
    title: buildTitle(label.roundLabel, venue.name),
    startsAt: dateRange.startsAt,
    endsAt: dateRange.endsAt,
    country: 'Japan',
    city: venue.city,
    sourceUrl: eventUrl.toString(),
  };
}

function parseLabel(text: string): ParsedD1GpLabel {
  const [labelText, dateText] = text
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (!labelText || !dateText) {
    throw new ParserStructureError(`Invalid D1GP schedule label: ${text}`);
  }

  if (labelText === 'KICK OFF DRIFT') {
    return {
      roundLabel: labelText,
      venueKey: labelText,
      dateText,
    };
  }

  const roundMatch = /^(?<round>RD\.[A-Z0-9&]+)\s*(?<venue>.*)$/i.exec(
    labelText,
  );

  if (!roundMatch?.groups) {
    throw new ParserStructureError(`Invalid D1GP round label: ${labelText}`);
  }

  return {
    roundLabel: roundMatch.groups.round,
    venueKey: roundMatch.groups.venue.trim() || 'T.B.A',
    dateText,
  };
}

function parseDateRange(dateText: string): { startsAt: string; endsAt: string } {
  const japaneseMatch =
    /(?<month>\d{1,2})月(?<startDay>\d{1,2})日(?:-(?<endDay>\d{1,2})日?)?/.exec(
      dateText,
    );
  const dotMatch =
    /(?<month>\d{1,2})\.(?<startDay>\d{1,2})(?:-(?<endDay>\d{1,2}))?/.exec(
      dateText,
    );
  const match = japaneseMatch ?? dotMatch;

  if (!match?.groups) {
    throw new ParserStructureError(`Invalid D1GP date range: ${dateText}`);
  }

  const month = Number(match.groups.month);
  const startDay = Number(match.groups.startDay);
  const endDay = Number(match.groups.endDay ?? match.groups.startDay);

  return {
    startsAt: buildDateOnly(D1GP_SEASON_YEAR, month, startDay, dateText),
    endsAt: buildDateOnly(D1GP_SEASON_YEAR, month, endDay, dateText),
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
      throw new ParserStructureError(`Invalid D1GP date: ${source}`);
    }

    throw error;
  }
}

function buildTitle(roundLabel: string, venueName: string): string {
  if (roundLabel === 'KICK OFF DRIFT') {
    return 'D1GP Kick Off Drift';
  }

  return `D1GP ${roundLabel} ${venueName}`;
}

function venueFromKey(venueKey: string): { name: string; city: string } {
  return VENUES[venueKey] ?? { name: venueKey, city: 'TBA' };
}

function textWithBreaks($link: { html(): string | null }): string {
  const html = $link.html() ?? '';
  const text = cheerio.load(`<div>${html.replace(/<br\s*\/?>/gi, ' / ')}</div>`)(
    'div',
  )
    .text()
    .replace(/\s+/g, ' ')
    .trim();

  return requireRequiredText(text, 'schedule text');
}

function hasScheduleDate(text: string): boolean {
  return /\d{1,2}(?:月|\.)\d{1,2}/.test(text);
}

function parseEventUrl(href: string): URL {
  try {
    const eventUrl = new URL(href, D1GP_BASE_URL);

    if (eventUrl.origin !== D1GP_BASE_URL) {
      throw new ParserStructureError(`Invalid D1GP href: ${href}`);
    }

    return eventUrl;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ParserStructureError(`Invalid D1GP href: ${href}`);
    }

    throw error;
  }
}

function buildSourceKey(eventUrl: URL): string {
  const sourceKey = eventUrl.pathname
    .split('/')
    .filter((segment) => segment.length > 0)
    .join('-');

  return requireRequiredText(sourceKey, 'source key');
}

function requireRequiredText(value: string | undefined, name: string): string {
  const trimmedValue = value?.trim();

  if (!trimmedValue) {
    throw new ParserStructureError(`Missing D1GP ${name}`);
  }

  return trimmedValue;
}
