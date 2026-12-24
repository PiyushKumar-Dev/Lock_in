import { COUNTRY_CODES } from '@lockin/shared';

const names =
  typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;

/** "IN" → "India" (or the code itself in a browser without the names). */
export const countryName = (code: string) => names?.of(code) ?? code;

/** Every country, sorted by name, for a select. */
export const allCountries = () =>
  COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
