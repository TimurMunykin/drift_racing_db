import { calculateSourceStatus } from './source-status';

describe('calculateSourceStatus', () => {
  const now = new Date('2026-05-23T12:00:00.000Z');

  it('returns HEALTHY for a successful sync 1 hour ago', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: new Date('2026-05-23T11:00:00.000Z'),
        now,
      }),
    ).toBe('HEALTHY');
  });

  it('returns STALE for a successful sync 49 hours ago', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: new Date('2026-05-21T11:00:00.000Z'),
        now,
      }),
    ).toBe('STALE');
  });

  it('returns BROKEN when the parser break flag is set', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: new Date('2026-05-23T11:00:00.000Z'),
        now,
        parserBroken: true,
      }),
    ).toBe('BROKEN');
  });

  it('returns STALE when there is no successful sync', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: null,
        now,
      }),
    ).toBe('STALE');
  });

  it('returns HEALTHY at 47:59:59 since the last successful sync', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: new Date('2026-05-21T12:00:01.000Z'),
        now,
      }),
    ).toBe('HEALTHY');
  });

  it('returns STALE at exactly 48:00:00 since the last successful sync', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: new Date('2026-05-21T12:00:00.000Z'),
        now,
      }),
    ).toBe('STALE');
  });

  it('returns BROKEN when parserBroken is set even after a fresh success', () => {
    expect(
      calculateSourceStatus({
        lastSuccessfulSyncAt: new Date('2026-05-23T11:59:59.000Z'),
        now,
        parserBroken: true,
      }),
    ).toBe('BROKEN');
  });
});
