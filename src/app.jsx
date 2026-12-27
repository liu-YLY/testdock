import { Active } from './activity'
import { ThemePicker, useTheme, usePreference, defaults } from './preferences'
import { Toaster as LegacyToasts } from '@/components/ui/toaster'
import './native.css'
import './ui.css'
import './design.css'
import './polish.css'
import './flows.css'
import { DATA_BYTE_LIMIT } from '@/qa/packages/json-engine/types'
import Overview from './Overview'
import { pages, core, all, extra, keys, groups, search, details, index } from './registry'
import React, { useState as use, useRef as ref, useEffect as effect } from 'react'
import { I, B, Dialog, Tabs, Title, Find, ReturnLink, Mark, Session } from './shared'
import { Toaster } from 'sonner'
import { createRoot } from 'react-dom/client'
const restricted = import.meta.env.MODE === 'restricted'
const exitTabs =
  restricted && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('testdock-exit') : null
if (exitTabs) exitTabs.onmessage = () => location.replace('/unlock')
if (restricted)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload()
  })
const Notice = React.lazy(() => import('./Notice'))
function NativeTool({ id, incoming, mark }) {
  const View = details[id].component
  const { mode, setMode, send } = React.useContext(Session)
  const active = React.useContext(Active)
  const md = id === 'hash' && mode === 'md5'
  const Md = index.md5.component
  return (
    <>
      <Title id={id}>
        {id === 'hash' && <Tabs opts={{ sha: 'SHA 系列', md5: 'MD5' }} v={mode} on={setMode} />}
        <ReturnLink item={incoming} />
      </Title>
      <div className="nativehead">
        <p>{details[id].description}</p>
        {['image-convert', 'exif', 'image-base64'].includes(id) && (
          <small>图片上限 10 MiB，最多 2400 万像素</small>
        )}
        {md && <small>文件上限 16 MiB</small>}
        {incoming && <small>初始来源 · {incoming.sa}</small>}
      </div>
      <div className="native box" onChangeCapture={mark} onInputCapture={mark} onPasteCapture={mark}>
        <React.Suspense fallback={<p>正在打开工具…</p>}>
          <div hidden={md}>
            <View
              active={active}
              key={id === 'textdiff' ? id : incoming?.seq || 0}
              incoming={incoming}
              mark={mark}
              initial={incoming?.a || ''}
              transfer={(k, v, options) => send(k, { a: v, sa: pages[id][0], ...options })}
            />
          </div>
          {id === 'hash' && (
            <div hidden={!md}>
              <Md active={active && md} />
            </div>
          )}
        </React.Suspense>
      </div>
    </>
  )
}
function webhookTarget(value) {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
  return url.href
}
const webhookUrl = webhookTarget(import.meta.env.VITE_WEBHOOK_URL)

function WebhookLink({ onClick }) {
  return (
    <a
      className="webhook-link"
      href={webhookUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      title="打开外部 Webhook 工具（新标签页）"
    >
      <I v="external" />
      <span>Webhook</span>
      <small>新标签页</small>
    </a>
  )
}
function App() {
  const appearance = useTheme()
  const [shortcuts, setShortcuts] = usePreference('shortcuts', defaults)
  const route = () => {
    const k = location.hash.slice(1)
    const old = {
      json: 'format',
      md5: 'hash',
      'qa-schema': 'schema',
      'qa-format': 'format',
      'qa-data': 'data',
      'qa-csv': 'csv',
      'qa-diff': 'diff',
      'qa-time': 'time',
    }
    return keys.includes(k) ? k : Object.hasOwn(old, k) ? old[k] : 'home'
  }
  let [page, P] = use(route),
    [visited, V] = use([page]),
    [compact, C] = usePreference('compact', false),
    [drawer, D] = use(false),
    [modal, M] = use(''),
    [msg, T] = use(''),
    [q, Q] = use(''),
    [mail, A] = use({}),
    [question, H] = use(null),
    serial = ref(0),
    timer = ref(),
    dirty = ref(new Set())
  const toast = (s) => {
    T(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => T(''), 2800)
  }
  const ask = (title, detail, yes, label = '确认') => H({ title, detail, yes, label })
  const toggleNav = (mobile) => (mobile ? D(!drawer) : C(!compact))
  function switchTo(k) {
    T('')
    P(k)
    M('')
    D(false)
    V((v) => [...new Set([...v, k])])
    if (all.includes(k)) recent((list) => [k, ...list.filter((t) => t !== k)])
    if (details[k] && !core.includes(k)) expand(details[k].group)
    window.scrollTo(0, 0)
  }
  const go = (k) => {
    if (location.hash !== '#' + k) history.pushState(null, '', '#' + k)
    switchTo(k)
  }
  const send = (k, payload) => {
    if (
      ['schema', 'format', 'diff', 'json2code', 'yaml', 'mock', 'csv'].includes(k) &&
      [payload.a, payload.b].some((text) => text && new TextEncoder().encode(text).length > DATA_BYTE_LIMIT)
    ) {
      toast('内容超过 2 MiB，请先缩小数据或下载结果。目标工具未修改。')
      return
    }
    if (payload.a instanceof File && payload.a.size > 10 * 1024 * 1024) {
      toast('图片超过 10 MiB，请先缩小尺寸。目标图片未修改。')
      return
    }
    let data = { ...payload, from: page, seq: ++serial.current },
      pair = data.b !== undefined
    let apply = () => {
      A((old) => ({ ...old, [k]: data }))
      if (k !== 'mock') dirty.current.add(k)
      go(k)
    }
    let target = k === 'schema' ? '待校验数据' : k === 'diff' ? '基准 JSON' : '原始 JSON'
    let other = k === 'schema' ? '校验规则' : '对照 JSON'
    let sentence =
      k === 'format'
        ? '按当前缩进格式化。'
        : pair
          ? '同时替换' +
            other +
            '为「' +
            data.sb +
            '」，并' +
            (k === 'diff' ? '清除旧对比规则后开始对比。' : '开始校验。')
          : '先留空' + other + '，有上次输入时可手动沿用。确认另一份输入后再运行。'
    if (!['format', 'schema', 'diff'].includes(k)) {
      target = pages[k][0] + '的输入区'
      sentence = '替换该工具中的现有内容，并清除上次结果。'
    }
    if (k === 'csv') {
      target = data.side ? '对照表' : '基准表'
      sentence = '保留另一张已编辑的表，清除原对账结果，重新选择匹配键。'
    }
    if (k === 'textdiff') {
      target = data.side ? '修改后文件' : '原始文件'
      sentence = '只替换这一侧，保留另一侧的文本和视图设置。'
    }
    if (k === 'timestamp') {
      target = '时间戳输入框'
      sentence = '使用来源指定的单位，清空日期输入和上次转换结果。'
    }
    if (k === 'time') {
      target = '基准时间'
      sentence = '更新显示时区，保留当前时间间隔。'
    }
    if (k === 'yaml') sentence = '放入 JSON 编辑器，清空 YAML 编辑器与错误提示。'
    if (payload.a instanceof File) {
      target = '图片输入区'
      sentence = '替换原图，清除上一次的处理结果和选项。'
    }
    if (k === 'mock') {
      target = '新场景的响应正文'
      sentence = '将放弃之前未保存的编辑。已保存的场景和调用记录保持不变。'
    }
    if (dirty.current.has(k))
      ask(
        '替换「' + pages[k][0] + '」的输入？',
        '将「' + data.sa + '」放入' + target + '。' + sentence,
        apply,
        '替换并打开',
      )
    else apply()
  }
  const openHelp = () => M('help')
  effect(() => {
    document.title = pages[page][0] + ' · 测栈 TestDock'
  }, [page])
  effect(() => {
    let back = () => {
        H(null)
        switchTo(route())
      },
      kb = (e) => {
        if (
          (e.metaKey || e.ctrlKey) &&
          e.key.toLowerCase() === 'k' &&
          !document.querySelector('dialog[open]')
        ) {
          e.preventDefault()
          Q('')
          D(false)
          M('search')
        }
        if (e.key === 'Escape') D(false)
      }
    window.addEventListener('popstate', back)
    window.addEventListener('keydown', kb)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('keydown', kb)
    }
  }, [])
  effect(() => {
    if (modal === 'search') document.querySelector('dialog .find input')?.focus()
  }, [modal])
  const [stars, setStars] = usePreference('stars', [])
  const [recents, recent] = use(all.includes(page) ? [page] : [])
  const [navGroup, group] = use(null)
  const [expanded, expand] = usePreference('expanded', (!core.includes(page) && details[page]?.group) || '')
  function star(k) {
    const next = stars.includes(k) ? stars.filter((id) => id !== k) : [k, ...stars]
    setStars(next)
    toast(next.includes(k) ? '已添加到我的收藏' : '已取消收藏')
  }
  effect(() => {
    const match = matchMedia('(min-width:981px)')
    const close = () => D(false)
    match.addEventListener('change', close)
    return () => match.removeEventListener('change', close)
  }, [])
  const find = () => {
    Q('')
    M('search')
    D(false)
  }
  const [mode, setMode] = use(location.hash === '#md5' ? 'md5' : 'sha')
  const selectMatch = (k) => {
    if (k === 'hash' && /md5|sha/i.test(q)) setMode(/md5/i.test(q) ? 'md5' : 'sha')
    go(k)
  }
  const session = {
    appearance,
    shortcuts,
    setShortcuts,
    toast,
    ask,
    go,
    send,
    toggleNav,
    openHelp,
    mode,
    setMode,
    stars,
    star,
    recents,
    clearRecent: () => recent([]),
    find,
    navGroup,
  }
  const navButton = (k) => (
    <button
      type="button"
      className={'nav ' + (page === k ? 'on' : '')}
      aria-current={page === k ? 'page' : undefined}
      onClick={() => {
        if (k === 'home') group({ name: '全部' })
        go(k)
      }}
      key={k}
    >
      <Mark id={k} />
      {pages[k][0]}
      {k === 'stars' && stars.length > 0 && <small aria-hidden="true">{stars.length}</small>}
    </button>
  )
  let nav = (
    <>
      <div className="sidehead">
        <b>测栈 TestDock</b>
        <B i="search" c="icon pc" title="查找工具" on={find} />
        <B i="close" title="关闭导航" c="icon mobile" on={() => D(false)} />
      </div>
      <div className="sidescroll">
        <div className="mobile">
          <B c="quick" i="search" on={find}>
            查找工具
          </B>
        </div>
        {Object.keys(extra).map(navButton)}
        <p>测试与联调</p>
        {core.map(navButton)}
        <p>通用工具</p>
        {groups.slice(1).map(([name, ids, color, Icon]) => (
          <React.Fragment key={name}>
            <button
              className={'nav groupbtn ' + (ids.includes(page) ? 'in' : '')}
              aria-expanded={expanded === name}
              onClick={() => expand(expanded === name ? '' : name)}
            >
              <Icon />
              {name}
              <I v={expanded === name ? 'down' : 'right'} />
            </button>
            {expanded === name && <div className="subnav">{ids.map(navButton)}</div>}
          </React.Fragment>
        ))}
        {webhookUrl && (
          <>
            <p>外部工具</p>
            <WebhookLink onClick={() => D(false)} />
          </>
        )}
      </div>
      {restricted && (
        <button
          className="site-exit"
          onClick={() =>
            ask(
              '退出此浏览器中的工具箱？',
              '其他已打开的工具箱标签页也会退出。未导出的草稿将丢失。云端地址继续有效，请先停用或保存恢复码。',
              async () => {
                try {
                  const res = await fetch('/auth/logout', { method: 'POST', redirect: 'error' })
                  if (res.ok) {
                    exitTabs?.postMessage('exit')
                    location.replace('/unlock')
                    return
                  }
                } catch {
                  /* Keep drafts when logout cannot reach the site. */
                }
                toast('退出失败，请检查网络后重试')
              },
              '确认退出',
            )
          }
        >
          受限访问 · v{import.meta.env.TESTDOCK_VERSION}
          <span>退出</span>
        </button>
      )}
      <div className="footnav">
        <B
          i="trash"
          on={() =>
            ask(
              '清空本次内容？',
              '清除输入、结果、最近使用和本页密钥，保留界面偏好。已创建的 HTTP 地址仍然有效，请先复制恢复码或停用地址。',
              () => {
                D(false)
                V(['home'])
                A({})
                recent([])
                dirty.current.clear()
                setMode('sha')
                Q('')
                group({ name: '全部' })
                go('home')
                toast('本次内容已清空')
              },
              '确认清空',
            )
          }
        >
          清空会话
        </B>
        <ThemePicker {...appearance} />
        <B
          i="help"
          title="使用帮助"
          on={() => {
            D(false)
            openHelp()
          }}
        />
      </div>
    </>
  )
  effect(() => {
    if (modal === 'search') {
      const hits = document.querySelector('.hits')
      if (hits) hits.scrollTop = 0
    }
  }, [q, modal])
  effect(() => {
    if (drawer || !compact)
      document.querySelector('.sidescroll [aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [drawer, compact, page])
  const term = q.trim().toLowerCase()
  const matches = term ? search(q) : [...new Set([...recents, ...stars, ...all])]
  const external = webhookUrl && 'webhook 回调 验签 接口联调'.includes(term)
  return (
    <Session.Provider value={session}>
      <Toaster theme={appearance.theme} />
      <LegacyToasts />
      <div className={'app ' + (compact ? 'compact ' : '') + (drawer ? 'drawer' : '')}>
        {drawer && <div className="shade" onClick={() => D(false)} />}
        <aside>{nav}</aside>
        <div className="work" inert={drawer || undefined}>
          <main>
            {visited.map((k) => {
              let View = pages[k][2] || (details[k] ? NativeTool : Overview)
              return (
                <section
                  key={k}
                  data-page={k}
                  hidden={page !== k}
                  onChangeCapture={() => {
                    if (k === 'time') dirty.current.add(k)
                  }}
                >
                  <Active.Provider value={k === page}>
                    <React.Suspense fallback={<p role="status">正在打开工具…</p>}>
                      <View
                        id={k}
                        incoming={mail[k]}
                        mark={(changed = true) => (changed ? dirty.current.add(k) : dirty.current.delete(k))}
                      />
                    </React.Suspense>
                  </Active.Provider>
                </section>
              )
            })}
          </main>
        </div>
        {msg && (
          <div className="toast" role="status">
            {msg}
          </div>
        )}
        {question && (
          <Dialog close={() => H(null)} title={question.title}>
            <p>{question.detail}</p>
            <div className="end">
              <B on={() => H(null)}>取消</B>
              <B
                c="primary"
                on={() => {
                  H(null)
                  question.yes()
                }}
              >
                {question.label}
              </B>
            </div>
          </Dialog>
        )}
        {modal && (
          <Dialog
            title={modal === 'search' ? '查找工具' : modal === 'help' ? '使用帮助' : '来源与许可'}
            close={() => M('')}
          >
            {modal === 'search' ? (
              <div
                className="results"
                onKeyDown={(e) => {
                  if (['ArrowDown', 'ArrowUp'].includes(e.key) && !e.nativeEvent.isComposing) {
                    const rows = [...e.currentTarget.querySelectorAll('input,.hits button,.hits a')]
                    e.preventDefault()
                    rows[
                      (rows.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
                    ].focus()
                  }
                  if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    if (matches.length) selectMatch(matches[0])
                    else if (external) e.currentTarget.querySelector('a').click()
                  }
                }}
              >
                <Find v={q} on={Q} ph="工具名、拼音或简称" />
                <div className="hits">
                  {matches.map((k) => (
                    <B key={k} on={() => selectMatch(k)}>
                      <Mark id={k} />
                      {pages[k][0]}
                      <small>{pages[k][1]}</small>
                    </B>
                  ))}
                  {external && <WebhookLink onClick={() => M('')} />}
                  {!matches.length && !external && (
                    <div className="blank">
                      <p>没有找到相关工具</p>
                      <B
                        on={() => {
                          Q('')
                          document.querySelector('dialog .find input').focus()
                        }}
                      >
                        重新搜索
                      </B>
                    </div>
                  )}
                </div>
              </div>
            ) : modal === 'help' ? (
              <>
                <h3>{pages[page][0]}</h3>
                <p>{pages[page][3]}</p>
                <h3>测栈 v{import.meta.env.TESTDOCK_VERSION} · 本次更新</h3>
                <p>
                  云端 Mock 支持受限访问和用量提醒。使用合成数据联调，避免在规则中填写真实身份、令牌或个人资料。
                </p>
                <h3>试一条完整流程</h3>
                <p>
                  生成一份收货人资料，点击「校验本条」后试着删掉邮箱。也可以在接口模拟中连续调用两次，再点击「与上次对比」。
                </p>
                <p>
                  使用 ⌘ / Ctrl + K
                  查找工具。切换工具会保留输入，刷新页面会清空。本机只保存收藏、快捷操作、导航和主题偏好。接口模拟默认在浏览器中运行。仅主动创建
                  HTTP 地址时提交本轮响应规则。云端调用仅记录时间与序号，保留 7 天。规则在地址到期 7
                  天后回收，可提前停用。刷新会丢失密钥，需凭恢复码重新管理。
                </p>
                <h3>发送到其他工具</h3>
                <p>
                  在结果旁选「发送到」。已有输入时，可先核对替换范围再确认。时间边界从「使用样本」发送，资料整批操作在「导出」中。发送到接口模拟只会预填新场景，保存后才能模拟调用。
                </p>
                <h3>文件与草稿</h3>
                <p>
                  JSON、CSV 和 TSV 每份最多 2 MiB，Schema 最多 256 KiB。资料一次最多生成 1000
                  条。关闭页面或清空会话前，请先下载需要保留的结果。
                </p>
                {webhookUrl && (
                  <>
                    <h3>Webhook 调试</h3>
                    <p>导航下方的 Webhook 入口会在新标签页打开外部调试工具，不会附带当前输入。</p>
                  </>
                )}
                <B c="flat" i="help" on={() => M('notice')}>
                  数据来源与开源许可
                </B>
              </>
            ) : (
              <React.Suspense fallback="载入许可…">
                <Notice />
              </React.Suspense>
            )}
          </Dialog>
        )}
      </div>
    </Session.Provider>
  )
}

createRoot(document.getElementById('root')).render(<App />)
