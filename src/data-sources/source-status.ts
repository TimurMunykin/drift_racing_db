export type SourceStatus = 'HEALTHY' | 'STALE' | 'BROKEN';

export interface CalculateSourceStatusInput {
  lastSuccessfulSyncAt?: Date | null;
  now?: Date;
  parserBroken?: boolean;
  staleAfterHours?: number | null;
}

const DEFAULT_STALE_AFTER_HOURS = 48;
const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

export function calculateSourceStatus(
  input: CalculateSourceStatusInput,
): SourceStatus {
  if (input.parserBroken === true) {
    return 'BROKEN';
  }

  if (!input.lastSuccessfulSyncAt) {
    return 'STALE';
  }

  const now = input.now ?? new Date();
  const staleAfterHours =
    input.staleAfterHours ?? DEFAULT_STALE_AFTER_HOURS;
  const ageMilliseconds =
    now.getTime() - input.lastSuccessfulSyncAt.getTime();

  if (ageMilliseconds >= staleAfterHours * MILLISECONDS_PER_HOUR) {
    return 'STALE';
  }

  return 'HEALTHY';
}
