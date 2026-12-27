import { FORMAT_OUTPUT_BYTE_LIMIT } from '@/qa/packages/json-engine/types'
import { parseTable, readTables, reconcile } from 'features/csv/reconcile.ts'
self.onmessage = ({ data: { left, right, keys, convert } }) => {
  try {
    if (convert) {
      const { headers, rows } = parseTable(convert)
      // Column names repeat in every JSON object. A small table can expand past the output limit.
      let bytes = 2
      const utf8 = new TextEncoder()
      const lines = rows.map((row, index) => {
        const line = JSON.stringify(Object.fromEntries(headers.map((key, i) => [key, row.values[i]])))
        bytes += utf8.encode(line).length + (index ? 2 : 0)
        if (bytes > FORMAT_OUTPUT_BYTE_LIMIT)
          throw new Error('转换结果超过 8 MiB，请减少列数、缩短表头或拆分表格。')
        return line
      })
      postMessage({ result: { text: '[' + lines.join(',\n') + ']', count: rows.length } })
      return
    }
    const tables = readTables(left, right)
    if (!keys) {
      postMessage({
        metadata: { columns: tables.left.headers.filter((k) => tables.right.headers.includes(k)) },
      })
      return
    }
    const result = reconcile(tables, keys)
    const partial = result.issues.length > 0
    const skipped = []
    if (partial) {
      const duplicates = new Set(
        result.issues.filter((x) => x.kind === 'duplicate').map((x) => JSON.stringify(x.key)),
      )
      for (const side of ['left', 'right']) {
        const t = tables[side],
          cols = keys.map((k) => t.headers.indexOf(k))
        for (const row of t.rows) {
          const key = cols.map((i) => row.values[i])
          const empty = key.some((v) => !v.trim())
          if (empty || duplicates.has(JSON.stringify(key)))
            skipped.push({ side, number: row.number, reason: empty ? '空键' : '键不唯一', values: row.values })
        }
      }
    }
    postMessage({ result: { ...result, partial, skipped } })
  } catch (e) {
    postMessage({ kind: 'error', message: e.message })
  }
}
