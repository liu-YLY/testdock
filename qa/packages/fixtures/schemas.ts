import type { JsonValue } from '../contracts/index.ts';
import { TEMPLATE_LABELS } from './presets.ts';
import { DATASET_VERSION, TEMPLATE_VERSION } from './types.ts';
import type { TemplateId } from './types.ts';

const nullableText = { type: ['string', 'null'] };
const address = {
  type: 'object', additionalProperties: false,
  required: ['country', 'region', 'regionCode', 'place', 'postalCode', 'street', 'houseNumber', 'provenance'],
  properties: {
    country: { type: 'string', enum: ['US', 'GB', 'DE', 'FR', 'ES', 'NL', 'IT', 'CA', 'AU', 'JP'] },
    region: nullableText, regionCode: nullableText,
    place: { type: 'string', minLength: 1 }, postalCode: { type: 'string', minLength: 1 },
    street: { type: 'string', minLength: 1 }, houseNumber: { type: 'string', minLength: 1 },
    provenance: {
      type: 'object', additionalProperties: false, required: ['kind', 'datasetVersion', 'rowId'],
      properties: {
        kind: { enum: ['synthetic-format', 'linked-geography'] },
        datasetVersion: { enum: [null, DATASET_VERSION] }, rowId: nullableText,
      },
      allOf: [{
        if: { properties: { kind: { const: 'linked-geography' } }, required: ['kind'] },
        then: { properties: { datasetVersion: { const: DATASET_VERSION }, rowId: { type: 'string', pattern: '^(US|DE|FR):[1-9][0-9]*$' } } },
        else: { properties: { datasetVersion: { type: 'null' }, rowId: { type: 'null' } } },
      }],
    },
  },
};

const recipientProperties = {
  name: { type: 'string', minLength: 1 },
  email: { type: 'string', format: 'email', pattern: '^[^@]+@example\\.com$' },
  phone: { type: ['string', 'null'], pattern: '^(\\+1 202 555 01[0-9]{2}|\\+44 7700 900[0-9]{3})$' },
  address: { $ref: '#/$defs/address' },
};
const recipient = {
  type: 'object', additionalProperties: false,
  required: ['name', 'email', 'phone', 'address'], properties: recipientProperties,
};

const templateBodies = {
  recipient,
  'company-contact': {
    type: 'object', additionalProperties: false,
    required: ['company', 'name', 'email', 'phone', 'address'],
    properties: { company: { type: 'string', minLength: 1 }, ...recipientProperties },
  },
  'order-customer': {
    type: 'object', additionalProperties: false,
    required: ['orderId', 'customer', 'shippingAddress', 'currency', 'amountMinor', 'createdAt'],
    properties: {
      orderId: { type: 'string', pattern: '^test-order-[0-9a-f-]{36}$' },
      customer: { $ref: '#/$defs/recipient' }, shippingAddress: { $ref: '#/$defs/address' },
      currency: { enum: ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'JPY'] },
      amountMinor: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
};

/** Only fixed templates; no user Schema-to-data evaluation. Each download is self-contained. */
export function fixtureSchema(template: TemplateId, scope: 'single' | 'array' = 'single'): { [key: string]: JsonValue } {
  const body = templateBodies[template];
  if (!body) throw new Error('未知业务模板。');
  return structuredClone({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `urn:local:fixtures:${template}:${TEMPLATE_VERSION}:${scope}`,
    title: `${TEMPLATE_LABELS[template]}${scope === 'array' ? '数组' : ''} · ${TEMPLATE_VERSION}`,
    description: '仅检查结构、类型和明确格式；不证明地理一致、投递能力或真实实体不存在。',
    $defs: { address, recipient },
    ...(scope === 'array' ? { type: 'array', minItems: 1, maxItems: 1000, items: body } : body),
  });
}
