export const FAKER_VERSION = '10.6.0';
export const GENERATOR_VERSION = '1.0.0';
export const TEMPLATE_VERSION = '1.0.0';
export const MANIFEST_VERSION = '1';
export const DATASET_VERSION = 'geonames-postal-2026-11-11-v1';

export type CountryCode = 'US' | 'GB' | 'DE' | 'FR' | 'ES' | 'NL' | 'IT' | 'CA' | 'AU' | 'JP';
export type LocaleId = 'en_US' | 'en_GB' | 'de' | 'fr' | 'es' | 'nl' | 'it' | 'en_CA' | 'en_AU' | 'ja';
export type TemplateId = 'recipient' | 'company-contact' | 'order-customer';
export type AddressMode = 'synthetic-format' | 'linked-geography';
export type LinkedCountry = 'US' | 'DE' | 'FR';

export interface FixtureConfig {
  manifestVersion: typeof MANIFEST_VERSION;
  generatorVersion: typeof GENERATOR_VERSION;
  fakerVersion: typeof FAKER_VERSION;
  templateVersion: typeof TEMPLATE_VERSION;
  template: TemplateId;
  country: CountryCode;
  locale: LocaleId;
  addressMode: AddressMode;
  datasetVersion: typeof DATASET_VERSION | null;
  seed: number;
  quantity: number;
  referenceTime: string;
}

export interface LocaleCapabilities {
  fallbackChain: readonly string[];
  /** Pinned definition providers; methods may compose several definitions. */
  definitionSources: Readonly<Record<string, string | null>>;
}

export interface FixtureAddress {
  country: CountryCode;
  region: string | null;
  regionCode: string | null;
  place: string;
  postalCode: string;
  street: string;
  houseNumber: string;
  provenance: {
    kind: AddressMode;
    datasetVersion: typeof DATASET_VERSION | null;
    rowId: string | null;
  };
}

export interface Recipient {
  name: string;
  email: string;
  phone: string | null;
  address: FixtureAddress;
}

export interface CompanyContact extends Recipient {
  company: string;
}

export interface OrderCustomer {
  orderId: string;
  customer: Recipient;
  shippingAddress: FixtureAddress;
  currency: string;
  amountMinor: number;
  createdAt: string;
}

export type FixtureRecord = Recipient | CompanyContact | OrderCustomer;

export interface FixtureMeta extends FixtureConfig {
  localeCapabilities: LocaleCapabilities;
  phoneCapability: 'US-reserved-202-555-01xx' | 'GB-reserved-07700-900xxx' | 'not-provided';
  geographyNotice: string;
  syntheticNotice: string;
  datasetPackSha256: string | null;
}

export interface FixtureResult {
  meta: FixtureMeta;
  records: FixtureRecord[];
}

export interface PostalRow {
  rowId: string;
  country: LinkedCountry;
  postalCode: string;
  place: string;
  region: string | null;
  regionCode: string | null;
}

export interface PostalPack {
  version: typeof DATASET_VERSION;
  country: LinkedCountry;
  rows: PostalRow[];
}

export interface FixtureProgress {
  phase: 'loading' | 'generating';
  completed: number;
  total: number;
}

export type FixtureWorkerResponse =
  | { kind: 'progress'; jobId: number; progress: FixtureProgress }
  | { kind: 'result'; jobId: number; result: FixtureResult }
  | { kind: 'error'; jobId: number; message: string };
