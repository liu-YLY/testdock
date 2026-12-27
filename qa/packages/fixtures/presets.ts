import capabilities from './locale-capabilities.json';
import type { CountryCode, LocaleCapabilities, LocaleId } from './types.ts';

export interface CountryPreset {
  country: CountryCode;
  label: string;
  locale: LocaleId;
  currency: string;
  linked: boolean;
  phoneCapability: 'US-reserved-202-555-01xx' | 'GB-reserved-07700-900xxx' | 'not-provided';
  phoneLabel: string;
  localeCapabilities: LocaleCapabilities;
}

function preset(country: CountryCode, label: string, locale: LocaleId, currency: string, linked = false): CountryPreset {
  return {
    country, label, locale, currency, linked,
    phoneCapability: country === 'US' ? 'US-reserved-202-555-01xx' : country === 'GB' ? 'GB-reserved-07700-900xxx' : 'not-provided',
    phoneLabel: country === 'US' ? '保留样本 +1 202 555 0100–0199' : country === 'GB' ? '保留样本 +44 7700 900000–900999' : '首期未提供保留样本，phone 为 null',
    localeCapabilities: capabilities[locale],
  };
}

export const COUNTRY_PRESETS: Readonly<Record<CountryCode, CountryPreset>> = {
  US: preset('US', '美国', 'en_US', 'USD', true),
  GB: preset('GB', '英国', 'en_GB', 'GBP'),
  DE: preset('DE', '德国', 'de', 'EUR', true),
  FR: preset('FR', '法国', 'fr', 'EUR', true),
  ES: preset('ES', '西班牙', 'es', 'EUR'),
  NL: preset('NL', '荷兰', 'nl', 'EUR'),
  IT: preset('IT', '意大利', 'it', 'EUR'),
  CA: preset('CA', '加拿大', 'en_CA', 'CAD'),
  AU: preset('AU', '澳大利亚', 'en_AU', 'AUD'),
  JP: preset('JP', '日本', 'ja', 'JPY'),
};

export const TEMPLATE_LABELS = {
  recipient: '收货人',
  'company-contact': '公司联系人',
  'order-customer': '订单客户',
} as const;

export const SYNTHETIC_GEOGRAPHY_NOTICE = '合成格式：国家固定；地区、城市和邮编独立合成，不保证地域对应，也不保证可以投递。';
export const LINKED_GEOGRAPHY_NOTICE = '地域来自 GeoNames 同一来源记录；门牌和街道为合成。样本不代表全国覆盖，不保证可以投递。';
export const SYNTHETIC_NOTICE = '姓名、公司、门牌与街道是合成测试资料，可能与现实实体重合。邮箱使用 example.com；电话仅提供已指定的保留样本段。';
