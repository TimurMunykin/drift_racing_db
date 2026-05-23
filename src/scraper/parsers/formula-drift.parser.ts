import * as cheerio from 'cheerio';
import { fromDateOnlyString, toDateOnlyString } from '../../common/date-only';
import { SourceEvent } from '../source-event';
import { ParserStructureError } from './parser-errors';

const FORMULA_DRIFT_BASE_URL = 'https://www.formulad.com';
const TITLE_LABEL_PREFIX = 'View details for ';

const MONTHS: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

export function parseFormulaDriftSchedule(html: string): SourceEvent[] {
  const $ = cheerio.load(html);
  const events: SourceEvent[] = [];

  $('article').each((_, article) => {
    const $article = $(article);
    const $link = $article.find('a[href^="/schedule/2026/"]').first();

    if ($link.length === 0) {
      return;
    }

    const href = requireRequiredText($link.attr('href'), 'href');
    const $date = $article.find('time[datetime]').first();
    const startsAt = parseDateOnly(
      requireRequiredText($date.attr('datetime'), 'datetime'),
      'start date',
    );
    const dateRange = requireRequiredText($date.text(), 'date range');
    const location = $article.find('h1,h2,h3,h4,h5,h6').first().text().trim();
    const { city, country } = parseLocation(location);
    const eventUrl = parseEventUrl(href);
    const title = parseTitle(
      $link.attr('aria-label'),
      $article.find('h1,h2,h3,h4,h5,h6').eq(1).text(),
    );

    events.push({
      sourceKey: buildSourceKey(eventUrl),
      title,
      startsAt,
      endsAt: parseEndDate(startsAt, dateRange),
      city,
      country,
      sourceUrl: eventUrl.toString(),
    });
  });

  if (events.length === 0) {
    throw new ParserStructureError('No Formula Drift schedule events found');
  }

  return events;
}

function parseTitle(ariaLabelValue: string | undefined, fallback: string): string {
  const ariaLabel = ariaLabelValue?.trim();

  if (ariaLabel?.startsWith(TITLE_LABEL_PREFIX)) {
    const labelTitle = ariaLabel.slice(TITLE_LABEL_PREFIX.length).trim();

    if (labelTitle.length > 0) {
      return labelTitle;
    }
  }

  return requireRequiredText(fallback, 'event title');
}

function parseLocation(location: string): { city: string; country: string } {
  const parts = location
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length < 2) {
    throw new ParserStructureError(
      `Missing Formula Drift location city/country: ${location || '<empty>'}`,
    );
  }

  const parsedLocation = {
    city: toTitleCase(parts[0] ?? ''),
    country: parts.at(-1) ?? '',
  };

  if (!parsedLocation.city || !parsedLocation.country) {
    throw new ParserStructureError(
      `Missing Formula Drift location city/country: ${location || '<empty>'}`,
    );
  }

  return parsedLocation;
}

function parseEndDate(startsAt: string, dateRange: string): string {
  const startDate = fromDateOnlyString(startsAt);
  const startYear = startDate.getUTCFullYear();
  const startMonth = startDate.getUTCMonth() + 1;
  const match = /-\s*(?:(?<month>[A-Z]{3})\s+)?(?<day>\d{1,2})/.exec(dateRange);

  if (!match?.groups) {
    throw new ParserStructureError(`Unable to parse Formula Drift date range: ${dateRange}`);
  }

  const endMonth = match.groups.month
    ? MONTHS[match.groups.month]
    : startMonth;
  const endDay = Number(match.groups.day);

  if (!endMonth) {
    throw new ParserStructureError(`Unknown Formula Drift end month: ${match.groups.month}`);
  }

  const endYear = endMonth < startMonth ? startYear + 1 : startYear;
  const dateOnly = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;

  return parseDateOnly(dateOnly, 'end date');
}

function parseDateOnly(value: string, name: string): string {
  try {
    return toDateOnlyString(fromDateOnlyString(value));
  } catch (error) {
    if (error instanceof RangeError) {
      throw new ParserStructureError(
        `Invalid Formula Drift ${name}: ${value}`,
      );
    }

    throw error;
  }
}

function parseEventUrl(href: string): URL {
  try {
    return new URL(href, FORMULA_DRIFT_BASE_URL);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ParserStructureError(`Invalid Formula Drift href: ${href}`);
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
    throw new ParserStructureError(`Missing Formula Drift ${name}`);
  }

  return trimmedValue;
}

function toTitleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}
