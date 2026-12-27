import { COUNTRY_PRESETS, TEMPLATE_LABELS } from './presets.ts';
import { DATASET_VERSION, FAKER_VERSION, GENERATOR_VERSION, MANIFEST_VERSION, TEMPLATE_VERSION } from './types.ts';
import type { AddressMode, CountryCode, FixtureConfig, TemplateId } from './types.ts';

export const MAX_CONFIG_BYTES = 16_384;
const FIELDS = [
  'manifestVersion', 'generatorVersion', 'fakerVersion', 'templateVersion', 'template', 'country', 'locale',
  'addressMode', 'datasetVersion', 'seed', 'quantity', 'referenceTime',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeReferenceTime(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    throw new Error('基准时间须为 UTC ISO 时间，例如 2026-11-11T12:00:00.000Z。');
  }
  const expected = value.includes('.') ? value : value.replace('Z', '.000Z');
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== expected || date.getTime() < 0) {
    throw new Error('基准时间无效，须为 1970 年起的有效 UTC 日期。');
  }
  return expected;
}

export function validateFixtureConfig(value: unknown): FixtureConfig {
  if (!isRecord(value)) throw new Error('配置须为一个 JSON 对象。');
  const keys = Object.keys(value);
  if (keys.length !== FIELDS.length || keys.some((key) => !FIELDS.includes(key as typeof FIELDS[number]))) {
    throw new Error('配置包含未知字段或缺少必要字段；只接受本工具导出的固定配置。');
  }
  if (value.manifestVersion !== MANIFEST_VERSION || value.generatorVersion !== GENERATOR_VERSION || value.fakerVersion !== FAKER_VERSION || value.templateVersion !== TEMPLATE_VERSION) {
    throw new Error('配置版本与当前生成器、模板或 Faker 不兼容。请使用匹配的工具版本。');
  }
  if (typeof value.country !== 'string' || !Object.hasOwn(COUNTRY_PRESETS, value.country)) throw new Error('未知国家预设。');
  const country = value.country as CountryCode;
  const preset = COUNTRY_PRESETS[country];
  if (value.locale !== preset.locale) throw new Error('locale 必须与国家预设匹配，不能通过 locale 改变国家。');
  if (typeof value.template !== 'string' || !Object.hasOwn(TEMPLATE_LABELS, value.template)) throw new Error('未知业务模板。');
  if (value.addressMode !== 'synthetic-format' && value.addressMode !== 'linked-geography') throw new Error('未知地址模式。');
  if (value.addressMode === 'linked-geography' && !preset.linked) throw new Error('该国家尚无地域关联数据包；请明确切换为合成格式。');
  const datasetVersion = value.addressMode === 'linked-geography' ? DATASET_VERSION : null;
  if (value.datasetVersion !== datasetVersion) throw new Error('地址数据包版本不兼容或与所选模式不符。');
  if (typeof value.quantity !== 'number' || !Number.isSafeInteger(value.quantity) || value.quantity < 1 || value.quantity > 1000) throw new Error('数量须为 1–1000 的整数。');
  if (typeof value.seed !== 'number' || !Number.isSafeInteger(value.seed) || value.seed < 0 || value.seed > 0xffff_ffff) throw new Error('Seed 须为 0–4294967295 的整数。');
  return {
    manifestVersion: MANIFEST_VERSION, generatorVersion: GENERATOR_VERSION,
    fakerVersion: FAKER_VERSION, templateVersion: TEMPLATE_VERSION,
    template: value.template as TemplateId, country, locale: preset.locale,
    addressMode: value.addressMode, datasetVersion, quantity: value.quantity, seed: value.seed,
    referenceTime: normalizeReferenceTime(value.referenceTime),
  };
}

export function createFixtureConfig(options: {
  seed: number;
  referenceTime: string;
  country?: CountryCode;
  template?: TemplateId;
  addressMode?: AddressMode;
  quantity?: number;
}): FixtureConfig {
  const country = options.country ?? 'US';
  const addressMode = options.addressMode ?? 'synthetic-format';
  return validateFixtureConfig({
    manifestVersion: MANIFEST_VERSION, generatorVersion: GENERATOR_VERSION,
    fakerVersion: FAKER_VERSION, templateVersion: TEMPLATE_VERSION,
    country, locale: COUNTRY_PRESETS[country]?.locale,
    template: options.template ?? 'recipient', addressMode,
    datasetVersion: addressMode === 'linked-geography' ? DATASET_VERSION : null,
    quantity: options.quantity ?? 10, seed: options.seed, referenceTime: options.referenceTime,
  });
}

/** Bound the original text before JSON.parse, then whitelist every field. */
export function importFixtureConfig(text: string): FixtureConfig {
  if (text.length > MAX_CONFIG_BYTES || new TextEncoder().encode(text).byteLength > MAX_CONFIG_BYTES) throw new Error('配置文件超过 16 KiB 上限。');
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('配置不是合法 JSON。'); }
  return validateFixtureConfig(value);
}

export function exportFixtureConfig(config: FixtureConfig): string {
  return JSON.stringify(validateFixtureConfig(config), null, 2);
}

export function configFromMeta(meta: FixtureConfig): FixtureConfig {
  return validateFixtureConfig(Object.fromEntries(FIELDS.map((key) => [key, meta[key]])));
}
