import { parsePointer } from '@/qa/packages/json-engine/pointer'
import { SendMenu } from '@/components/ui/send-menu'
import { CodeEditor } from '@/components/ui/code-editor'
import { openSearchPanel } from '@codemirror/search'
import React, { useState as use, useRef as ref, useEffect as effect } from 'react'
import {
  B,
  json,
  download,
  Copy,
  Select,
  Title,
  Alert,
  ReturnLink,
  ToolTabs,
  bringTop,
  Grid,
  Session,
} from './shared'
import useWorker from './useWorker'
import Edit from './Edit'
import { pages } from './registry'
const order = {
  order_id: 'ORD-1042',
  status: 'in_transit',
  items: 2,
  shipping: { city: 'Seattle', postal_code: '98101' },
  expedited: false,
}
const changed = {
  order_id: 'ORD-1042',
  status: 'delivered',
  items: 3,
  shipping: { city: 'Seattle', postal_code: '98109' },
  delivered_at: '2026-12-25T10:00:00Z',
}
const baseSchema = {
  type: 'object',
  required: ['order_id', 'status', 'items'],
  properties: {
    order_id: { type: 'string' },
    status: { type: 'string' },
    items: { type: 'integer', minimum: 1 },
  },
}
const samples = {
  format: [JSON.stringify(order), ''],
  schema: [json({ ...order, items: '2' }), json(baseSchema)],
  diff: [json(order), json(changed)],
}

// Walk validated tokens, retaining source offsets for error selection.
function pointerSpan(src, ptr) {
  let path = parsePointer(ptr),
    re = /"(?:\\.|[^"\\])*"|[^\s,\[\]{}:"]+|[\[\]{}]/g,
    span
  function walk(token, depth) {
    let start = token.index,
      t = token[0]
    if (t === '{' || t === '[') {
      let i = 0,
        entry
      while ((entry = re.exec(src)) && !['}', ']'].includes(entry[0])) {
        let k = t === '{' ? JSON.parse(entry[0]) : String(i++)
        walk(t === '{' ? re.exec(src) : entry, depth >= 0 && path[depth] === k ? depth + 1 : -1)
      }
    }
    if (depth === path.length) span = [start, re.lastIndex]
  }
  walk(re.exec(src), 0)
  return span
}
function focusRange(el, range) {
  requestAnimationFrame(() => {
    let node = el.current
    if (!node) return
    let [a, b] = range
    const length = node.state.doc.length
    node.focus()
    node.dispatch({
      selection: { anchor: Math.min(a, length), head: Math.min(b, length) },
      scrollIntoView: true,
    })
    node.dom.scrollIntoView({ block: 'center' })
  })
}
function Failure({ r, jump }) {
  let issue = r.issue,
    raw = issue?.message || r.message || '',
    side = r.status === 'invalid_schema' || ['right', 'schema'].includes(r.input) ? 1 : 0
  let missing = raw.match(/must have required property '(.+)'/),
    strict = raw.match(/required property "(.+?)" is not defined/),
    type = raw.match(/^must be (string|number|integer|array|object|boolean|null)$/)
  let reason = missing
    ? '缺少必填字段 ' + missing[1]
    : strict
      ? '请在 properties 中定义必填字段 ' + strict[1]
      : type
        ? '应为' +
          {
            string: '字符串',
            number: '数字',
            integer: '整数',
            array: '数组',
            object: '对象',
            boolean: '布尔值',
            null: '空值',
          }[type[1]]
        : raw.startsWith('strict mode: unknown keyword')
          ? '规则包含无法识别的关键字 ' + raw.split('keyword ')[1]
          : raw
  let path = issue?.instancePath ?? '',
    offset = issue?.offset
  return (
    <div className="problem">
      <Alert>
        <b>
          {r.status === 'invalid_data'
            ? '校验未通过'
            : r.status === 'invalid_schema'
              ? 'Schema 配置有误'
              : issue?.line
                ? 'JSON 解析错误'
                : '未完成'}
        </b>
        　{issue?.line ? '第 ' + issue.line + ' 行，第 ' + issue.column + ' 列' : path} {reason}
        {(issue || r.status === 'invalid_schema') && (
          <B
            c="flat"
            i="search"
            on={() => jump(side, path, offset, strict?.[1] || raw.match(/unknown keyword "(.+?)"/)?.[1])}
          >
            {side ? '定位到' + (r.input === 'right' ? '对照' : '规则') : '定位到数据'}
          </B>
        )}
        {reason !== raw && (
          <details>
            <summary>原始信息</summary>
            {raw}
          </details>
        )}
      </Alert>
    </div>
  )
}
function FieldPicker({ left, right, initial, close }) {
  const { send } = React.useContext(Session)
  const [side, setSide] = use(initial.side)
  const [path, setPath] = use(initial.path)
  const [text, setText] = use(null)
  const [error, setError] = use('')
  const label = side ? '对照 JSON' : '基准 JSON'
  function extract() {
    const source = side ? right : left
    try {
      const range = pointerSpan(source, path)
      if (!range) throw new Error(label + ' 中没有这个字段，请检查路径或切换数据来源。')
      setText(source.slice(...range))
      setError('')
    } catch (e) {
      setError(e.message)
      setText(null)
    }
  }
  effect(() => {
    if (initial.extract) extract()
  }, [initial])

  const payload = { a: text, sa: label + ' · ' + (path || '根节点') }
  return (
    <div className="extract-box">
      <form
        className="handoff-row"
        onSubmit={(e) => {
          e.preventDefault()
          extract()
        }}
      >
        <Select
          label="提取来源"
          items={{ 0: '基准 JSON', 1: '对照 JSON' }}
          v={side}
          on={(v) => {
            setSide(+v)
            setText(null)
            setError('')
          }}
        />
        <input
          aria-label="JSON Pointer"
          placeholder="/items/0/id"
          value={path}
          onChange={(e) => {
            setPath(e.target.value)
            setText(null)
            setError('')
          }}
        />
        <button className="primary">提取</button>
        <B i="close" c="icon" title="关闭提取" on={close} />
      </form>
      {error ? (
        <p role="alert">{error}</p>
      ) : text === null ? (
        <small>使用 JSON Pointer，留空提取根节点。字段名中的 / 写作 ~1，~ 写作 ~0。</small>
      ) : (
        <>
          <pre>{text}</pre>
          <div className="handoff-row">
            <small>
              {label} · {path || '根节点'}
            </small>
            <Copy label="复制提取值" c="flat" v={text}>
              复制
            </Copy>
            <B i="download" c="flat" on={() => download(text, 'field.json')}>
              下载
            </B>
            <SendMenu
              items={[
                [pages.format[0], () => send('format', payload)],
                ['作为 Mock 响应', () => send('mock', payload)],
              ]}
            />
          </div>
        </>
      )}
    </div>
  )
}

function Delta({ r, jump, left, right, children }) {
  const { send } = React.useContext(Session)
  const [pick, setPick] = use(null)
  const header = ref()
  function choose(side, path, extract = true) {
    setPick({ side, path, extract })
    requestAnimationFrame(() => header.current?.scrollIntoView({ block: 'center' }))
  }

  let [filter, F] = use('all'),
    diffs = r.differences,
    labels = { added: '新增', removed: '删除', modified: '修改', moved: '移动' }
  return (
    <div className="box">
      <div className="bar delta-head" ref={header}>
        <b>
          {diffs.length
            ? '发现 ' + diffs.length + ' 处差异'
            : r.outcome === 'equal_under_ignore'
              ? '忽略指定字段后一致'
              : '两份数据一致'}
        </b>
        <div className="row">
          {children}
          <Select label="差异类型" v={filter} on={F} items={{ all: '全部类型', ...labels }} />
          <B c="flat" i="search" on={() => choose(1, '', false)}>
            提取字段
          </B>
          <SendMenu
            items={[
              ['基准 JSON 格式化', () => send('format', { a: left, sa: 'JSON 对比 · 基准' })],
              ['对照 JSON 格式化', () => send('format', { a: right, sa: 'JSON 对比 · 对照' })],
              [
                '差异 JSON 格式化',
                () => send('format', { a: JSON.stringify(r.differences), sa: 'JSON 对比 · 全部差异' }),
              ],
            ]}
          />
          <B i="download" c="flat" title="导出完整差异报告" on={() => download(json(r), 'diff.json')}>
            报告
          </B>
        </div>
      </div>
      {pick && (
        <FieldPicker
          key={JSON.stringify(pick)}
          left={left}
          right={right}
          initial={pick}
          close={() => setPick(null)}
        />
      )}
      {r.ignores.length > 0 && (
        <p className="note">
          忽略规则　{r.ignores.map((x) => x.pointer + (x.status === 'unhit' ? '（未命中）' : '')).join('，')}
        </p>
      )}
      {diffs.length > 0 && (
        <Grid
          cols={['类型', '字段路径', '原值', '新值', '操作']}
          rows={diffs
            .filter((d) => filter === 'all' || filter === d.kind)
            .map((d) => [
              <span className={'tag ' + d.kind}>{labels[d.kind]}</span>,
              <button
                className="pathlink"
                onClick={() => jump(d.leftPath == null ? 1 : 0, d.leftPath ?? d.rightPath)}
              >
                {d.leftPath != null && d.rightPath != null && d.leftPath !== d.rightPath
                  ? d.leftPath + ' → ' + d.rightPath
                  : (d.rightPath ?? d.leftPath) || '根节点'}
              </button>,
              <code>{JSON.stringify(d.before) ?? '—'}</code>,
              <code>{JSON.stringify(d.after) ?? '—'}</code>,
              <B
                c="flat extract-link"
                on={() => choose(d.rightPath == null ? 0 : 1, d.rightPath ?? d.leftPath)}
              >
                提取
              </B>,
            ])}
        />
      )}
    </div>
  )
}
export default function JsonTool({ id, incoming, mark }) {
  const { send } = React.useContext(Session)
  let [a, U] = use(samples[id][0]),
    [b, V] = use(samples[id][1]),
    [r, R] = use(null),
    [indent, N] = use('2'),
    [draft, D] = use('2020-12'),
    [settings, S] = use(false),
    [ignore, G] = use(''),
    [array, J] = use(''),
    [key, K] = use(''),
    [tab, T] = use('a'),
    [sa, A] = use('订单示例'),
    [sb, Bs] = use('订单示例'),
    [previous, Prev] = use(null),
    [full, Full] = use(false),
    [undo, Undo] = use(null),
    w = useWorker('json', R),
    output = ref(),
    left = ref(),
    right = ref(),
    custom = ref(false)
  let fmt = id === 'format',
    diff = id === 'diff',
    second = diff ? '对照 JSON' : 'JSON Schema',
    first = fmt ? '原始 JSON' : diff ? '基准 JSON' : '待校验数据'
  function reset() {
    w.cancel()
    R(null)
    mark()
    custom.current = true
    Undo(null)
    Full(false)
  }
  function run(x = a, y = b, ind = indent, opts, auto = false) {
    R(null)
    Full(false)
    if (!x.trim() || (!fmt && !y.trim())) {
      T(!x.trim() ? 'a' : 'b')
      return
    }
    if (!auto) {
      T('out')
      S(false)
      bringTop()
    }
    w.run({
      jobId: 1,
      task: fmt
        ? { kind: id, data: x, indent: ind === 'tab' ? '\t' : +ind }
        : diff
          ? {
              kind: id,
              left: x,
              right: y,
              options: opts ?? {
                ignore: ignore
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean),
                ...(key || array ? { arrayKey: { array, key } } : {}),
              },
            }
          : { kind: id, data: x, schema: y, draft },
    })
  }
  function jump(side, path, offset, word) {
    let str = side ? b : a,
      span
    if (offset != null) span = [offset, offset + 1]
    else if (r?.status === 'invalid_schema') {
      let idx = word ? str.indexOf(JSON.stringify(word)) : -1
      span = idx >= 0 ? [idx, idx + word.length + 2] : [0, 1]
    } else span = pointerSpan(str, path) || [0, 1]
    T(side ? 'b' : 'a')
    Full(false)
    focusRange(side ? right : left, span)
  }
  function setAll(x, y, s1, s2, opts = { ignore: [] }, auto = false) {
    w.cancel()
    R(null)
    Full(false)
    S(false)
    U(x)
    V(y)
    A(s1)
    Bs(s2)
    G(opts.ignore?.join('\n') || '')
    J(opts.arrayKey?.array || '')
    K(opts.arrayKey?.key || '')
    T('a')
    if (fmt || y.trim()) run(x, y, indent, opts, auto)
    else T('b')
  }
  React.useLayoutEffect(() => {
    if (!incoming) {
      run(a, b, indent, undefined, true)
      return
    }
    let one = !fmt && incoming.b === undefined
    if (one && custom.current && b.trim()) Prev({ text: b, label: sb })
    else if (!one) Prev(null)
    Undo(null)
    custom.current = true
    setAll(incoming.a, incoming.b || '', incoming.sa, incoming.sb || '尚未指定')
  }, [incoming])
  function example() {
    if (!undo) Undo({ a, b, sa, sb, ignore, array, key, previous, custom: custom.current, tab, r })
    custom.current = false
    Prev(null)
    setAll(...samples[id], '订单示例', '订单示例', { ignore: [] })
  }
  function restore() {
    w.cancel()
    R(undo.r)
    U(undo.a)
    V(undo.b)
    A(undo.sa)
    Bs(undo.sb)
    G(undo.ignore)
    J(undo.array)
    K(undo.key)
    Prev(undo.previous)
    custom.current = undo.custom
    T(undo.tab)
    Undo(null)
  }
  function change(side, v, source) {
    reset()
    ;(side ? V : U)(v)
    const origin = side ? sb : sa
    let title =
      origin === '订单示例' || origin === '尚未指定' || origin === '手动编辑'
        ? '手动编辑'
        : origin.replace(/（已编辑）$/, '') + '（已编辑）'
    ;(side ? Bs : A)(v ? source || title : '尚未指定')
  }
  let result = fmt
    ? r?.status === 'formatted'
    : diff
      ? ['changed', 'identical', 'equal_under_ignore'].includes(r?.status)
      : r?.status === 'valid'
  let ready = a.trim() && (fmt || b.trim()),
    src = sa + ' · 格式化结果',
    missing = !a.trim() ? first : second
  return (
    <>
      <Title id={id}>
        {undo ? (
          <B c="flat" i="back" on={restore}>
            撤销示例
          </B>
        ) : (
          <B i="again" c="flat" on={example}>
            加载示例
          </B>
        )}
        {diff ? (
          <B i="settings" on={() => S(!settings)}>
            对比规则{ignore || key ? ' · 已设' : ''}
          </B>
        ) : fmt ? (
          <Select
            label="缩进"
            v={indent}
            items={{ 2: '2 空格', 4: '4 空格', tab: 'Tab', 0: '压缩' }}
            on={(v) => {
              N(v)
              run(a, b, v)
            }}
          />
        ) : (
          <Select
            label="Schema 版本"
            v={draft}
            items={{ '2020-12': '2020-12', 'draft-07': 'Draft-07' }}
            on={(v) => {
              D(v)
              reset()
            }}
          />
        )}
        <B
          c="primary"
          disabled={!ready && !w.busy}
          i={w.busy ? 'close' : id}
          on={() => (w.busy ? w.cancel() : run())}
        >
          {w.busy ? '取消' : fmt ? (indent === '0' ? '压缩' : '格式化') : diff ? '开始对比' : '开始校验'}
        </B>
      </Title>
      {w.busy && <progress aria-label="正在处理 JSON" />}
      {incoming && (
        <div className="origin">
          <ReturnLink item={incoming} />
          <span>
            {sa}
            {!fmt && b.trim() ? '　→　' + sb : ''}
          </span>
        </div>
      )}
      {!ready && (
        <div className="waiting">
          <b>等待 {missing}</b>　请粘贴或导入后再{fmt ? '格式化' : diff ? '对比' : '校验'}。
          {a.trim() && previous && (
            <B
              i="again"
              on={() => {
                change(1, previous.text, previous.label)
                T('b')
              }}
            >
              沿用上次{diff ? '对照' : '规则'}
            </B>
          )}
        </div>
      )}
      <ToolTabs
        tab={tab}
        set={T}
        names={
          fmt
            ? { a: '原文', out: '结果' }
            : diff
              ? { a: '基准', b: '对照', out: '差异' + (r?.report ? ' ' + r.report.differences.length : '') }
              : { a: '数据', b: '规则', out: '结果' }
        }
      />
      {settings && (
        <div className="box rule">
          <label>
            忽略路径，每行一项
            <textarea
              value={ignore}
              rows="2"
              placeholder="/status"
              onChange={(e) => {
                G(e.target.value)
                reset()
              }}
            />
          </label>
          <label>
            数组路径（根数组留空）
            <input
              value={array}
              placeholder="/products"
              onChange={(e) => {
                J(e.target.value)
                reset()
              }}
            />
          </label>
          <label>
            业务键字段
            <input
              value={key}
              placeholder="id"
              onChange={(e) => {
                K(e.target.value)
                reset()
              }}
            />
          </label>
          <B
            on={() => {
              G('')
              J('')
              K('')
              reset()
            }}
          >
            重置规则
          </B>
        </div>
      )}
      <div className={'deskarea ' + (full ? 'full ' : '') + 'tab-' + tab}>
        <div className={'editors ' + id}>
          <Edit
            label={first}
            v={a}
            editorRef={left}
            source={sa}
            on={(v, s) => change(0, v, s)}
            extra={fmt && <small>{a.length} 字符</small>}
          />
          {fmt ? (
            <div className="editor box outputfmt">
              <div className="bar">
                <b>格式化结果</b>
                {result && (
                  <div className="row">
                    <B c="icon" i="search" title="查找结果" on={() => openSearchPanel(output.current)} />
                    <Copy c="flat" v={r.text}>
                      复制
                    </Copy>
                    <B c="icon" title="下载 JSON" i="download" on={() => download(r.text)} />
                    <SendMenu
                      items={['json2code', 'yaml', 'base64', 'url', 'mock'].map((k) => [
                        k === 'mock' ? '作为 Mock 响应' : pages[k][0],
                        () => send(k, { a: r.text, sa: src }),
                      ])}
                    />
                  </div>
                )}
              </div>
              {result ? (
                <>
                  <div className="editarea">
                    <CodeEditor
                      label="格式化结果"
                      viewRef={output}
                      value={r.text}
                      height="100%"
                      readOnly
                      wrap
                    />
                  </div>
                  <div className="editfoot between">
                    <small>
                      {r.lines} 行 · {r.bytes} B
                    </small>
                    <div className="row">
                      <B c="flat" i="schema" on={() => send('schema', { a: r.text, sa: src })}>
                        去校验
                      </B>
                      <B c="flat" i="diff" on={() => send('diff', { a: r.text, sa: src })}>
                        去对比
                      </B>
                    </div>
                  </div>
                </>
              ) : (
                !r && <div className="empty">{w.busy ? '正在处理…' : '运行后查看结果'}</div>
              )}
            </div>
          ) : (
            <Edit
              label={second}
              editorRef={right}
              v={b}
              source={sb}
              ph={diff ? '请粘贴或导入对照 JSON' : '请粘贴或导入 Schema'}
              on={(v, s) => change(1, v, s)}
            >
              {diff && (
                <B
                  i="swap"
                  c="icon"
                  title="交换两侧"
                  on={() => {
                    V(a)
                    U(b)
                    A(sb)
                    Bs(sa)
                    reset()
                    run(b, a)
                  }}
                />
              )}
            </Edit>
          )}
        </div>
        <div className="outcome">
          {w.error && <Alert>{w.error}</Alert>}
          {r && !result && <Failure r={r} jump={jump} />}
          {result && diff && (
            <Delta r={r.report} jump={jump} left={a} right={b}>
              <B c="expandresult flat" i="expand" on={() => Full(!full)}>
                {full ? '显示输入' : '展开结果'}
              </B>
            </Delta>
          )}
          {result && id === 'schema' && (
            <Alert good>
              <b>校验通过</b>　数据符合当前 Schema · {r.draft}
            </Alert>
          )}
          {!fmt && !r && !w.error && (
            <p className="note">
              {w.busy
                ? '处理中…'
                : !ready
                  ? '输入尚未齐全。'
                  : '请点击「' + (diff ? '开始对比' : '开始校验') + '」。'}
            </p>
          )}
        </div>
      </div>
    </>
  )
}
