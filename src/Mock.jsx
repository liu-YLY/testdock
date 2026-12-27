import { parseStrictJson } from '@/qa/packages/json-engine/parse'
import React, { useState as use, useEffect as effect } from 'react'
import {
  I,
  B,
  json,
  Copy,
  Dialog,
  Select,
  Title,
  Tabs,
  Find,
  Alert,
  Code,
  download,
  ReturnLink,
  Session,
} from './shared'
import { useHttp, HttpPanel, WatchBar, cloudOrigin } from './MockHttp'
import { responses } from './mockRules'
const step = (code, delay, body) => ({ code, delay, body: json(body) })
function scene(name, method, path, steps, n = 0) {
  return { name, method, path, run: 0, runs: [{ steps, logs: ['14:08:01', '14:08:04'].slice(0, n) }] }
}
const exampleScenes = [
  scene(
    '订单提交重试',
    'POST',
    '/orders',
    [
      step(503, 300, { code: 'SERVICE_BUSY', retryable: true }),
      step(503, 500, { code: 'QUEUE_FULL', retryable: true }),
      step(201, 120, { order_id: 'ORD-1042', status: 'created' }),
    ],
    2,
  ),
  scene(
    '异步导出进度',
    'GET',
    '/exports/42',
    [step(202, 100, { progress: 30 }), step(202, 200, { progress: 80 }), step(200, 100, { progress: 100 })],
    1,
  ),
  scene('物流轨迹为空', 'GET', '/tracking', [step(200, 80, { events: [] })]),
  scene('库存不足', 'POST', '/inventory', [step(409, 120, { error: 'NO_STOCK' })]),
  scene(
    '接口限流恢复',
    'GET',
    '/products',
    [step(429, 50, { error: 'RATE_LIMIT' }), step(200, 50, { items: [] })],
    1,
  ),
]

function SceneEdit({ s, steps, close, save, source }) {
  const { ask } = React.useContext(Session)
  let [draft, D] = use(steps || [step(200, 100, { ok: true })]),
    [error, E] = use(null),
    [at, At] = use(0),
    [dirty, Dirty] = use(false),
    [name, Name] = use(source?.sa.slice(0, 36) || ''),
    [method, Method] = use('GET'),
    [path, Path] = use('/orders')
  function exit() {
    if (dirty) ask('放弃规则修改？', '尚未保存的步骤和正文会丢失。取消即可继续编辑。', close, '放弃修改')
    else close()
  }
  function patch(k, v) {
    Dirty(true)
    E(null)
    D(draft.map((x, i) => (i === at ? { ...x, [k]: v } : x)))
  }
  function submit(e) {
    e.preventDefault()
    for (let [i, x] of draft.entries()) {
      let field = 'body',
        message = ''
      if (x.delay === '' || !Number.isInteger(+x.delay) || +x.delay < 0 || +x.delay > 10000) {
        message = '延迟须为 0–10000 的整数'
        field = 'delay'
      } else {
        const checked = parseStrictJson(x.body)
        if (!checked.ok) message = 'JSON 格式有误 · ' + checked.issue.message
      }
      if (message) {
        At(i)
        E({ i, message })
        requestAnimationFrame(() => {
          let el = document.querySelector('dialog.wide [data-field="' + field + '"]')
          el?.focus()
          el?.scrollIntoView({ block: 'center' })
        })
        return
      }
    }
    let clean = draft.map((x) => ({ ...x, delay: +x.delay }))
    save(clean, s ? null : scene(name, method, path, clean))
  }
  return (
    <Dialog title={s ? '编辑规则' : '新建模拟场景'} close={exit} wide>
      <form onSubmit={submit} onChange={() => Dirty(true)}>
        <div className="scrollform">
          <p>
            {source
              ? '响应来自「' + source.sa + '」。保存后创建新场景，不修改已有场景。'
              : s
                ? s.name + ' · ' + s.method + ' ' + s.path
                : '默认在浏览器内模拟。'}
            　保存后开启新一轮，不影响旧地址。
          </p>
          {!s && (
            <>
              <label>
                场景名称
                <input
                  value={name}
                  onChange={(e) => Name(e.target.value)}
                  required
                  maxLength={36}
                  placeholder="例如：查询导出进度"
                />
              </label>
              <div className="row">
                <Select v={method} on={Method} items={{ GET: 'GET', POST: 'POST' }} label="请求方法" />
                <input
                  aria-label="固定路径"
                  maxLength={256}
                  required
                  pattern="/[a-zA-Z0-9_\/\-]+"
                  value={path}
                  onChange={(e) => Path(e.target.value)}
                />
              </div>
            </>
          )}
          {draft.map((x, i) => (
            <div className={'stepedit ' + (i === at ? 'openstep' : '')} key={i}>
              <div className="between">
                <B c="flat" i={i === at ? 'down' : 'right'} on={() => At(i)}>
                  步骤 {i + 1}　{+x.code} {responses[x.code]}
                  {error?.i === i ? ' · 需修正' : ''}
                </B>
                {draft.length > 1 && (
                  <B
                    c="icon"
                    i="trash"
                    title={'移除步骤 ' + (i + 1)}
                    on={() => {
                      Dirty(true)
                      D(draft.filter((_, j) => j !== i))
                      At(Math.min(i, draft.length - 2))
                      E(null)
                    }}
                  />
                )}
              </div>
              {i === at && (
                <>
                  <div className="stepfields">
                    <label>
                      状态码
                      <Select
                        label="状态码"
                        items={Object.fromEntries(Object.entries(responses).map(([k, x]) => [k, k + ' ' + x]))}
                        v={x.code}
                        on={(v) => patch('code', +v)}
                      />
                    </label>
                    <label>
                      延迟（ms）
                      <input
                        type="number"
                        aria-label="响应延迟"
                        data-field="delay"
                        step="any"
                        value={x.delay}
                        onChange={(e) => patch('delay', e.target.value)}
                      />
                    </label>
                  </div>
                  {error?.i === i && (
                    <Alert>
                      步骤 {i + 1} 的 {error.message}
                    </Alert>
                  )}
                  <label>
                    响应 JSON
                    <textarea
                      data-field="body"
                      value={x.body}
                      aria-label="响应 JSON"
                      spellCheck="false"
                      rows="7"
                      onChange={(e) => patch('body', e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
          ))}
          {draft.length < 3 && (
            <B
              i="add"
              on={() => {
                Dirty(true)
                D([...draft, step(200, 100, { ok: true })])
                At(draft.length)
                requestAnimationFrame(() =>
                  document.querySelector('dialog.wide .openstep')?.scrollIntoView({ block: 'nearest' }),
                )
              }}
            >
              添加步骤
            </B>
          )}
        </div>
        <div className="end">
          <B on={exit}>取消</B>
          <button className="primary">保存并开新一轮</button>
        </div>
      </form>
    </Dialog>
  )
}
function Actions({ item, prev }) {
  const { send } = React.useContext(Session)
  let payload = { a: item.body, sa: item.label }
  return (
    <div className="transfer">
      <Copy label="复制正文" c="flat" v={item.body}>
        复制
      </Copy>
      <B c="flat" i="download" on={() => download(item.body, 'response.json')}>
        下载
      </B>
      <B c="flat" i="format" on={() => send('format', payload)}>
        格式化
      </B>
      <B c="flat" i="schema" on={() => send('schema', payload)}>
        校验
      </B>
      <B
        i="diff"
        disabled={!prev}
        on={() => send('diff', { a: prev.body, sa: prev.label, b: item.body, sb: item.label })}
      >
        与上次对比
      </B>
    </div>
  )
}
export default function Mock({ incoming, mark }) {
  const { toast } = React.useContext(Session)
  let [scenes, A] = use(exampleScenes),
    [index, X] = use(0),
    [localSel, L] = use(1),
    [mode, setMode] = use('local'),
    remote = mode === 'http',
    [q, Q] = use(''),
    [modal, M] = use(''),
    s = scenes[index],
    r = s.runs[s.run],
    http = useHttp(s, index, r, restore, remote),
    link = http.link,
    logs = remote ? (link?.logs || []).map((x) => new Date(x.at).toTimeString().slice(0, 8)) : r.logs,
    seq = (i) => (remote ? link.logs[i].seq : i + 1),
    n = logs.length ? seq(logs.length - 1) : 0,
    sel = remote ? (link?.selection ?? logs.length - 1) : localSel,
    last = r.steps.length - 1,
    next = remote && (http.expired || http.limit || link?.paused || http.exhausted) ? -1 : Math.min(last, n),
    stepAt = (i) => r.steps[Math.min(last, seq(i) - 1)],
    selected = sel >= 0 ? stepAt(sel) : null,
    addr = 'https://qa.invalid/m/' + (index + 1) + '-' + (s.run + 1) + s.path
  function restore({ method, path, steps }, existing) {
    if (existing) {
      const [idx, run] = existing.split('-').map(Number)
      X(idx)
      const target = scenes[idx]
      A(scenes.map((x) => (x === target ? { ...x, run } : x)))
      L(target.runs[run].logs.length - 1)
      return existing
    }
    X(scenes.length)
    A([...scenes, scene('已恢复的场景', method, path, steps)])
    L(-1)
    return scenes.length + '-0'
  }
  effect(() => {
    if (incoming) M('import')
  }, [incoming])
  effect(() => {
    mark(['edit', 'new', 'import'].includes(modal))
  }, [modal])
  let update = (patch) => A(scenes.map((x, i) => (i === index ? { ...s, ...patch } : x)))
  function fresh(steps) {
    update({ run: s.runs.length, runs: [...s.runs, { steps, logs: [] }] })
    L(-1)
    toast('已开启新一轮，旧轮次不变')
  }
  function fire() {
    toast('')
    update({
      runs: s.runs.map((x) =>
        x === r ? { ...x, logs: [...x.logs, new Date().toTimeString().slice(0, 8)] } : x,
      ),
    })
    L(n)
  }
  let pick = (
    <>
      <Find v={q} on={Q} ph="搜索名称或路径" />
      <div className="pick">
        {!scenes.some((x) => (x.name + x.path).toLowerCase().includes(q.toLowerCase())) && (
          <p>没有匹配的场景</p>
        )}
        {scenes.map(
          (x, i) =>
            (x.name + x.path).toLowerCase().includes(q.toLowerCase()) && (
              <B
                key={i}
                c={i === index ? 'chosen' : ''}
                on={() => {
                  toast('')
                  X(i)
                  L(x.runs[x.run].logs.length - 1)
                  M('')
                }}
              >
                <b>{x.name}</b>
                <small>
                  <strong>{x.method}</strong>　{x.path}
                </small>
              </B>
            ),
        )}
      </div>
    </>
  )
  const describe = (i) => ({
    label: s.name + ' · 第 ' + (s.run + 1) + ' 轮 · 第 ' + seq(i) + ' 次 ' + logs[i],
    body: stepAt(i).body,
  })
  return (
    <>
      <Title id="mock" status={remote ? (cloudOrigin ? '云端 HTTP' : '本机 HTTP') : '本地模拟'}>
        <ReturnLink item={incoming} />
        <B i="menu" on={() => M('pick')}>
          切换场景
        </B>
        <B i="add" on={() => M('new')}>
          新建场景
        </B>
      </Title>
      <div className="box mockhead">
        <div className="between">
          <div className="actions">
            <h2>{s.name}</h2>
            <Select
              label="切换轮次"
              v={s.run}
              on={(i) => {
                toast('')
                update({ run: +i })
                L(s.runs[i].logs.length - 1)
              }}
              items={Object.fromEntries(s.runs.map((_, i) => [i, '第 ' + (i + 1) + ' 轮']))}
            />
          </div>
          <B i="edit" c="flat" on={() => M('edit')}>
            编辑规则
          </B>
        </div>
        <div className="between mode-row">
          <Tabs opts={{ local: '本地模拟', http: '云端 Mock' }} v={mode} on={setMode} />
          <small>
            {remote
              ? cloudOrigin
                ? '公网地址 · 密钥调用'
                : '本机预览 · 不可从公网访问'
              : link
                ? '本轮另有 HTTP 地址'
                : '仅浏览器内运行'}
          </small>
        </div>
        {remote ? (
          <HttpPanel key={index + '-' + s.run} scene={s} http={http} />
        ) : (
          <div className="url">
            <b>{s.method}</b>
            <code>{addr}</code>
            <Copy v={addr} c="flat" label="复制示例地址">
              复制示例地址
            </Copy>
          </div>
        )}
      </div>
      <div className="between subhead">
        <h2>响应顺序</h2>
        <div className="actions">
          <B c="flat" i="again" on={() => fresh(r.steps)}>
            新开一轮
          </B>
          {remote ? (
            link &&
            !http.expired &&
            !http.limit &&
            !link.paused &&
            !http.exhausted && (
              <B
                c="primary"
                i="play"
                disabled={!!http.busy || http.watch.reading || http.offline}
                on={http.test}
              >
                {http.busy || '调用一次'}
              </B>
            )
          ) : (
            <B c="primary" i="play" on={fire}>
              模拟调用一次
            </B>
          )}
        </div>
      </div>
      <div className="steps">
        {r.steps.map((x, i) => (
          <React.Fragment key={i}>
            {i > 0 && <I v="next" />}
            <div className={'box step ' + (next === i ? 'next' : '')}>
              <div className="between">
                <small>{last === 0 ? '每次' : '第 ' + (i + 1) + ' 次' + (i === last ? '起' : '')}</small>
                {i === next ? <b>下一次</b> : i < next ? <I v="check" /> : null}
              </div>
              <div className="row">
                <strong className={x.code >= 400 ? 'red' : 'green'}>{x.code}</strong>
                {responses[x.code]}
              </div>
              <small>
                {x.delay} ms<span className="hit">命中 {i === last ? Math.max(n - i, 0) : +(n > i)} 次</span>
              </small>
            </div>
          </React.Fragment>
        ))}
      </div>
      <p className="note">
        {remote
          ? '请求按接收顺序计数，最后一步重复返回。调用记录保留 7 天，手动刷新或限时监听均只查新增记录。'
          : '最后一步持续返回。示例地址仅作展示，无法从外部调用。'}
      </p>
      <div className="between subhead mock-log-title">
        <h2>
          {remote ? 'HTTP 调用' : '本轮调用'}　<small>{logs.length}</small>
        </h2>
        {remote && link && (
          <div className="actions">
            <small>更新于 {new Date(link.checked).toTimeString().slice(0, 8)}</small>
            <B i="again" disabled={!!http.busy || http.watch.reading || !!http.exhausted} on={http.refresh}>
              刷新记录
            </B>
          </div>
        )}
      </div>
      {remote && link && <WatchBar http={http} />}
      {n ? (
        <div className="box split">
          <div className="logs">
            {logs
              .map((t, i) => (
                <B key={i} c={i === sel ? 'chosen' : ''} on={() => (remote ? http.select(i) : L(i))}>
                  <b>第 {seq(i)} 次</b>
                  <small>{t}</small>
                  <code className={stepAt(i).code >= 400 ? 'red' : 'green'}>{stepAt(i).code}</code>
                </B>
              ))
              .reverse()}
          </div>
          <div>
            <div className="bar">
              <b>
                第 {s.run + 1} 轮 · 第 {seq(sel)} 次　
                <small>
                  {remote ? new Date(link.logs[sel].at).toLocaleDateString('zh-CN') + ' ' : null}
                  {logs[sel]}
                </small>
              </b>
              <span>
                响应 {selected.code}　<small>延迟 {selected.delay} ms</small>
              </span>
            </div>
            <Actions item={describe(sel)} prev={sel > 0 ? describe(sel - 1) : null} />
            <Code value={selected.body} />
          </div>
        </div>
      ) : (
        <div className="box empty">
          {remote
            ? link
              ? '暂无记录。发出 HTTP 请求后，点击「刷新记录」。'
              : cloudOrigin
                ? '创建地址后，可复制 cURL 在外部客户端调用。'
                : '创建地址后，可从本机终端或接口客户端发起请求。'
            : '还没有记录，点击「模拟调用一次」查看响应。'}
        </div>
      )}
      {modal === 'pick' && (
        <Dialog title="模拟场景" close={() => M('')}>
          {pick}
        </Dialog>
      )}
      {['edit', 'new', 'import'].includes(modal) && (
        <SceneEdit
          key={modal + String(incoming?.seq)}
          s={modal === 'edit' ? s : null}
          source={modal === 'import' ? incoming : null}
          steps={
            modal === 'edit'
              ? r.steps
              : modal === 'import'
                ? [{ code: 200, delay: 100, body: incoming.a }]
                : null
          }
          close={() => M('')}
          save={(steps, item) => {
            if (item) {
              setMode('local')
              X(scenes.length)
              A([...scenes, item])
              L(-1)
            } else fresh(steps)
            M('')
          }}
        />
      )}
    </>
  )
}
