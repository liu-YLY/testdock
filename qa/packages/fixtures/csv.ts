import type { FixtureRecord, TemplateId } from './types.ts';

const ADDRESS_COLUMNS = ['country', 'region', 'regionCode', 'place', 'postalCode', 'street', 'houseNumber', 'provenance.kind', 'provenance.datasetVersion', 'provenance.rowId'];
const PROFILE_COLUMNS = ['name', 'email', 'phone', ...ADDRESS_COLUMNS.map((key) => `address.${key}`)];
export const FIXTURE_CSV_COLUMNS: Readonly<Record<TemplateId, readonly string[]>> = {
  recipient: PROFILE_COLUMNS,
  'company-contact': ['company', ...PROFILE_COLUMNS],
  'order-customer': [
    'orderId', ...PROFILE_COLUMNS.map((key) => `customer.${key}`),
    ...ADDRESS_COLUMNS.map((key) => `shippingAddress.${key}`), 'currency', 'amountMinor', 'createdAt',
  ],
};

/** Prefix dangerous spreadsheet cells before standard RFC-style quote/newline escaping. */
export function csvCell(value: unknown, protectFormulas = true): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (protectFormulas && (/^[\s\p{Cc}\p{Cf}]*[=+\-@]/u.test(text) || /^[\p{Cc}\p{Cf}]/u.test(text))) text = `'${text}`;
  return /[",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function atPath(record: FixtureRecord, path: string): unknown {
  let current: unknown = record;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

export function fixturesCsv(records: readonly FixtureRecord[], template: TemplateId, options: { protectFormulas?: boolean } = {}): string {
  const columns = FIXTURE_CSV_COLUMNS[template];
  const protectFormulas = options.protectFormulas ?? true;
  return [columns.join(','), ...records.map((record) => columns.map((path) => csvCell(atPath(record, path), protectFormulas)).join(','))].join('\r\n') + '\r\n';
}
