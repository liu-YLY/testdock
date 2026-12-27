import assert from 'node:assert/strict'
import { createFixtureConfig } from '../qa/packages/fixtures/config.ts'
import { generateFixtures } from '../qa/packages/fixtures/generate.ts'
import { COUNTRY_PRESETS, TEMPLATE_LABELS } from '../qa/packages/fixtures/presets.ts'
import { fixtureSchema } from '../qa/packages/fixtures/schemas.ts'
import { validateJsonSchema } from '../qa/packages/json-engine/schema.ts'
import { compareJson } from '../qa/packages/json-engine/diff.ts'
import { parseStrictJson } from '../qa/packages/json-engine/parse.ts'
import { parseInstant, timeBoundaries } from '../qa/apps/web/src/features/time/boundaries.ts'
import { readTables, reconcile } from '../qa/apps/web/src/features/csv/reconcile.ts'
let verified = 0
for (const { country, linked } of Object.values(COUNTRY_PRESETS)) {
  for (const template of Object.keys(TEMPLATE_LABELS)) {
    for (const addressMode of linked ? ['synthetic-format', 'linked-geography'] : ['synthetic-format']) {
      const config = createFixtureConfig({
        country,
        template,
        addressMode,
        quantity: 4,
        seed: 4827,
        referenceTime: '2026-12-25T00:00:00Z',
      })
      const { records } = await generateFixtures(config)
      for (const [kind, sample] of [
        ['single', records[0]],
        ['array', records],
      ]) {
        const result = validateJsonSchema(JSON.stringify(sample), JSON.stringify(fixtureSchema(template, kind)))
        assert.equal(result.status, 'valid', JSON.stringify({ country, template, addressMode, kind, result }))
        verified++
      }
    }
  }
}
console.log('PASS generated records and batches match their schema', verified)
assert.equal(parseStrictJson('{"a":1,"\\u0061":2}').ok, false)
assert.equal(parseStrictJson('9007199254740993').ok, false)
const comparison = compareJson('{"x":false,"id":"001"}', '{"x":0,"id":1}', { ignore: [] })
assert.equal(comparison.report.differences.length, 2)
assert.equal(parseInstant('-0.1', 'seconds'), -100)
assert.equal(parseInstant('123', 'milliseconds'), 123)
assert.throws(() => parseInstant('2025-02-29T00:00:00Z', 'iso'))
const { samples } = timeBoundaries('2026-11-01T06:00:00Z', 'iso', 1, 'America/New_York')
assert.match(samples[0].zoned, /01:59:59[.]999/)
assert.match(samples[0].zoned, /GMT-4/)
assert.match(samples[1].zoned, /01:00:00[.]000/)
assert.match(samples[1].zoned, /GMT-5/)
const csv = (text) => ({ text, delimiter: 'auto' })
const tables = readTables(
  csv('id;region;name\n01;A;"a;b"\n01;A;other\n02;B;\n;C;X'),
  csv('id,region,name\n01,A,dup\n02,B,X'),
)
const result = reconcile(tables, ['id', 'region'])
assert.deepEqual(result.issues.map((x) => x.kind).sort(), ['duplicate', 'empty'])
assert.deepEqual(
  result.changes.map((x) => x.key),
  [['02', 'B']],
)
assert.equal(result.changes[0].cells[0].left, '')
console.log('PASS strict JSON, value types, DST fold, mixed CSV delimiters and excluded keys')
import { nextRuns } from '../lib/cron.ts'
const from = new Date(2028, 1, 28, 23, 59, 47)
const last = nextRuns('0 0 L * *', from)
assert.equal(last[0].getTime(), +new Date(2028, 1, 29))
assert.equal(last[1].getTime(), +new Date(2028, 2, 31))
assert.equal(+nextRuns('*/15 0-6/2 * * 1-5', from)[0], +new Date(2028, 1, 29))
assert.equal(nextRuns('0 0 29 2 *', from).length, 10)
assert.throws(() => nextRuns('60 * * * *', from))
assert.throws(() => nextRuns('*/0 * * * *', from))
assert.throws(() => nextRuns('0 0 31 2 *', from))
console.log('PASS cron month end, step, sparse schedules and invalid expressions')
