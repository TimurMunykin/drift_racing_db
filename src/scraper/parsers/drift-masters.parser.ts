import * as cheerio from 'cheerio';
import { countryNameFromIso2 } from '../../common/countries';
import { fromDateOnlyString, toDateOnlyString } from '../../common/date-only';
import { SourceEvent } from '../source-event';
import { ParserStructureError } from './parser-errors';

const DRIFT_MASTERS_BASE_URL = 'https://dm.gp';
const DRIFT_MASTERS_CONTENT_API_URL =
  `${DRIFT_MASTERS_BASE_URL}/umbraco/delivery/api/v2/content`;

export function extractDriftMastersSeasonId(html: string): string {
  const $ = cheerio.load(html);
  const seasonPageIsland = $('astro-island[component-url*="SeasonPage"]').first();
  const props = requireRequiredText(
    seasonPageIsland.attr('props'),
    'SeasonPage props',
  );
  const parsedProps = parseJsonObject(props, 'SeasonPage props');
  const seasonId =
    findSeasonPageContentId(parsedProps) ?? findRootContentId(parsedProps);

  if (!seasonId) {
    throw new ParserStructureError('Missing Drift Masters season content id');
  }

  return seasonId;
}

export function buildDriftMastersRoundsUrl(seasonId: string): string {
  const trimmedSeasonId = requireRequiredText(seasonId, 'season id');

  return `${DRIFT_MASTERS_CONTENT_API_URL}?fetch=descendants:${trimmedSeasonId}&filter=contentType:roundPage&sort=roundNumber:asc`;
}

export function parseDriftMastersRounds(json: unknown): SourceEvent[] {
  const items = requireArray(
    requireObject(json, 'rounds response').items,
    'rounds items',
  );

  if (items.length === 0) {
    throw new ParserStructureError('No Drift Masters rounds found');
  }

  return items.map((item, index) => parseRound(item, index));
}

function parseRound(item: unknown, index: number): SourceEvent {
  const round = requireObject(item, `round ${index + 1}`);
  const route = requireObject(round.route, `round ${index + 1} route`);
  const properties = requireObject(
    round.properties,
    `round ${index + 1} properties`,
  );
  const circuit = requireObject(
    requireArray(properties.circuit, `round ${index + 1} circuit`)[0],
    `round ${index + 1} circuit`,
  );
  const circuitProperties = requireObject(
    circuit.properties,
    `round ${index + 1} circuit properties`,
  );
  const routePath = requireRequiredText(
    route.path,
    `round ${index + 1} route path`,
  );
  const roundNumber = requireRoundNumber(
    properties.roundNumber,
    `round ${index + 1} round number`,
  );
  const circuitName = requireRequiredText(
    circuitProperties.circuitName,
    `round ${index + 1} circuit name`,
  );

  return {
    sourceKey: buildSourceKey(routePath, index),
    title: buildRoundTitle(properties, round, roundNumber, circuitName, index),
    startsAt: parseDateLike(
      requireRequiredText(
        properties.startDate,
        `round ${index + 1} start date`,
      ),
      `round ${index + 1} start date`,
    ),
    endsAt: parseDateLike(
      requireRequiredText(
        properties.endDate,
        `round ${index + 1} end date`,
      ),
      `round ${index + 1} end date`,
    ),
    city: requireRequiredText(
      circuitProperties.city,
      `round ${index + 1} circuit city`,
    ),
    country: countryNameFromIso2(
      requireRequiredText(
        circuitProperties.countryCode,
        `round ${index + 1} country code`,
      ),
    ),
    sourceUrl: parseSourceUrl(routePath, index).toString(),
  };
}

function buildRoundTitle(
  properties: Record<string, unknown>,
  round: Record<string, unknown>,
  roundNumber: string,
  circuitName: string,
  index: number,
): string {
  const roundNameLabel = optionalText(properties.roundNameLabel);

  if (roundNameLabel) {
    return `${roundNameLabel} ${roundNumber}: ${circuitName}`;
  }

  const roundName = optionalText(round.name);

  if (roundName) {
    return `${roundName}: ${circuitName}`;
  }

  requireRequiredText(roundNumber, `round ${index + 1} round number`);

  return `Round ${roundNumber}: ${circuitName}`;
}

function parseJsonObject(value: string, name: string): Record<string, unknown> {
  try {
    return requireObject(JSON.parse(value) as unknown, name);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof ParserStructureError) {
      throw new ParserStructureError(`Invalid Drift Masters ${name}`);
    }

    throw error;
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function findSeasonPageContentId(value: unknown): string | undefined {
  const unwrappedValue = unwrapAstroValue(value);

  if (Array.isArray(unwrappedValue)) {
    for (const item of unwrappedValue) {
      const found = findSeasonPageContentId(item);

      if (found) {
        return found;
      }
    }
  }

  if (!isRecord(unwrappedValue)) {
    return undefined;
  }

  if (optionalText(unwrapAstroValue(unwrappedValue.contentType)) === 'seasonPage') {
    const id = optionalText(unwrapAstroValue(unwrappedValue.id));

    if (id && isUuid(id)) {
      return id;
    }
  }

  for (const item of Object.values(unwrappedValue)) {
    const found = findSeasonPageContentId(item);

    if (found) {
      return found;
    }
  }

  return undefined;
}

function findRootContentId(props: Record<string, unknown>): string | undefined {
  const content = unwrapAstroValue(props.content);

  if (!isRecord(content)) {
    return undefined;
  }

  const id = optionalText(unwrapAstroValue(content.id));

  return id && isUuid(id) ? id : undefined;
}

function unwrapAstroValue(value: unknown): unknown {
  if (Array.isArray(value) && value.length === 2 && value[0] === 0) {
    return value[1];
  }

  return value;
}

function parseDateLike(value: string, name: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value);

  if (!match) {
    throw new ParserStructureError(`Invalid Drift Masters ${name}: ${value}`);
  }

  return parseDateOnly(match[1], name);
}

function parseDateOnly(value: string, name: string): string {
  try {
    return toDateOnlyString(fromDateOnlyString(value));
  } catch (error) {
    if (error instanceof RangeError) {
      throw new ParserStructureError(`Invalid Drift Masters ${name}: ${value}`);
    }

    throw error;
  }
}

function parseSourceUrl(routePath: string, index: number): URL {
  if (!routePath.startsWith('/')) {
    throw new ParserStructureError(
      `Invalid Drift Masters round ${index + 1} route path: ${routePath}`,
    );
  }

  try {
    const sourceUrl = new URL(routePath, DRIFT_MASTERS_BASE_URL);

    if (sourceUrl.origin !== DRIFT_MASTERS_BASE_URL) {
      throw new ParserStructureError(
        `Invalid Drift Masters round ${index + 1} route path: ${routePath}`,
      );
    }

    return sourceUrl;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ParserStructureError(
        `Invalid Drift Masters round ${index + 1} route path: ${routePath}`,
      );
    }

    throw error;
  }
}

function buildSourceKey(routePath: string, index: number): string {
  const sourceKey = routePath
    .split('/')
    .filter((segment) => segment.length > 0)
    .join('-');

  return requireRequiredText(sourceKey, `round ${index + 1} source key`);
}

function requireObject(
  value: unknown,
  name: string,
): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new ParserStructureError(`Missing Drift Masters ${name}`);
  }

  return value;
}

function requireArray(value: unknown, name: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new ParserStructureError(`Missing Drift Masters ${name}`);
  }

  return value;
}

function requireRoundNumber(value: unknown, name: string): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return requireRequiredText(value, name);
}

function requireRequiredText(value: unknown, name: string): string {
  const trimmedValue = optionalText(value);

  if (!trimmedValue) {
    throw new ParserStructureError(`Missing Drift Masters ${name}`);
  }

  return trimmedValue;
}

function optionalText(value: unknown): string | undefined {
  const trimmedValue = typeof value === 'string' ? value.trim() : undefined;

  if (!trimmedValue) {
    return undefined;
  }

  return trimmedValue;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
