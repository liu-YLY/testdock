import type { Faker, FakerOptions } from '@faker-js/faker';
import type { LocaleId } from './types.ts';

// Public per-locale exports bring only that preset's locale/fallback data into its chunk.
// A runtime import from @faker-js/faker's root would pull in the full collection.
const loaders = {
  en_US: () => import('@faker-js/faker/locale/en_US'),
  en_GB: () => import('@faker-js/faker/locale/en_GB'),
  de: () => import('@faker-js/faker/locale/de'),
  fr: () => import('@faker-js/faker/locale/fr'),
  es: () => import('@faker-js/faker/locale/es'),
  nl: () => import('@faker-js/faker/locale/nl'),
  it: () => import('@faker-js/faker/locale/it'),
  en_CA: () => import('@faker-js/faker/locale/en_CA'),
  en_AU: () => import('@faker-js/faker/locale/en_AU'),
  ja: () => import('@faker-js/faker/locale/ja'),
} satisfies Record<LocaleId, () => Promise<{ faker: Faker }>>;

export async function createJobFaker(locale: LocaleId, seed: number): Promise<Faker> {
  const { faker: preset } = await loaders[locale]();
  // rawDefinitions is the preset's merged, ordered fallback definition set.
  // Clone instead of seeding or sharing the module's singleton RNG across jobs.
  const Constructor = preset.constructor as new (options: FakerOptions) => Faker;
  return new Constructor({ locale: preset.rawDefinitions, seed });
}
