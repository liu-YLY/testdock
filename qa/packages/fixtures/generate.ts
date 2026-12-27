import type { Faker } from '@faker-js/faker';
import { validateFixtureConfig } from './config.ts';
import { loadPostalPack, postalPackChecksum } from './data.ts';
import { createJobFaker } from './locales.ts';
import { COUNTRY_PRESETS, LINKED_GEOGRAPHY_NOTICE, SYNTHETIC_GEOGRAPHY_NOTICE, SYNTHETIC_NOTICE } from './presets.ts';
import type { FixtureAddress, FixtureConfig, FixtureProgress, FixtureRecord, FixtureResult, LinkedCountry, PostalPack, PostalRow, Recipient } from './types.ts';

export interface GenerationOptions {
  signal?: AbortSignal;
  onProgress?: (progress: FixtureProgress) => void;
  /** Injectable only in trusted code/tests; never accepted from imported config. */
  yieldControl?: () => Promise<void>;
}

function checkCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('资料生成已取消。', 'AbortError');
}

function phone(faker: Faker, country: FixtureConfig['country']): string | null {
  if (country === 'US') return `+1 202 555 ${String(faker.number.int({ min: 100, max: 199 })).padStart(4, '0')}`;
  if (country === 'GB') return `+44 7700 900${String(faker.number.int({ min: 0, max: 999 })).padStart(3, '0')}`;
  return null;
}

/** Geographic strings/nulls are copied as one source row, without guessed regions. */
export function geographyFromPostalRow(row: PostalRow) {
  return {
    country: row.country, region: row.region, regionCode: row.regionCode,
    place: row.place, postalCode: row.postalCode,
  };
}

function address(faker: Faker, config: FixtureConfig, pack: PostalPack | null): FixtureAddress {
  // Template v1 call order: geographic fields, street, then house number.
  const row = pack ? faker.helpers.arrayElement(pack.rows) : null;
  const geographic = row ? geographyFromPostalRow(row) : {
    country: config.country,
    region: faker.rawDefinitions.location?.state ? faker.location.state() : null,
    // No independently guessed abbreviation is presented as a matching region code.
    regionCode: null,
    place: faker.location.city(), postalCode: faker.location.zipCode(),
  };
  return {
    ...geographic, street: faker.location.street(), houseNumber: faker.location.buildingNumber(),
    provenance: { kind: config.addressMode, datasetVersion: config.datasetVersion, rowId: row?.rowId ?? null },
  };
}

function recipient(faker: Faker, config: FixtureConfig, pack: PostalPack | null): Recipient {
  // Fixed v1 call order: first name, last name, email token, phone, address.
  const first = faker.person.firstName();
  const last = faker.person.lastName();
  const name = config.country === 'JP' ? `${last} ${first}` : `${first} ${last}`;
  const email = `test-${faker.string.alphanumeric({ length: 12, casing: 'lower' })}@example.com`;
  return { name, email, phone: phone(faker, config.country), address: address(faker, config, pack) };
}

function record(faker: Faker, config: FixtureConfig, pack: PostalPack | null): FixtureRecord {
  const profile = recipient(faker, config, pack);
  switch (config.template) {
    case 'recipient': return profile;
    case 'company-contact': return { company: faker.company.name(), ...profile };
    case 'order-customer': {
      const orderId = `test-order-${faker.string.uuid()}`;
      const amountMinor = faker.number.int({ min: 0, max: 10_000_000 });
      const referenceMs = new Date(config.referenceTime).getTime();
      const createdAt = faker.date.between({
        from: new Date(Math.max(0, referenceMs - 30 * 86_400_000)), to: new Date(referenceMs),
      }).toISOString();
      return {
        orderId, customer: profile, shippingAddress: structuredClone(profile.address),
        currency: COUNTRY_PRESETS[config.country].currency, amountMinor, createdAt,
      };
    }
  }
}

/** Deterministic for a complete supported config and the pinned versions/data packs. */
export async function generateFixtures(input: unknown, options: GenerationOptions = {}): Promise<FixtureResult> {
  const config = validateFixtureConfig(input);
  checkCancelled(options.signal);
  options.onProgress?.({ phase: 'loading', completed: 0, total: config.quantity });
  const [faker, pack] = await Promise.all([
    createJobFaker(config.locale, config.seed),
    config.addressMode === 'linked-geography' ? loadPostalPack(config.country as LinkedCountry) : Promise.resolve(null),
  ]);
  checkCancelled(options.signal);
  const records: FixtureRecord[] = [];
  const yieldControl = options.yieldControl ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  for (let index = 0; index < config.quantity; index += 1) {
    checkCancelled(options.signal);
    records.push(record(faker, config, pack));
    if ((index + 1) % 25 === 0 || index + 1 === config.quantity) {
      options.onProgress?.({ phase: 'generating', completed: index + 1, total: config.quantity });
      await yieldControl();
      checkCancelled(options.signal);
    }
  }
  const preset = COUNTRY_PRESETS[config.country];
  return {
    meta: {
      ...config, localeCapabilities: structuredClone(preset.localeCapabilities), phoneCapability: preset.phoneCapability,
      geographyNotice: pack ? LINKED_GEOGRAPHY_NOTICE : SYNTHETIC_GEOGRAPHY_NOTICE,
      syntheticNotice: SYNTHETIC_NOTICE,
      datasetPackSha256: pack ? postalPackChecksum(pack.country) : null,
    },
    records,
  };
}
