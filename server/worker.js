import { parseStrictJson } from '../qa/packages/json-engine/parse.ts'
import { responses, bodyLimit, callLimit } from '../src/mockRules.js'

import { day, reserve, dailyCreates } from './limits.js'
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
}
const reply = (status, data) => Response.json(data, { status, headers })
const error = (status, message) => reply(status, { error: message })
const denied = () => error(403, '地址不存在或密钥无效')
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)))
const digest = async (key) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))))

function limited(error, seconds, usage) {
  return Response.json(
    { error, usage },
    { status: 429, headers: { ...headers, 'Retry-After': String(seconds) } },
  )
}
function exhausted(usage) {
  if (usage.paused) return error(503, '公共 Mock 已暂停，仍可暂停、停用地址或使用本地模拟。')
  return limited(
    usage.used >= usage.limit
      ? '今日服务预算已用完，UTC 零点重置。本地模拟仍可用。'
      : '今日创建已达 ' + dailyCreates + ' 个，请使用已有地址。',
    Math.max(1, Math.ceil((usage.reset - Date.now()) / 1000)),
    usage,
  )
}
async function create(req, env, owner) {
  const db = env.DB
  if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error(415, '请提交 JSON')
  const max = 420000 // 3 × 64 KiB, including JSON string escaping and metadata
  if (Number(req.headers.get('Content-Length')) > max) return error(413, '配置过大')
  let size = 0
  const chunks = []
  for await (const chunk of req.body ?? []) {
    size += chunk.byteLength
    if (size > max) return error(413, '配置过大')
    chunks.push(chunk)
  }
  const parsed = parseStrictJson(await new Blob(chunks).text())
  if (!parsed.ok) return error(400, '配置格式有误')
  const { method, path, steps, hours = 24 } = parsed.value ?? {}
  if (owner && (!Number.isInteger(hours) || hours < 1 || hours > 168))
    return error(400, '站长地址有效期应为 1–168 小时')
  if (!['GET', 'POST'].includes(method) || typeof path !== 'string' || !/^\/[a-zA-Z0-9_/-]{1,255}$/.test(path))
    return error(400, '请检查请求方法和路径')
  if (!Array.isArray(steps) || !steps.length || steps.length > 3) return error(400, '请设置 1–3 个步骤')
  for (const x of steps) {
    if (
      !Number.isInteger(x?.code) ||
      !Object.hasOwn(responses, x.code) ||
      !Number.isInteger(x.delay) ||
      x.delay < 0 ||
      x.delay > 10000
    )
      return error(400, '状态码或延迟有误')
    if (typeof x.body !== 'string') return error(400, '请填写响应 JSON')
    const checked = parseStrictJson(x.body, bodyLimit)
    if (!checked.ok) return error(checked.issue.code === 'byte_limit' ? 413 : 400, checked.issue.message)
  }
  if (env.ALLOW_CREATE === 'cloud') {
    const alarm = env.CLEANUP.get(env.CLEANUP.idFromName('retention'))
    await alarm.fetch('https://cleanup.internal/')
  }
  const usage = await reserve(env, true, owner)
  if (usage.blocked) return exhausted(usage)
  const id = crypto.randomUUID(),
    manager = secret(),
    caller = env.ALLOW_CREATE === 'cloud' ? env.CALL_PREFIX + secret().slice(32) : secret(),
    expires = Date.now() + (owner ? hours * 3600000 : day)
  const rules = steps.map(({ code, delay, body }) => ({ code, delay, body }))
  const insert = db
    .prepare('INSERT INTO mocks(id,manager,caller,method,path,steps,expires) VALUES(?,?,?,?,?,?,?)')
    .bind(id, await digest(manager), await digest(caller), method, path, JSON.stringify(rules), expires)
  if (owner) await db.batch([insert, db.prepare('INSERT INTO owner_mocks(mock) VALUES (?)').bind(id)])
  else await insert.run()
  return reply(201, { id, owner, manager, caller, expires, logs: [], paused: false, usage })
}

async function manage(env, id, hash, req, params, isOwner) {
  const { method } = req
  const db = env.DB
  const owner = !!(await db.prepare('SELECT mock FROM owner_mocks WHERE mock=?').bind(id).first())
  if (owner && !isOwner) return denied()
  if (method === 'DELETE') {
    const deleted = await db
      .prepare('DELETE FROM mocks WHERE id=? AND manager=? RETURNING id')
      .bind(id, hash)
      .first()
    return deleted ? reply(200, { deleted: true }) : denied()
  }
  if (method === 'PATCH') {
    const state = params.get('state')
    if (!['paused', 'active'].includes(state)) return error(400, '请选择暂停或恢复')
    const row = await db.prepare('SELECT expires FROM mocks WHERE id=? AND manager=?').bind(id, hash).first()
    if (!row) return denied()
    if (row.expires <= Date.now()) return error(410, '地址已过期')
    const sql =
      state === 'paused'
        ? 'INSERT OR IGNORE INTO paused(mock) SELECT id FROM mocks WHERE id=?'
        : 'DELETE FROM paused WHERE mock=?'
    await db.prepare(sql).bind(id).run()
    return reply(200, { paused: state === 'paused' })
  }
  const after = params.get('after')
  if (
    after !== null &&
    (!/^(0|[1-9]\d*)$/.test(after) ||
      !Number.isSafeInteger(Number(after)) ||
      (!owner && Number(after) > callLimit))
  )
    return error(400, '调用序号有误')
  const cutoff = Date.now() - 7 * day
  const columns = after === null ? 'method,path,steps,expires,caller,' : ''
  const row = await db
    .prepare(
      `SELECT ${columns} EXISTS(SELECT 1 FROM paused WHERE mock=id) AS paused
    FROM mocks WHERE id=? AND manager=? AND expires>?`,
    )
    .bind(id, hash, cutoff)
    .first()
  if (!row) return denied()
  const callerKey = req.headers.get('X-Mock-Caller')
  if (callerKey && (await digest(callerKey)) !== row.caller) return denied()
  const usage = await reserve(env, false, owner)
  if (usage.blocked) return exhausted(usage)
  const { results } = await db
    .prepare('SELECT seq,at FROM calls WHERE mock=? AND seq>? AND at>? ORDER BY seq')
    .bind(id, Number(after), cutoff)
    .all()
  const data = { owner, paused: !!row.paused, logs: results, cutoff, usage }
  if (after === null)
    Object.assign(data, {
      method: row.method,
      path: row.path,
      expires: row.expires,
      steps: JSON.parse(row.steps),
    })
  return reply(200, data)
}

async function invoke(env, id, hash, path, method) {
  const db = env.DB
  const rule = await db
    .prepare(
      `SELECT steps,expires,method,EXISTS(SELECT 1 FROM owner_mocks WHERE mock=id) AS owner,EXISTS(SELECT 1 FROM paused WHERE mock=id) AS paused,
      EXISTS(SELECT 1 FROM calls WHERE mock=id AND seq=?) AS ended
      FROM mocks WHERE id=? AND caller=? AND path=?`,
    )
    .bind(callLimit, id, hash, path)
    .first()
  if (!rule) return denied()
  if (rule.method !== method) return error(405, '请求方法不匹配')
  const now = Date.now()
  if (rule.expires <= now) return error(410, '地址已过期')
  if (rule.paused) return error(423, '地址已暂停，请联系管理者恢复')
  if (!rule.owner && rule.ended) return error(429, '本轮次数已用完')
  const usage = await reserve(env, false, !!rule.owner, true)
  if (usage.blocked) return exhausted(usage)
  // Allocate and log in one statement. Failed authentication and rejected calls never advance a step.
  const allocate = db
    .prepare(
      `INSERT INTO calls(mock,seq,at)
    SELECT id, next, stamp FROM mocks CROSS JOIN
      (SELECT coalesce(max(seq),0)+1 AS next, CAST(unixepoch('subsec')*1000 AS INTEGER) AS stamp
       FROM calls WHERE mock=?)
    WHERE id=? AND expires>stamp AND next<=? AND NOT EXISTS(SELECT 1 FROM paused WHERE mock=id)
      AND NOT EXISTS(SELECT 1 FROM calls WHERE mock=id AND seq=next-30 AND at>stamp-10000)
    RETURNING seq`,
    )
    .bind(id, id, rule.owner ? Number.MAX_SAFE_INTEGER : callLimit)
  // Keep a rolling window without resetting the sequence or the burst limit.
  const hit = rule.owner
    ? (
        await db.batch([
          allocate,
          db
            .prepare('DELETE FROM calls WHERE mock=? AND seq <= (SELECT max(seq)-100 FROM calls WHERE mock=?)')
            .bind(id, id),
        ])
      )[0].results[0]
    : await allocate.first()
  if (!hit) {
    const last = await db.prepare('SELECT max(seq) AS seq FROM calls WHERE mock=?').bind(id).first()
    if (last.seq >= 30 && (rule.owner || last.seq < callLimit)) return limited('调用过于频繁，请稍后重试', 10)
    return error(429, '本轮已结束或次数已用完')
  }
  const steps = JSON.parse(rule.steps)
  const step = steps[Math.min(hit.seq, steps.length) - 1]
  if (step.delay) await new Promise((resolve) => setTimeout(resolve, step.delay))
  return new Response(step.body, {
    status: step.code,
    headers: { ...headers, 'X-Mock-Sequence': String(hit.seq) },
  })
}

export async function cleanup(db, now = Date.now()) {
  const cutoff = now - 7 * day
  await db.batch([
    db.prepare('DELETE FROM owner_daily WHERE day<?').bind(Math.floor(cutoff / day)),
    db.prepare('DELETE FROM usage_daily WHERE day<?').bind(Math.floor(cutoff / day)),
    db.prepare('DELETE FROM calls WHERE at<=?').bind(cutoff),
    db.prepare('DELETE FROM mocks WHERE expires<=?').bind(cutoff),
  ])
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const cloud = env.ALLOW_CREATE === 'cloud'
    if (cloud) {
      if (url.protocol !== 'https:' || url.host !== env.MOCK_HOST || !/^[a-f0-9]{32}$/.test(env.CALL_PREFIX))
        return denied()
      if (url.pathname.startsWith('/api/mock')) {
        const admin = req.headers.get('X-TestDock-Admin')
        if (!/^[a-f0-9]{64}$/.test(admin) || (await digest(admin)) !== env.ADMIN_SHA256) return denied()
      } else if (!url.pathname.startsWith('/m/')) return denied()
    } else if (env.ALLOW_CREATE !== 'local' || !['127.0.0.1', 'localhost'].includes(url.hostname))
      return denied()
    // Only the authenticated Web service can supply this live session reference.
    const ownerDigest = cloud && url.pathname.startsWith('/api/mock') && req.headers.get('X-TestDock-Owner')
    const owner =
      !!ownerDigest &&
      !!(await env.DB.prepare(
        'SELECT 1 FROM owner_sessions JOIN site_sessions USING(digest) WHERE digest=? AND expires>?',
      )
        .bind(ownerDigest, Date.now())
        .first())
    if (ownerDigest && !owner) return denied()
    const origin = req.headers.get('origin')
    if (origin && origin !== url.origin) return denied()
    const paused = cloud && env.MOCK_DISABLED === '1'
    if (
      paused &&
      req.method !== 'DELETE' &&
      !(req.method === 'PATCH' && url.searchParams.get('state') === 'paused')
    )
      return error(503, '云端 Mock 已暂停，仍可停用地址或使用本地模拟。')
    if (!(await env.TRAFFIC_LIMIT.limit({ key: owner ? 'owner' : 'mock' })).success)
      return limited('请求过于频繁，请稍后重试', 10)
    if (!Number.isSafeInteger(Number(env.MOCK_BUDGET)) || Number(env.MOCK_BUDGET) < 1)
      return error(503, '服务预算配置无效')
    if (cloud && url.pathname === '/api/mock/status' && req.method === 'GET') {
      if (!(await env.READ_LIMIT.limit({ key: 'status' })).success) return limited('请稍后再检查服务状态', 60)
      const today = Math.floor(Date.now() / day)
      const stats = await env.DB.prepare(
        `SELECT
        EXISTS(SELECT 1 FROM public_pause) AS paused,
        COALESCE((SELECT used FROM usage_daily WHERE day=?),0) AS used,
        COALESCE((SELECT created FROM usage_daily WHERE day=?),0) AS created,
        EXISTS(SELECT 1 FROM mocks WHERE expires<=?) OR EXISTS(SELECT 1 FROM calls WHERE at<=?)
        OR EXISTS(SELECT 1 FROM usage_daily WHERE day<?) AS overdue`,
      )
        .bind(today, today, Date.now() - 7 * day - 7200000, Date.now() - 7 * day - 7200000, today - 8)
        .first()
      return reply(200, {
        usage: {
          used: stats.used,
          created: stats.created,
          limit: Number(env.MOCK_BUDGET),
          reset: (today + 1) * day,
        },
        overdue: !!stats.overdue,
        publicPaused: !!stats.paused,
      })
    }
    if (url.pathname === (owner ? '/api/mock/owner' : '/api/mock') && req.method === 'POST') {
      if (!(await env.CREATE_LIMIT.limit({ key: owner ? 'owner' : 'create' })).success)
        return limited('创建过于频繁，请稍后重试', 60)
      return create(req, env, owner)
    }
    const key = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('Authorization'))
    if (!key) return denied()
    const hash = await digest(key[1])
    const admin = /^\/api\/mock\/([0-9a-f-]{36})$/.exec(url.pathname)
    if (admin) {
      if (!['GET', 'PATCH', 'DELETE'].includes(req.method))
        return error(405, '管理操作仅支持 GET、PATCH 和 DELETE')
      const limiter = req.method === 'GET' ? env.READ_LIMIT : env.CONTROL_LIMIT
      if (!(await limiter.limit({ key: admin[1] + ':' + hash })).success)
        return limited('管理请求过于频繁，请稍后重试', 60)
      return manage(env, admin[1], hash, req, url.searchParams, owner)
    }
    const call = /^\/m\/([0-9a-f-]{36})(\/.+)$/.exec(url.pathname)
    if (cloud && !key[1].startsWith(env.CALL_PREFIX)) return denied()
    if (!call) return error(404, '地址有误')
    if (!(await env.CALL_LIMIT.limit({ key: call[1] + ':' + hash })).success)
      return limited('调用过于频繁，请稍后重试', 10)
    return invoke(env, call[1], hash, call[2], req.method)
  },
  scheduled(_event, env) {
    return cleanup(env.DB)
  },
}
