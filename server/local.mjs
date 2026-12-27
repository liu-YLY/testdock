import { defaultBudget } from './limits.js'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import { Miniflare } from 'miniflare'

const limiter = (namespace, limit, period) => ({ type: 'rate-limit', namespace, simple: { limit, period } })
export async function startMock(persist = false, budget = process.env.TESTDOCK_MOCK_BUDGET ?? defaultBudget) {
  const bundle = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      lib: { entry: 'server/worker.js', formats: ['es'] },
    },
  })
  const runtime = new Miniflare({
    logRequests: false,
    enableDevRegistry: false,
    host: '127.0.0.1',
    cf: false,
    telemetry: { enabled: false },
    resourcePersistencePath: persist ? resolve('.mock-state') : undefined,
    workers: [
      {
        config: {
          name: 'testdock',
          compatibilityDate: '2025-09-01',
          manifest: {
            mainModule: 'worker.mjs',
            modules: { 'worker.mjs': { type: 'esm', contents: bundle[0].output[0].code } },
          },
          env: {
            ALLOW_CREATE: { type: 'text', value: 'local' },
            DB: { type: 'd1', id: 'mock' },
            MOCK_BUDGET: { type: 'text', value: String(budget) },
            TRAFFIC_LIMIT: limiter('1001', 180, 10),
            CREATE_LIMIT: limiter('1002', 10, 60),
            READ_LIMIT: limiter('1003', 20, 60),
            CALL_LIMIT: limiter('1004', 30, 10),
            CONTROL_LIMIT: limiter('1005', 10, 60),
          },
        },
      },
    ],
  })
  try {
    const db = await runtime.getD1Database('DB')
    for (const file of ['./schema.sql', './site/session.sql', './site/owner.sql']) {
      const schema = await readFile(new URL(file, import.meta.url), 'utf8')
      await db.exec(schema.replaceAll('\n', ' ').replaceAll(';', ';\n').trim())
    }
    const worker = await runtime.getWorker()
    const clean = () => worker.scheduled({ cron: '0 * * * *' })
    await clean()
    const timer = setInterval(clean, 3600000)
    timer.unref()
    return {
      runtime,
      db,
      clean,
      close() {
        clearInterval(timer)
        return runtime.dispose()
      },
    }
  } catch (e) {
    await runtime.dispose()
    throw e
  }
}
