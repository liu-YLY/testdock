import { expiredResponse } from './SiteSession'
import React, { useState, useContext, useEffect } from 'react'
import { budgetWarning } from './serviceUsage'
import { useWatch } from './useWatch'
import { B, Copy, Dialog, Alert, Session, Select } from './shared'
import { bodyLimit, callLimit } from './mockRules'
import './mock.css'

export const cloudOrigin = import.meta.env.TESTDOCK_ORIGIN
const api = '/api/mock'
const site = ['restricted', 'public-site'].includes(import.meta.env.MODE)
const client = cloudOrigin ? { 'X-TestDock-Client': site ? 'site' : 'preview' } : {}
const auth = (key) => ({ Authorization: 'Bearer ' + key })
const endpoint = (id, path) => (cloudOrigin || location.origin) + '/m/' + id + path
const stamp = (ms) =>
  new Date(ms).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
async function request(url, method, key, { data, caller, signal, proof, owner } = {}) {
  const res = await fetch(url, {
    method,
    signal,
    cache: 'no-store',
    redirect: 'error',
    credentials: site ? 'same-origin' : 'omit',
    headers: {
      ...client,
      ...(owner ? { 'X-TestDock-Mode': 'owner' } : {}),
      ...(proof ? { 'X-TestDock-Challenge': proof } : {}),
      ...(key
        ? { ...auth(key), ...(caller && { 'X-Mock-Caller': caller }) }
        : { 'Content-Type': 'application/json' }),
    },
    body: data && JSON.stringify(data),
  })
  if (expiredResponse(res))
    throw Object.assign(Error('访问已受限，请在新标签页重新验证口令。'), { status: 403 })
  if (!res.ok && !res.headers.get('Content-Type')?.includes('application/json'))
    throw Object.assign(Error('服务不可用（HTTP ' + res.status + '），请稍后重试或切回本地模拟。'), {
      status: res.status,
    })
  if (!res.headers.get('Content-Type')?.includes('application/json'))
    throw Error('当前站点未接入 Mock 服务，可切回本地模拟。')
  const value = await res.json()
  if (!res.ok) throw Object.assign(Error(value.error), { status: res.status, usage: value.usage })
  return value
}

export function useHttp(scene, index, run, restore, remote) {
  const { ask, toast, owner, setOwner } = useContext(Session)
  useEffect(() => {
    if (import.meta.env.MODE !== 'public-site' || !remote) return
    let current = true
    const check = async () => {
      try {
        const res = await fetch('/auth/owner', { cache: 'no-store' })
        const state = res.ok && (await res.json())
        if (current) setOwner(!!state.owner)
      } catch {
        if (current) setOwner(false)
      }
    }
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('testdock-session')
    channel?.addEventListener('message', check)
    check()
    return () => {
      current = false
      channel?.close()
    }
  }, [remote, setOwner])
  const [links, setLinks] = useState({})
  const [busy, setBusy] = useState('')
  const [messages, setMessages] = useState({})
  const [usage, setUsage] = useState(null)
  const [health, setHealth] = useState('')
  const [offline, setOffline] = useState(false)
  const [now, tick] = useState(Date.now)
  const key = index + '-' + scene.run
  useEffect(() => {
    if (!owner)
      setLinks((prev) => Object.fromEntries(Object.entries(prev).filter(([, entry]) => !entry?.owner)))
    setUsage(null)
    setOffline(false)
    setHealth('')
  }, [owner])
  const link = links[key]?.owner && !owner ? null : links[key]
  const expired = link && link.expires <= now
  useEffect(() => {
    tick(Date.now())
    if (!link) return
    const timer = setTimeout(() => tick(Date.now()), Math.max(0, link.expires - Date.now()))
    return () => clearTimeout(timer)
  }, [link?.expires])
  useEffect(() => {
    if (!usage) return
    const timer = setTimeout(() => setUsage(null), Math.max(0, usage.reset - Date.now()))
    return () => clearTimeout(timer)
  }, [usage?.reset])
  const metered = usage && !usage.owner && !(link?.owner || (!link && owner))
  const exhausted = metered && usage.used >= usage.limit
  const conserve = metered && usage.used * 100 >= usage.limit * 95
  const limit = !link?.owner && link?.logs.at(-1)?.seq === callLimit
  const patch = (value, target = key) => setLinks((prev) => ({ ...prev, [target]: value }))
  const message = (text) => setMessages((prev) => ({ ...prev, [key]: text }))
  const watch = useWatch(
    link?.id,
    !!(remote && link && !expired && !limit && !link.paused && !conserve && !offline),
    refresh,
    !!busy,
  )
  async function execute(label, fn) {
    if (watch.reading || busy) return
    setBusy(label)
    message('')
    try {
      await fn()
    } catch (e) {
      if (site && (e.status >= 500 || e instanceof TypeError)) {
        setOffline(true)
        setHealth('云端连接异常，请检查状态或切回本地模拟')
      }
      if (e.usage) setUsage(e.usage)
      if (e.status) watch.stop()
      message(e instanceof TypeError ? '无法连接 Mock 服务，请检查网络或切回本地模拟。' : e.message)
    } finally {
      setBusy('')
    }
  }
  async function refresh(signal) {
    const after = link.logs.at(-1)?.seq ?? 0
    let delta
    try {
      delta = await request(api + '/' + link.id + '?after=' + after, 'GET', link.manager, { signal })
    } catch (e) {
      if (!signal?.aborted && e.usage) setUsage(e.usage)
      throw e
    }
    if (signal?.aborted) return
    setUsage(delta.usage)
    const retained = link.logs.filter((x) => x.at > delta.cutoff)
    const logs = retained.concat(delta.logs).slice(-100)
    const checked = Date.now()
    setLinks((previous) => {
      const current = previous[key]
      if (current?.id !== link.id) return previous
      // A reader can select an older response while the request is in flight.
      const chosen = current.logs[current.selection]
      const keep = signal || current.selection !== link.selection
      const selection = keep && chosen && logs.includes(chosen) ? logs.indexOf(chosen) : undefined
      return { ...previous, [key]: { ...current, logs, selection, paused: delta.paused, checked } }
    })
    message('')
  }
  function togglePause() {
    const next = link.paused ? 'active' : 'paused'
    const action = () =>
      execute('更新中…', async () => {
        watch.stop()
        const result = await request(api + '/' + link.id + '?state=' + next, 'PATCH', link.manager)
        patch({ ...link, paused: result.paused })
        toast(result.paused ? '已阻止新调用，记录保留' : '已恢复调用，按原顺序继续')
      })
    if (link.paused) action()
    else
      ask(
        '暂停此地址的调用？',
        '新的请求将返回 423，不推进响应步骤。已接收的请求继续执行，地址到期时间不变。',
        action,
        '确认暂停',
      )
  }
  function create(proof, hours) {
    const { method, path } = scene
    const tooBig = run.steps.findIndex((x) => new TextEncoder().encode(x.body).length > bodyLimit)
    if (tooBig >= 0) return message('步骤 ' + (tooBig + 1) + ' 的响应超过 64 KiB。请缩小正文或使用本地模拟。')
    const submit = () =>
      execute('创建中…', async () => {
        const created = await request(api, 'POST', null, {
          proof,
          owner,
          data: { method, path, steps: run.steps, hours },
        })
        setUsage(created.usage)
        patch({ ...created, checked: Date.now() })
      })
    if (site) return submit()
    ask(
      cloudOrigin ? '创建云端 HTTP 地址？' : '创建本机 HTTP 地址？',
      (cloudOrigin
        ? '将本轮方法、路径和响应规则上传至 Cloudflare D1。持调用密钥者可从公网调用。'
        : '将本轮方法、路径和响应规则提交到本机服务。') +
        '地址 24 小时有效，最多调用 100 次。记录保留 7 天，规则在到期 7 天后清理。请勿使用敏感数据。',
      submit,
      '确认创建',
    )
  }
  function test() {
    execute('调用中…', async () => {
      const res = await fetch('/m/' + link.id + scene.path, {
        method: scene.method,
        headers: { ...client, ...auth(link.caller) },
        cache: 'no-store',
        credentials: site ? 'same-origin' : 'omit',
        redirect: 'error',
      })
      if (expiredResponse(res))
        throw Object.assign(Error('请重新验证口令，返回后先刷新记录。'), { status: 401 })
      const seq = res.headers.get('X-Mock-Sequence')
      if (!seq) {
        const value = res.headers.get('Content-Type')?.includes('application/json') ? await res.json() : {}
        if (res.status === 423) patch({ ...link, paused: true })
        throw Object.assign(Error(value.error || '调用被拒绝，请手动刷新。'), {
          status: res.status,
          usage: value.usage,
        })
      }
      await res.text()
      try {
        await refresh()
      } catch (e) {
        e.message = '第 ' + seq + ' 次调用已执行，记录未更新。' + e.message
        throw e
      }
    })
  }
  function remove() {
    ask(
      '停用并删除地址？',
      '立即删除服务端规则和调用记录，恢复码同时失效。本地模拟保留。',
      () =>
        execute('停用中…', async () => {
          watch.stop()
          await request(api + '/' + link.id, 'DELETE', link.manager)
          patch(null)
          toast('已停用并删除地址')
        }),
      '确认停用',
    )
  }
  function recover(code) {
    execute('恢复中…', async () => {
      if (!/^[\da-f-]{36}\.[\da-f]{64}\.[\da-f]{64}$/.test(code))
        throw Error('恢复码格式不正确，请复制完整内容。')
      const [id, manager, caller] = code.split('.')
      const value = await request(api + '/' + id, 'GET', manager, { caller })
      setUsage(value.usage)
      const existing = Object.keys(links).find((k) => links[k]?.id === id)
      const target = restore(value, existing)
      patch(
        {
          id,
          manager,
          caller,
          owner: value.owner,
          paused: value.paused,
          logs: value.logs,
          expires: value.expires,
          checked: Date.now(),
        },
        target,
      )
      toast('已恢复 HTTP 场景')
    })
  }
  return {
    link,
    expired,
    limit,
    owner,
    usage,
    exhausted,
    conserve,
    offline,
    health,
    check: () =>
      execute('检查中…', async () => {
        setHealth('')
        const info = await request(api + '/status', 'GET')
        setOffline(false)
        setUsage(info.usage)
        setHealth(
          (info.overdue
            ? '清理任务延迟，请检查云端服务'
            : info.publicPaused
              ? '公共 Mock 已暂停，站长服务独立运行'
              : '服务可用，未发现超期积压') +
            ' · ' +
            stamp(Date.now()),
        )
      }),
    watch,
    togglePause,
    busy,
    error: messages[key],
    message,
    create,
    remove,
    test,
    recover,
    refresh: () => execute('刷新中…', refresh),
    select: (i) => patch({ ...link, selection: i }),
  }
}

export function HttpPanel({ http, scene }) {
  const { link, busy, error, expired, limit, usage, watch } = http
  const [verify, setVerify] = useState(false)
  const [recovering, show] = useState(false)
  const [code, input] = useState('')
  const url = link && endpoint(link.id, scene.path)
  const count = link?.logs.at(-1)?.seq || 0
  const close = () => {
    if (busy) return
    show(false)
    input('')
    http.message('')
  }
  return (
    <div className="http-panel">
      {verify &&
        (http.owner ? (
          <OwnerCreate close={() => setVerify(false)} submit={http.create} />
        ) : (
          <CreateDialog close={() => setVerify(false)} submit={http.create} />
        ))}
      {!link ? (
        <>
          <div className="url">
            <b>{scene.method}</b>
            <code>{scene.path}</code>
            <small>未创建地址</small>
          </div>
          <div className="between http-info">
            <div>
              <b>{http.owner ? '站长专属 · 独立计量' : cloudOrigin ? '云端联调 · Cloudflare' : '本机联调'}</b>
              <p>
                {http.owner
                  ? '有效期可选 1–168 小时，无累计调用上限。保留最近 100 条记录。'
                  : (cloudOrigin ? '公网调用需携带密钥。' : '仅本机程序可调用。') +
                    '有效期 24 小时，每轮 100 次，每步正文最多 64 KiB。'}
              </p>
            </div>
            <div className="actions">
              <B
                c="flat"
                on={() => {
                  http.message('')
                  show(true)
                }}
                disabled={!!busy}
              >
                恢复地址
              </B>
              <B
                c="primary"
                i="add"
                on={() => (site ? setVerify(true) : http.create())}
                disabled={!!busy || !!http.exhausted || http.offline}
              >
                {busy || '创建云端地址'}
              </B>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="url">
            <b>{scene.method}</b>
            <code>{url}</code>
            <Copy v={url} c="flat" label="复制地址">
              复制地址
            </Copy>
          </div>
          <div className="between http-info">
            <div className="http-meter">
              <b>
                {expired
                  ? '已过期'
                  : link.paused
                    ? '已暂停调用'
                    : limit
                      ? '次数已用完'
                      : link.owner
                        ? '站长地址 · 已调用 ' + count + ' 次'
                        : '剩余 ' + (callLimit - count) + ' 次'}
              </b>
              {!link.owner && <meter min="0" max={callLimit} value={callLimit - count} aria-label="剩余次数" />}
              <small>{stamp(link.expires)} 到期</small>
            </div>
            <div className="actions">
              {!expired && !limit && (
                <>
                  <Copy v={link.caller} c="flat" label="复制调用密钥">
                    复制调用密钥
                  </Copy>
                  <Copy
                    v={`curl -i -X ${scene.method} '${url}' -H 'Authorization: Bearer ${link.caller}'`}
                    c=""
                    label="复制 cURL"
                  >
                    复制 cURL
                  </Copy>
                </>
              )}
              {!expired && !limit && (
                <B c="flat" disabled={!!busy || watch.reading} on={http.togglePause}>
                  {link.paused ? '恢复调用' : '暂停调用'}
                </B>
              )}
              <B c="flat red" disabled={!!busy || watch.reading} on={http.remove}>
                停用
              </B>
            </div>
          </div>
          <div className="http-tip">
            <span>cURL 含调用密钥。刷新前请保存恢复码，仅供本人管理。</span>
            <Copy v={[link.id, link.manager, link.caller].join('.')} c="flat" label="复制恢复码">
              复制恢复码
            </Copy>
          </div>
        </>
      )}
      {site && (
        <div className="service-budget">
          <B c="flat" on={http.check} disabled={!!busy || watch.reading}>
            检查服务状态
          </B>
          <span role="status">{http.health || '手动查看当日用量与清理状态'}</span>
        </div>
      )}
      {usage?.owner && http.owner && (
        <div className="service-budget">
          <b>站长今日用量 {usage.used}</b>
          <span>
            已创建 {usage.created} 个 · 调用 {usage.called} 次
          </span>
          <a href="/owner" target="_blank" rel="noopener noreferrer">
            站长控制台 ↗
          </a>
        </div>
      )}
      {usage && !usage.owner && (
        <div className={'service-budget' + (http.exhausted ? ' exhausted' : '')}>
          <span>
            {http.owner ? '公共服务今日用量' : '今日服务用量'}{' '}
            <b>
              {usage.used.toLocaleString('en-US')} / {usage.limit.toLocaleString('en-US')}
            </b>
          </span>
          <span>已创建 {usage.created} 个地址</span>
          <span>UTC 零点重置</span>
          <details className="usage-help">
            <summary>如何计数</summary>
            <p>
              创建地址、调用、读取各计 1 次。页面「调用一次」会再读取记录，共计 2
              次。按最近一次查询显示本站用量。暂停、恢复调用和停用不扣日预算。
            </p>
          </details>
          {!http.owner && budgetWarning(usage) && <strong role="status">{budgetWarning(usage)}</strong>}
        </div>
      )}
      {error && !recovering && <Alert>{error}</Alert>}
      {site && error?.includes('重新验证口令') && (
        <a href="/unlock" target="_blank" rel="noopener noreferrer" className="underline">
          重新验证后返回此页
        </a>
      )}
      {recovering && (
        <Dialog title="恢复 HTTP 地址" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              http.recover(code.trim())
            }}
          >
            <p>输入{cloudOrigin ? '云端' : '本机服务'}签发的恢复码，取回规则和近 7 天调用记录。</p>
            <input
              aria-label="恢复码"
              type="password"
              value={code}
              autoComplete="off"
              required
              placeholder="粘贴恢复码"
              onChange={(e) => input(e.target.value)}
            />
            {error && <Alert>{error}</Alert>}
            <div className="end">
              <B on={close}>取消</B>
              <button className="primary" disabled={!!busy}>
                {busy || '确认恢复'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  )
}

function countdown(ms) {
  const seconds = Math.ceil(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export function WatchBar({ http }) {
  const { watch: w, link, expired, limit, exhausted } = http
  const running = w.kind === 'running'
  const paused = w.kind === 'paused'
  const reason = expired
    ? '地址已过期'
    : limit
      ? '本轮已用完'
      : link.paused
        ? '调用已暂停，恢复后可重新监听'
        : exhausted
          ? '服务预算已用完'
          : http.offline
            ? '连接异常，已暂停监听。检查服务状态后可重新开启。'
            : http.conserve
              ? '为保留用量，自动监听已暂停，请手动刷新。'
              : !w.supported
                ? '此浏览器不支持跨标签页协调，请手动刷新。'
                : ''
  return (
    <div className={'watch-bar ' + w.kind}>
      <div>
        <b>{reason || (running ? '正在监听' : paused ? '已暂停监听' : '手动刷新')}</b>
        {(running || paused) && <strong>剩余 {countdown(w.left)}</strong>}
        {!reason && (
          <small>
            {w.failures && running
              ? '查询失败 ' + w.failures + '/3，下次自动重试'
              : w.note ||
                (running ? '每 15 秒查询一次' : '每 15 秒一次，预计最多 ' + Number(w.minutes) * 4 + ' 次查询')}
          </small>
        )}
      </div>
      {!reason && (
        <div className="actions">
          {running || paused ? (
            <>
              <B c="flat" on={w.stop}>
                停止监听
              </B>
              {running ? (
                <B on={w.pause}>暂停监听</B>
              ) : (
                <B on={w.start} disabled={!!http.busy}>
                  恢复监听
                </B>
              )}
            </>
          ) : (
            <>
              <Select
                label="监听时长"
                items={{ 1: '1 分钟', 3: '3 分钟', 5: '5 分钟' }}
                v={w.minutes}
                on={w.setMinutes}
              />
              <B i="play" on={w.start} disabled={!!http.busy || w.kind === 'starting'}>
                开始监听
              </B>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function OwnerCreate({ close, submit }) {
  const [hours, set] = useState('24')
  return (
    <Dialog title="创建站长地址" close={close}>
      <form
        className="owner-create"
        onSubmit={(e) => {
          e.preventDefault()
          close()
          submit(undefined, Number(hours))
        }}
      >
        <p>
          方法、路径和响应规则将上传至 Cloudflare D1。仅使用合成数据。持调用密钥者可从公网调用并消耗站长资源。
        </p>
        <label>
          有效期（小时）
          <input
            type="number"
            min="1"
            max="168"
            step="1"
            required
            value={hours}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <div className="cloud-terms">1–168 小时 · 独立计量 · 免人机验证</div>
        <p>
          不设累计调用上限，短时限流和平台额度仍生效。仅保留最近 100 条调用记录，最长 7 天。规则到期 7
          天后清理。
        </p>
        <div className="end">
          <B on={close}>取消</B>
          <B type="submit" c="primary">
            确认创建
          </B>
        </div>
      </form>
    </Dialog>
  )
}

function CreateDialog({ close, submit }) {
  const frame = React.useRef(null)
  const [proof, setProof] = useState('')
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const late = setTimeout(() => fail(true), 30000)
    function receive(event) {
      if (
        event.origin !== location.origin ||
        event.source !== frame.current?.contentWindow ||
        event.data?.kind !== 'mock_create'
      )
        return
      clearTimeout(late)
      if (event.data.ready) {
        fail(false)
        return
      }
      setProof(event.data.value)
      fail(!event.data.value)
    }
    window.addEventListener('message', receive)
    return () => {
      clearTimeout(late)
      window.removeEventListener('message', receive)
    }
  }, [attempt])
  return (
    <Dialog title="创建云端 HTTP 地址？" close={close}>
      <p>确认后将方法、路径和响应规则上传到 Cloudflare D1。请只使用合成数据，不要填写真实令牌或个人资料。</p>
      <div className="cloud-terms">
        <span>
          有效期 <b>24 小时</b>
        </span>
        <span>
          最多 <b>100 次调用</b>
        </span>
        <span>
          同一公网 IP 每天 <b>5 个地址</b>
        </span>
      </div>
      <p>公网调用需密钥。记录保留 7 天，规则到期 7 天后清理。共享网络共用创建额度，UTC 零点重置。</p>
      <div className="proof">
        <iframe
          title="Cloudflare 人机验证"
          key={attempt}
          ref={frame}
          src="/api/mock/verify"
          width="164"
          height="146"
        />
        <div>
          {proof ? (
            <b>验证通过</b>
          ) : error ? (
            <>
              <span role="alert">验证未完成，请重试或使用本地模拟。</span>
              <B
                c="flat"
                on={() => {
                  fail(false)
                  retry(attempt + 1)
                }}
              >
                重新验证
              </B>
            </>
          ) : (
            <span>请完成 Cloudflare 验证。取消不会上传规则。</span>
          )}
        </div>
      </div>
      <div className="end">
        <B on={close}>取消</B>
        <B
          c="primary"
          disabled={!proof}
          on={() => {
            close()
            submit(proof)
          }}
        >
          确认创建
        </B>
      </div>
    </Dialog>
  )
}
