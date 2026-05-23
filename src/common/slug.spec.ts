import { normalizeSourceKey } from './slug';

describe('normalizeSourceKey', () => {
  it('normalizes trimming, case, punctuation, and accents', () => {
    expect(normalizeSourceKey(['  Łódź Drift!  ', 'Round #1'])).toBe(
      'odz-drift--round-1',
    );
  });

  it('drops empty parts and returns unknown when none remain', () => {
    expect(normalizeSourceKey(['', ' --- ', '  Spain  '])).toBe('spain');
    expect(normalizeSourceKey(['', ' --- ', '   '])).toBe('unknown');
  });

  it('preserves part boundaries in the generated key', () => {
    expect(normalizeSourceKey(['a-b', 'c'])).toBe('a-b--c');
    expect(normalizeSourceKey(['a', 'b-c'])).toBe('a--b-c');
  });
});
