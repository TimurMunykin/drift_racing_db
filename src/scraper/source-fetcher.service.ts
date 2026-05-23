import { Injectable } from '@nestjs/common';
import {
  buildDriftMastersRoundsUrl,
  extractDriftMastersSeasonId,
  parseDriftMastersRounds,
} from './parsers/drift-masters.parser';
import { parseFormulaDriftSchedule } from './parsers/formula-drift.parser';
import { SourceEvent } from './source-event';

const USER_AGENT = 'drift-racing-db/0.1 (+public-api)';
const REQUEST_TIMEOUT_MS = 15_000;
const FORMULA_DRIFT_SCHEDULE_URL = 'https://www.formulad.com/schedule';
const DRIFT_MASTERS_SEASON_URL =
  'https://dm.gp/seasons/drift-masters-2026/';

export interface SourceFetchRequest {
  seriesSlug: string;
  sourceUrl: string;
}

export class SourceFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SourceFetchError';
  }
}

@Injectable()
export class SourceFetcherService {
  async fetchEvents(source: SourceFetchRequest): Promise<SourceEvent[]> {
    if (isFormulaDriftSource(source)) {
      return this.fetchFormulaDriftEvents(source.sourceUrl);
    }

    if (isDriftMastersSource(source)) {
      return this.fetchDriftMastersEvents(source.sourceUrl);
    }

    throw new SourceFetchError(
      `Unsupported data source: ${source.seriesSlug} ${source.sourceUrl}`,
    );
  }

  private async fetchFormulaDriftEvents(sourceUrl: string): Promise<SourceEvent[]> {
    const html = await this.fetchText(sourceUrl);

    return parseFormulaDriftSchedule(html);
  }

  private async fetchDriftMastersEvents(sourceUrl: string): Promise<SourceEvent[]> {
    const html = await this.fetchText(sourceUrl);
    const seasonId = extractDriftMastersSeasonId(html);
    const roundsUrl = buildDriftMastersRoundsUrl(seasonId);
    const json = await this.fetchJson(roundsUrl);

    return parseDriftMastersRounds(json);
  }

  private async fetchText(url: string): Promise<string> {
    const response = await this.fetchUrl(url);

    try {
      return await response.text();
    } catch (error) {
      throw new SourceFetchError(
        `Failed to read response body from ${url}: ${toErrorMessage(error)}`,
      );
    }
  }

  private async fetchJson(url: string): Promise<unknown> {
    const response = await this.fetchUrl(url);

    try {
      return (await response.json()) as unknown;
    } catch (error) {
      throw new SourceFetchError(
        `Failed to parse JSON from ${url}: ${toErrorMessage(error)}`,
      );
    }
  }

  private async fetchUrl(url: string) {
    let response: Awaited<ReturnType<typeof fetch>>;

    try {
      response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new SourceFetchError(
        `Failed to fetch ${url}: ${toErrorMessage(error)}`,
      );
    }

    if (!response.ok) {
      throw new SourceFetchError(
        `Failed to fetch ${url}: HTTP ${response.status} ${response.statusText}`,
      );
    }

    return response;
  }
}

function isFormulaDriftSource(source: SourceFetchRequest): boolean {
  return (
    source.seriesSlug === 'formula-drift' ||
    normalizeSourceUrl(source.sourceUrl) ===
      normalizeSourceUrl(FORMULA_DRIFT_SCHEDULE_URL)
  );
}

function isDriftMastersSource(source: SourceFetchRequest): boolean {
  return (
    source.seriesSlug === 'drift-masters' ||
    normalizeSourceUrl(source.sourceUrl) ===
      normalizeSourceUrl(DRIFT_MASTERS_SEASON_URL)
  );
}

function normalizeSourceUrl(value: string): string {
  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';

    return trimTrailingSlash(url.toString());
  } catch {
    return trimTrailingSlash(value.trim());
  }
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
