import { countryNameFromIso2 } from './countries';

describe('countryNameFromIso2', () => {
  it('maps known uppercase ISO2 codes', () => {
    expect(countryNameFromIso2('PL')).toBe('Poland');
  });

  it('maps supported ISO3 codes used by Drift Masters', () => {
    expect(countryNameFromIso2('ITA')).toBe('Italy');
    expect(countryNameFromIso2('ESP')).toBe('Spain');
  });

  it('maps known lowercase ISO2 codes', () => {
    expect(countryNameFromIso2('lv')).toBe('Latvia');
  });

  it('returns Unknown for blank codes', () => {
    expect(countryNameFromIso2('   ')).toBe('Unknown');
  });

  it('falls back to the normalized code for unknown values', () => {
    expect(countryNameFromIso2('USA')).toBe('USA');
  });
});
