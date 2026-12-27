const fail = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
const day = 86400000
const encoder = new TextEncoder()

// Only the trusted edge supplies the source address. Never persist the address itself.
export async function authorizeCreate(req, env, verify = fetch) {
  const response = req.headers.get('X-TestDock-Challenge')
  const ip = req.headers.get('CF-Connecting-IP')
  if (!response || response.length > 2048 || !ip) return fail(403, '请重新完成人机验证。')
  const { secret } = JSON.parse(env.TURNSTILE)
  const check = await verify('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response, remoteip: ip }),
    signal: AbortSignal.timeout(8000),
  })
  if (!check.ok) return fail(503, '验证服务暂不可用，请稍后重试。')
  const result = await check.json()
  if (!result.success || result.hostname !== env.SITE_HOST || result.action !== 'mock_create')
    return fail(403, '验证已失效，请重新创建。')

  const today = Math.floor(Date.now() / day)
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const tag = await crypto.subtle.sign('HMAC', key, encoder.encode('create:' + today + ':' + ip))
  const source = btoa(String.fromCharCode(...new Uint8Array(tag)))
  const db = env.SESSIONS
  const [, slot] = await db.batch([
    db.prepare('DELETE FROM site_creates WHERE day < ?').bind(today),
    db
      .prepare(
        `INSERT INTO site_creates(day,source,used) VALUES (?,?,1)
      ON CONFLICT(day,source) DO UPDATE SET used=used+1 WHERE used<5 RETURNING used`,
      )
      .bind(today, source),
  ])
  if (!slot.results.length)
    return fail(429, '同一网络今天已创建 5 个地址，UTC 零点重置。仍可使用原地址或本地模拟。')
  return () =>
    db.prepare('UPDATE site_creates SET used=used-1 WHERE day=? AND source=?').bind(today, source).run()
}

// Keep the provider script out of the toolbox document and the login page.
export function challengeFrame(env) {
  const { sitekey } = JSON.parse(env.TURNSTILE)
  const nonce = crypto.randomUUID()
  return new Response(
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>验证创建请求</title><body style="margin:0"><div id="check"></div>
  <script nonce="${nonce}">
    function send(value) { parent.postMessage({kind:'mock_create',value},location.origin) }
    function start() {
      turnstile.render('#check', {
        sitekey: ${JSON.stringify(sitekey)}, action: 'mock_create', size: 'compact',
        callback: send, 'expired-callback': () => send(''), 'error-callback': () => send(''), 'timeout-callback': () => send('')
      })
      parent.postMessage({kind:'mock_create',ready:true},location.origin)
    }
  </script>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=start&render=explicit" defer></script></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`,
      },
    },
  )
}
