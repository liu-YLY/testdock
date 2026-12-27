import type { CountryCode, FixtureAddress, FixtureRecord, OrderCustomer, Recipient } from '../../../../../packages/fixtures/types.ts';

const COUNTRY_NAMES: Readonly<Record<CountryCode, string>> = { US: 'United States', GB: 'United Kingdom', DE: 'Germany', FR: 'France', ES: 'Spain', NL: 'Netherlands', IT: 'Italy', CA: 'Canada', AU: 'Australia', JP: 'Japan' };
const CURRENCY_DIGITS: Readonly<Record<string, number>> = { USD: 2, GBP: 2, EUR: 2, CAD: 2, AUD: 2, JPY: 0 };

export function fixturePerson(record: FixtureRecord): Recipient { return 'customer' in record ? record.customer : record; }
export function fixtureAddress(record: FixtureRecord): FixtureAddress { return 'shippingAddress' in record ? record.shippingAddress : record.address; }
export function fixtureOrder(record: FixtureRecord): OrderCustomer | null { return 'orderId' in record ? record : null; }

/** A readable arrangement of supplied fields, not an address validation claim. */
export function addressLines(address: FixtureAddress): string[] {
  const region = address.regionCode || address.region || '';
  const street = ['DE', 'NL', 'IT', 'ES'].includes(address.country)
    ? `${address.street} ${address.houseNumber}` : `${address.houseNumber} ${address.street}`;
  if (address.country === 'JP') return [`〒${address.postalCode}`, [address.region, address.place].filter(Boolean).join(' '), `${address.street} ${address.houseNumber}`, COUNTRY_NAMES.JP];
  if (['US', 'CA', 'AU'].includes(address.country)) return [street, `${address.place}${region ? `, ${region}` : ''} ${address.postalCode}`, COUNTRY_NAMES[address.country]];
  if (address.country === 'GB') return [street, address.place, region, address.postalCode, COUNTRY_NAMES.GB].filter(Boolean);
  return [street, `${address.postalCode} ${address.place}`, address.region || '', COUNTRY_NAMES[address.country]].filter(Boolean);
}

export function fullAddress(address: FixtureAddress): string { return addressLines(address).join('\n'); }

/** Exact integer minor-unit conversion, including JPY and MAX_SAFE_INTEGER. */
export function moneyParts(minor: number, currency: string, locale = 'en-US'): { display: string; decimal: string; raw: string } {
  const digits = CURRENCY_DIGITS[currency];
  if (typeof digits !== 'number' || !Number.isSafeInteger(minor) || minor < 0) return { display: '金额无法格式化', decimal: String(minor), raw: String(minor) };
  const value = BigInt(minor); const scale = 10n ** BigInt(digits);
  const whole = value / scale; const fraction = String(value % scale).padStart(digits, '0');
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code', minimumFractionDigits: digits, maximumFractionDigits: digits });
  const display = formatter.formatToParts(whole).map((part) => part.type === 'fraction' ? fraction : part.value).join('');
  return { display, decimal: `${whole}${digits ? `.${fraction}` : ''}`, raw: String(minor) };
}

export function fixtureSearchText(record: FixtureRecord): string {
  const person = fixturePerson(record); const address = fixtureAddress(record);
  return [person.name, person.email, 'company' in record ? record.company : '', address.place, address.postalCode, 'orderId' in record ? record.orderId : ''].join(' ').toLocaleLowerCase();
}
