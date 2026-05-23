const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateOnlyString(value: string): Date {
  const match = DATE_ONLY_PATTERN.exec(value);

  if (!match) {
    throw new RangeError(`Invalid date-only value: ${value}`);
  }

  const [, yearValue, monthValue, dayValue] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (toDateOnlyString(date) !== value) {
    throw new RangeError(`Invalid date-only value: ${value}`);
  }

  return date;
}
