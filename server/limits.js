export const day = 86400000
export const dailyCreates = 100
export const defaultBudget = 25000

// A single conditional upsert reserves one request across concurrent Worker instances.
export async function reserve(env, creation = false, owner = false, call = false) {
  const now = Date.now()
  const today = Math.floor(now / day)
  const limit = Number(env.MOCK_BUDGET)
  if (owner) {
    const stats = await env.DB.prepare(
      `INSERT INTO owner_daily(day,used,created,called) VALUES (?,1,?,?)
      ON CONFLICT(day) DO UPDATE SET used=used+1,created=created+excluded.created,called=called+excluded.called
      RETURNING used,created,called`,
    )
      .bind(today, Number(creation), Number(call))
      .first()
    return { ...stats, owner: true, limit: null, reset: (today + 1) * day }
  }
  const row = await env.DB.prepare(
    `INSERT INTO usage_daily(day,used,created) SELECT ?,1,? WHERE NOT EXISTS (SELECT 1 FROM public_pause)
    ON CONFLICT(day) DO UPDATE SET used=used+1, created=created+excluded.created
    WHERE used<? AND (excluded.created=0 OR created<?)
    RETURNING used,created`,
  )
    .bind(today, Number(creation), limit, dailyCreates)
    .first()
  const reset = (today + 1) * day
  if (row) return { ...row, limit, reset }
  if (await env.DB.prepare('SELECT id FROM public_pause').first()) return { blocked: true, paused: true }
  const current = await env.DB.prepare('SELECT used,created FROM usage_daily WHERE day=?').bind(today).first()
  return { ...current, limit, reset, blocked: true }
}
