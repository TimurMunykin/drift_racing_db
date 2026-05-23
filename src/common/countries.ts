const ISO2_COUNTRY_NAMES: Record<string, string> = {
  DE: 'Germany',
  ES: 'Spain',
  ESP: 'Spain',
  FI: 'Finland',
  GB: 'United Kingdom',
  IE: 'Ireland',
  IT: 'Italy',
  ITA: 'Italy',
  JP: 'Japan',
  LV: 'Latvia',
  PL: 'Poland',
  US: 'United States',
};

export function countryNameFromIso2(code: string): string {
  const normalizedCode = code.trim().toUpperCase();

  if (normalizedCode.length === 0) {
    return 'Unknown';
  }

  return ISO2_COUNTRY_NAMES[normalizedCode] ?? normalizedCode;
}
