export const day = 86400000
export const dailyCreates = 100
export const defaultBudget = 25000

// A single conditional upsert reserves one request across concurrent Worker instances.
export async function reserve(env, creation = false) {
  const now = Date.now()
  const today = Math.floor(now / day)
  const limit = Number(env.MOCK_BUDGET)
  const row = await env.DB.prepare(
    `INSERT INTO usage_daily(day,used,created) VALUES (?,1,?)
    ON CONFLICT(day) DO UPDATE SET used=used+1, created=created+excluded.created
    WHERE used<? AND (excluded.created=0 OR created<?)
    RETURNING used,created`,
  )
    .bind(today, Number(creation), limit, dailyCreates)
    .first()
  const reset = (today + 1) * day
  if (row) return { ...row, limit, reset }
  const current = await env.DB.prepare('SELECT used,created FROM usage_daily WHERE day=?').bind(today).first()
  return { ...current, limit, reset, blocked: true }
}
