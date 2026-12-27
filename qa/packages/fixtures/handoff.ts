import type { ToolHandoff } from '../contracts/index.ts';
import { TEMPLATE_LABELS } from './presets.ts';
import { fixtureSchema } from './schemas.ts';
import type { FixtureResult } from './types.ts';

export function fixtureHandoff(result: FixtureResult, selected: number, scope: 'single' | 'array'): ToolHandoff {
  const record = result.records[selected];
  if (!Number.isSafeInteger(selected) || !record) throw new Error('所选记录不存在。');
  return {
    target: 'schema', source: 'fixtures',
    left: JSON.stringify(scope === 'array' ? result.records : record, null, 2),
    schema: JSON.stringify(fixtureSchema(result.meta.template, scope)), private: false,
    label: `${TEMPLATE_LABELS[result.meta.template]} · ${scope === 'array' ? `${result.records.length} 条数组` : `第 ${selected + 1} 条`}`,
  };
}
