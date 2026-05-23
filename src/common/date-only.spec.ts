import { fromDateOnlyString, toDateOnlyString } from './date-only';

describe('date-only utilities', () => {
  it('formats a UTC date as YYYY-MM-DD', () => {
    expect(
      toDateOnlyString(new Date(Date.UTC(2026, 4, 29, 23, 59, 59))),
    ).toBe('2026-05-29');
  });

  it('round-trips a date-only string through a UTC Date', () => {
    const date = fromDateOnlyString('2026-05-29');

    expect(toDateOnlyString(date)).toBe('2026-05-29');
  });

  it('throws for invalid calendar dates', () => {
    expect(() => fromDateOnlyString('2026-02-30')).toThrow(RangeError);
  });
});
