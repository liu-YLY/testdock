import { Active } from './activity'
import React, { useState as use, useRef as ref, useEffect as effect } from 'react'
import { Star } from 'lucide-react'
import { toast } from 'sonner'
import { pages, icons } from './registry'
const Session = React.createContext(null)
const paths = {
  data: 'M3 5h18v14H3zM6 15q3-5 6 0M9 12a2 2 0 1 1 0-4 2 2 0 1 1 0 4M15 9h3m-3 4h3',
  format: 'M9 3C4 3 9 12 3 12c6 0 1 9 6 9M15 3c5 0 0 9 6 9-6 0-1 9-6 9',
  schema: 'M12 2 4 5v7q0 6 8 10 8-4 8-10V5zM8 12l3 3 5-6',
  diff: 'M4 4h6v16H4zM14 4h6v16h-6zM2 12h4m10 0h6',
  csv: 'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  mock: 'M7 6h9a5 5 0 0 1 0 10H4m4-4-4 4 4 4M4 3l3 3-3 3',
  copy: 'M9 8h11v13H9zM15 5V3H4v13h2',
  download: 'M4 15v5h16v-5M12 3v12l5-5m-5 5-5-5',
  upload: 'M4 15v5h16v-5M12 15V3l5 5m-5-5L7 8',
  play: 'M6 4v16l14-8z',
  add: 'M12 4v16M4 12h16',
  next: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M10 17a7 7 0 1 1 0-14 7 7 0 0 1 0 14m5-2 6 6',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 1-1 2m0 3h.01',
  menu: 'M3 6h18M3 12h18M3 18h18',
  panel: 'M3 4h18v16H3zM9 4v16',
  settings: 'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  down: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
  again: 'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  check: 'M4 12l5 5L20 6',
  edit: 'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',
  logout: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  external: 'M11 5H4v15h15v-7M13 3h8v8m0-8L10 14',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  swap: 'M3 8h17l-4-4m5 12H4l4 4',
  pin: 'M12 22s8-8 8-13a8 8 0 1 0-16 0c0 5 8 13 8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  phone: 'M7 3H4c-2 10 7 19 17 17v-4l-6-2-2 2-5-5 2-2z',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
}
const I = ({ v }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24">
    <path d={paths[v]} />
  </svg>
)
function B({ i, children, on, c = '', title, ...props }) {
  return (
    <button type="button" className={c} onClick={on} title={title} aria-label={title} {...props}>
      {i && <I v={i} />}
      {children}
    </button>
  )
}
const json = (x) => JSON.stringify(x, null, 2)
function download(content, name = 'sample.json') {
  let a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(String(value))
    toast.success('已复制到剪贴板')
  } catch {
    prompt('请选择并复制', String(value))
  }
}
function Copy({ v, children, label = '复制', c = 'icon' }) {
  return (
    <B i="copy" c={c} title={label} on={() => copy(v)}>
      {children}
    </B>
  )
}
function FileBtn({ on, maxBytes = 2097152, types = '.json,.txt', children = '导入', c = 'flat' }) {
  const active = React.useContext(Active)
  let input = ref()
  const reader = ref()
  const [percent, setPercent] = use(null)
  effect(() => () => reader.current?.abort(), [active])
  return (
    <>
      {percent === null ? (
        <B i="upload" c={c} on={() => input.current.click()}>
          {children}
        </B>
      ) : (
        <B c={c} on={() => reader.current.abort()}>
          取消 {percent}%
        </B>
      )}
      <input
        type="file"
        hidden
        ref={input}
        accept={types}
        onChange={async (e) => {
          const f = e.target.files[0]
          e.target.value = ''
          if (!f) return
          if (f.size > maxBytes)
            return toast.error(
              '文件过大，请选择不超过 ' + (maxBytes === 262144 ? '256 KiB' : '2 MiB') + ' 的文件',
            )
          const job = (reader.current = new FileReader())
          job.onload = () => on(job.result, '本地文件')
          job.onprogress = (e) => setPercent(Math.round((e.loaded / f.size) * 100))
          job.onerror = () => toast.error('读取失败，请重新选择文件')
          job.onloadend = () => {
            reader.current = null
            setPercent(null)
          }
          setPercent(0)
          job.readAsText(f)
        }}
      />
    </>
  )
}
function Drop({ name, i, children, c = '', left = false }) {
  let el = ref()
  effect(() => {
    let close = (e) => {
      if (!el.current?.contains(e.target) || e.key === 'Escape') el.current.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])
  return (
    <details className={'drop ' + c} ref={el}>
      <summary>
        {i && <I v={i} />}
        {name}
        <I v="down" />
      </summary>
      <div
        className={'pop ' + (left ? 'left' : '')}
        onClick={(e) => {
          if (e.target.closest('button')) el.current.open = false
        }}
      >
        {children}
      </div>
    </details>
  )
}
function Dialog({ title, close, children, wide = false }) {
  const el = ref()
  const active = React.useContext(Active)
  React.useLayoutEffect(() => {
    if (active) el.current.showModal()
    else el.current.close()
  }, [active])
  return (
    <dialog
      ref={el}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <section>
        <div className="between">
          <h2>{title}</h2>
          <B i="close" title="关闭" c="icon" on={close} />
        </div>
        {children}
      </section>
    </dialog>
  )
}
function Select({ v, on, items, label, ...props }) {
  return (
    <select aria-label={label} value={v} onChange={(e) => on(e.target.value)} {...props}>
      {Object.entries(items).map(([k, x]) => (
        <option key={k} value={k}>
          {x}
        </option>
      ))}
    </select>
  )
}
function Tabs({ opts, v, on }) {
  return (
    <div className="tabs">
      {Object.entries(opts).map(([k, x]) => (
        <B key={k} c={v === k ? 'sel' : ''} on={() => on(k)}>
          {x}
        </B>
      ))}
    </div>
  )
}
function Title({ id, children, status }) {
  const { toggleNav, openHelp } = React.useContext(Session)
  return (
    <div className={'toolbar tool-' + id}>
      <div className="row heading">
        <B i="panel" title="折叠或展开导航" c="icon pc" on={() => toggleNav(false)} />
        <B i="menu" title="工具导航" c="icon mobile" on={() => toggleNav(true)} />
        <h1>{pages[id][0]}</h1>
        <small className="status">
          <i />
          {status || '本地处理'}
        </small>
        <Favorite id={id} />
        <B i="help" c="icon" title="页面帮助" on={openHelp} />
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
function Find({ v, on, ph = '搜索' }) {
  return (
    <label className="find">
      <I v="search" />
      <input type="search" value={v} aria-label={ph} placeholder={ph} onChange={(e) => on(e.target.value)} />
    </label>
  )
}
function Alert({ good = false, children }) {
  return (
    <div role="status" className={'alert ' + (good ? 'good' : 'bad')}>
      <I v={good ? 'check' : 'help'} />
      <div>{children}</div>
    </div>
  )
}
function highlight(line) {
  return line
    .split(/("(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?)/g)
    .map((x, i, arr) =>
      i % 2 ? (
        <span key={i} className={x.startsWith('"') ? (/^\s*:/.test(arr[i + 1]) ? 'key' : 'str') : 'lit'}>
          {x}
        </span>
      ) : (
        x
      ),
    )
}
function Code({ value, cls = '' }) {
  return (
    <pre className={'code ' + cls}>
      {value.length > 30000
        ? value
        : value.split('\n').map((l, i) => (
            <div key={i}>
              <em>{i + 1}</em>
              <span>
                {highlight(l)}
                {!l && ' '}
              </span>
            </div>
          ))}
    </pre>
  )
}
function ReturnLink({ item }) {
  const { go } = React.useContext(Session)
  return item?.from ? (
    <B c="flat backto" i="back" on={() => go(item.from)}>
      返回{pages[item.from][0]}
    </B>
  ) : null
}
function Mark({ id }) {
  const Icon = icons[id]
  return <Icon aria-hidden="true" />
}
function Favorite({ id }) {
  const { stars, star } = React.useContext(Session)
  const yes = stars.includes(id)
  return (
    <button
      className={'icon favorite ' + (yes ? 'marked' : '')}
      title={yes ? '取消收藏' : '收藏'}
      aria-label={(yes ? '取消收藏' : '收藏') + pages[id][0]}
      aria-pressed={yes}
      onClick={() => star(id)}
    >
      <Star />
    </button>
  )
}
function Pager({ page, P, total, size = 30 }) {
  return total > size ? (
    <div className="row pager">
      <B i="back" c="icon" title="上一页" disabled={!page} on={() => P(page - 1)} />
      {page + 1} / {Math.ceil(total / size)}
      <B i="next" c="icon" title="下一页" disabled={(page + 1) * size >= total} on={() => P(page + 1)} />
    </div>
  ) : null
}
function PairLine({ labels, swap, run, reset }) {
  return (
    <div className="pairline">
      <div className="links">
        <b>基准</b>
        {labels[0] || '请选择记录'}
        <B c="icon" i="swap" title="交换方向" disabled={labels.length !== 2} on={swap} />
        <b>对照</b>
        {labels[1] || '请选择记录'}
      </div>
      <div className="row">
        <B c="flat" disabled={!labels.length} on={reset}>
          重选
        </B>
        <B i="diff" c="primary" disabled={labels.length !== 2} on={run}>
          对比所选 {labels.length} / 2
        </B>
      </div>
    </div>
  )
}
function ToolTabs({ names, tab, set }) {
  return (
    <div className="tooltabs">
      <Tabs
        opts={names}
        v={tab}
        on={(value) => {
          set(value)
          bringTop()
        }}
      />
    </div>
  )
}
const small = () => window.matchMedia('(max-width:699px)').matches
function bringTop() {
  if (small()) window.scrollTo(0, 0)
}
function Grid({ cols, rows, empty = '没有符合条件的差异' }) {
  let [page, P] = use(0)
  effect(() => P(0), [rows.length])
  return (
    <>
      {rows.length ? (
        <div className="overflow">
          <table>
            <thead>
              <tr>
                {cols.map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * 30, page * 30 + 30).map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} data-head={cols[j]}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">{empty}</div>
      )}
      <Pager page={page} P={P} total={rows.length} />
    </>
  )
}

export {
  I,
  B,
  json,
  download,
  copy,
  Copy,
  FileBtn,
  Drop,
  Dialog,
  Select,
  Tabs,
  Title,
  Find,
  Alert,
  Code,
  ReturnLink,
  Mark,
  Favorite,
  Pager,
  PairLine,
  ToolTabs,
  bringTop,
  small,
  Grid,
  Session,
}
