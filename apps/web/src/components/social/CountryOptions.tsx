import { allCountries } from '../../lib/countries';

const COUNTRIES = allCountries();

/** The <option>s of a country select. The empty first one means "not given". */
export function CountryOptions({ none }: { none: string }) {
  return (
    <>
      <option value="">{none}</option>
      {COUNTRIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.name}
        </option>
      ))}
    </>
  );
}
