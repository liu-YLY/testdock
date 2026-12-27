// This entry is selected only when explicitly building the public site.
import { bridge, health } from './web.mjs'
export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.protocol !== 'https:' || url.host !== env.SITE_HOST) return new Response(null, { status: 403 })
    if (req.method === 'HEAD' && url.pathname === '/api/health') return health(req, env, false)
    const origin = req.headers.get('Origin')
    if (origin ? origin !== url.origin : req.method !== 'GET') return new Response(null, { status: 403 })
    return bridge(req, env, url)
  },
}
