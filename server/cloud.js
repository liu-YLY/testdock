import worker, { cleanup } from './worker.js'

export default { fetch: worker.fetch }

// One SQLite-backed alarm per deployment. No account-wide Cron Trigger required.
export class MockCleanup {
  constructor(state, env) {
    this.storage = state.storage
    this.db = env.DB
  }

  async fetch() {
    if ((await this.storage.getAlarm()) === null) await this.storage.setAlarm(Date.now() + 60_000)
    return new Response(null, { status: 204 })
  }

  async alarm() {
    await cleanup(this.db)
    const remaining = await this.db
      .prepare(
        'SELECT 1 FROM mocks UNION ALL SELECT 1 FROM usage_daily UNION ALL SELECT 1 FROM owner_daily LIMIT 1',
      )
      .first()
    if (remaining) await this.storage.setAlarm(Date.now() + 3_600_000)
  }
}
