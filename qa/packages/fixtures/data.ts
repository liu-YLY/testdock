import metadata from '../../datasets/geonames-postal-v1/metadata.json';
import { DATASET_VERSION } from './types.ts';
import type { LinkedCountry, PostalPack } from './types.ts';

export const GEONAMES_METADATA = metadata;
const loaders = {
  US: () => import('../../datasets/geonames-postal-v1/US.json'),
  DE: () => import('../../datasets/geonames-postal-v1/DE.json'),
  FR: () => import('../../datasets/geonames-postal-v1/FR.json'),
};

export async function loadPostalPack(country: LinkedCountry): Promise<PostalPack> {
  const { default: pack } = await loaders[country]();
  if (pack.version !== DATASET_VERSION || pack.country !== country || pack.rows.length < 1 || pack.rows.length > 2000) {
    throw new Error('本站地域数据包不兼容或为空。');
  }
  // These are bundled, versioned files produced by the checksum-checked importer.
  return pack as PostalPack;
}

export function postalPackChecksum(country: LinkedCountry): string {
  const entry = metadata.countries.find((item) => item.country === country);
  if (!entry) throw new Error('缺少地域数据包清单。');
  return entry.transformedSha256;
}
