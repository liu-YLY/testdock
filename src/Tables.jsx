import { SendMenu } from '@/components/ui/send-menu'
import { Active } from './activity'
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
const tables = [
  'order_id,status,amount\n1041,shipped,120.00\n1042,pending,58.00\n1043,shipped,32.00\n1044,delivered,55.00',
  'order_id,status,amount\n1041,shipped,120.00\n1042,shipped,68.00\n1044,delivered,55.00\n1045,pending,29.00',
]
function TableJson({ label, text, delimiter }) {
  const { send } = React.useContext(Session)
  const [latest, setOutput] = use(null)
  const w = useWorker('csv', setOutput)
  React.useLayoutEffect(() => {
    w.cancel()
    setOutput(null)
  }, [text, delimiter])
  return (
    <div className="table-json">
      <div className="handoff-row">
        {latest ? (
          <>
            <small>{latest.count} 行 · 所有值按字符串保留</small>
            <Copy label={'复制' + label + ' JSON'} c="flat" v={latest.text}>
              复制
            </Copy>
            <B c="flat" i="download" on={() => download(latest.text, label + '.json')}>
              下载
            </B>
            <SendMenu
              items={Object.entries({
                format: 'JSON 格式化',
                diff: '作为对比基准',
                schema: 'Schema 校验',
                mock: '作为 Mock 响应',
              }).map(([k, name]) => [name, () => send(k, { a: latest.text, sa: label + ' · 全部行' })])}
            />
          </>
        ) : (
          <>
            <small>保留前导零和空字符串</small>
            <B
              c="flat"
              on={() => (w.busy ? w.cancel() : w.run({ convert: { text, delimiter } }))}
              disabled={!text.trim()}
            >
              {w.busy ? '取消转换' : '转为 JSON'}
            </B>
          </>
        )}
      </div>
      {w.error && <Alert>{w.error}</Alert>}
      {latest && (
        <details>
          <summary>预览 JSON</summary>
          <pre>
            {latest.text.slice(0, 5000)}
            {latest.text.length > 5000 ? '…（仅预览前 5000 个字符）' : ''}
          </pre>
        </details>
      )}
    </div>
  )
}
export default function Tables({ incoming, mark }) {
  const { toast, send } = React.useContext(Session)
  const [origins, Origins] = use(['', '']),
    edited = ref(false)
  let [data, U] = use(tables),
    [sep, S] = use(['auto', 'auto']),
    [fields, F] = use([]),
    [keys, K] = use(['order_id']),
    [r, R] = use(null),
    [filter, G] = use('all'),
    [gone, H] = use([]),
    [tab, T] = use('a'),
    [undo, Undo] = use(null),
    [pending, P] = use(false),
    [raw, Raw] = use(false),
    timer = ref(),
    isExample = ref(true)
  const active = React.useContext(Active)
  let w = useWorker('csv', (value) => {
    if (value.columns) {
      F(value.columns)
      const missing = keys.filter((k) => !value.columns.includes(k))
      if (isExample.current && missing.length) {
        K([])
        H([])
        isExample.current = false
      } else H(missing)
    } else {
      R(value)
      F(value.headers.left.filter((k) => value.headers.right.includes(k)))
      G('all')
      Raw(false)
    }
  })
  function run(cols, d = data, s = sep) {
    R(null)
    w.run({ left: { text: d[0], delimiter: s[0] }, right: { text: d[1], delimiter: s[1] }, keys: cols })
  }
  function update(i, v, delim) {
    edited.current = true
    mark()
    let d = [...data],
      s = [...sep]
    d[i] = v
    s[i] = delim
    U(d)
    S(s)
    F([])
    R(null)
    G('all')
    Undo(null)
    P(true)
    w.cancel()
    clearTimeout(timer.current)
  }
  effect(() => {
    if (!active || !pending) return
    timer.current = setTimeout(() => {
      P(false)
      if (data.every((x) => x.trim())) run(null)
    }, 220)
    return () => clearTimeout(timer.current)
  }, [active, pending, data, sep])

  function demo() {
    clearTimeout(timer.current)
    P(false)
    Undo({
      data,
      sep,
      keys,
      tab,
      fields,
      gone,
      r,
      filter,
      raw,
      origins,
      edited: edited.current,
      example: isExample.current,
    })
    Origins(['', ''])
    edited.current = false
    isExample.current = true
    S(['auto', 'auto'])
    U(tables)
    K(['order_id'])
    H([])
    T('a')
    run(['order_id'], tables, ['auto', 'auto'])
  }
  function restore() {
    w.cancel()
    Origins(undo.origins)
    edited.current = undo.edited
    isExample.current = undo.example
    U(undo.data)
    S(undo.sep)
    K(undo.keys)
    F(undo.fields)
    H(undo.gone)
    T(undo.tab)
    R(undo.r)
    G(undo.filter)
    Raw(undo.raw)
    Undo(null)
  }
  effect(() => {
    if (!incoming) run(keys)
    return () => clearTimeout(timer.current)
  }, [])
  effect(() => {
    if (!incoming) return
    const i = incoming.side
    const d = edited.current ? [...data] : ['', ''],
      labels = edited.current ? [...origins] : ['', ''],
      del = edited.current ? [...sep] : ['auto', 'auto']
    clearTimeout(timer.current)
    w.cancel()
    P(false)
    R(null)
    G('all')
    Raw(false)
    Undo(null)
    edited.current = true
    isExample.current = false
    labels[i] = incoming.sa
    d[i] = incoming.a
    del[i] = ','
    Origins(labels)
    U(d)
    S(del)
    K([])
    F([])
    H([])
    T(i ? 'a' : 'b')
    if (d.every((v) => v.trim())) run(null, d, del)
  }, [incoming])
  let kinds = { changed: '字段变化', left: '仅基准表', right: '仅对照表' },
    ready = keys.length > 0 && fields.length > 0 && !gone.length
  function start() {
    isExample.current = false
    run(keys)
    T('out')
    bringTop()
  }
  return (
    <>
      <Title id="csv">
        {undo ? (
          <B c="flat" i="back" on={restore}>
            撤销示例
          </B>
        ) : (
          <B c="flat" i="again" disabled={pending || w.busy} on={demo}>
            加载示例
          </B>
        )}
        {r && (
          <B i="download" on={() => download(json(r), 'reconcile.json')}>
            导出报告
          </B>
        )}
      </Title>
      {origins.some(Boolean) && (
        <div className="batchlink">
          <ReturnLink item={incoming} />
          <span>
            {origins
              .map((label, i) => (label ? (i ? '对照表' : '基准表') + '来自 ' + label : ''))
              .filter(Boolean)
              .join(' ／ ')}
          </span>
          {data.includes('') && (
            <B
              c="flat"
              i="copy"
              on={() => {
                const i = data.indexOf('')
                update(i, data[1 - i], sep[1 - i])
                T(i ? 'b' : 'a')
                Origins(origins.map((x, j) => (j === i ? '另一表的副本' : x)))
              }}
            >
              复制到空表
            </B>
          )}
        </div>
      )}
      <ToolTabs names={{ a: '基准表', b: '对照表', out: '结果' }} tab={tab} set={T} />
      <div className={'csvwork tab-' + tab}>
        <div className="editors csv">
          {['基准表', '对照表'].map((x, i) => (
            <Edit
              key={i}
              footer={<TableJson label={x} text={data[i]} delimiter={sep[i]} />}
              label={x}
              v={data[i]}
              on={(v) => {
                update(i, v, sep[i])
                if (origins[i]) Origins(origins.map((x, j) => (j === i ? '' : x)))
              }}
              ph="粘贴含表头的 CSV 或 TSV"
              types=".csv,.tsv,.txt"
            >
              <Select
                label={x + '分隔符'}
                v={sep[i]}
                items={{ auto: '自动', ',': '逗号', '\t': 'Tab', ';': '分号' }}
                on={(v) => update(i, data[i], v)}
              />
            </Edit>
          ))}
        </div>
        <div className="box keybar between">
          <div className="actions">
            <b>匹配键</b>
            {fields.map((x) => (
              <B
                key={x}
                c={keys.includes(x) ? 'active' : ''}
                i={keys.includes(x) ? 'check' : null}
                on={() => {
                  if (!keys.includes(x) && keys.length === 5) return toast('最多选择五列')
                  isExample.current = false
                  K(keys.includes(x) ? keys.filter((v) => x !== v) : [...keys, x])
                  R(null)
                  Undo(null)
                }}
              >
                {x}
              </B>
            ))}
            {!fields.length && (
              <small>
                {pending || w.busy
                  ? '正在识别表头…'
                  : !data[0].trim()
                    ? '请补充基准表'
                    : !data[1].trim()
                      ? '请补充对照表'
                      : '请检查两份表的同名列'}
              </small>
            )}
          </div>
          <B i="csv" c="primary" on={w.busy ? w.cancel : start} disabled={!w.busy && (!ready || pending)}>
            {w.busy ? '取消' : '开始对账'}
          </B>
        </div>
        {w.busy && <progress aria-label="正在处理表格" />}
        {!w.busy && !pending && !fields.length && data.every((x) => x.trim()) && (
          <B c="flat" on={() => run(null)}>
            重新识别表头
          </B>
        )}
        {w.error && <Alert>{w.error}</Alert>}
        {gone.length > 0 && !w.error && !pending && (
          <Alert>
            原匹配键不可用　{gone.join('、')}。请重新确认匹配键。
            <B
              on={() => {
                K(keys.filter((k) => fields.includes(k)))
                H([])
              }}
            >
              移除失效键
            </B>
          </Alert>
        )}
        {!r && !pending && !w.busy && !w.error && !gone.length && (
          <p className="note">
            {ready ? '上次结果已失效，匹配键已保留。请重新对账。' : '请选择 1–5 个共有列。'}
          </p>
        )}
        <div className="outcome">
          {r && (
            <div className="box report">
              <div className="bar">
                <b>
                  {r.partial ? '部分完成' : '对账完成'}　
                  <small>
                    已比较 {r.unchanged + r.counts.changed} 对　匹配键 {r.keys.join(' + ')}
                  </small>
                </b>
                <div className="handoff-row">
                  <SendMenu
                    items={[
                      [
                        '差异 JSON 格式化',
                        () => send('format', { a: JSON.stringify(r.changes), sa: 'CSV 对账 · 全部差异' }),
                      ],
                      [
                        '完整报告 JSON 格式化',
                        () => send('format', { a: JSON.stringify(r), sa: 'CSV 对账 · 完整报告' }),
                      ],
                    ]}
                  />
                  <B i="download" c="flat" on={() => download(json(r.changes), 'changes.json')}>
                    导出差异
                  </B>
                  <Select label="差异筛选" items={{ all: '全部差异', ...kinds }} v={filter} on={G} />
                </div>
              </div>
              {r.partial && (
                <Alert>
                  <b>
                    未参与对比　基准表 {r.skipped.filter((x) => x.side === 'left').length} 行 · 对照表{' '}
                    {r.skipped.filter((x) => x.side === 'right').length} 行
                  </b>
                  <p>
                    {r.issues.some((x) => x.kind === 'duplicate')
                      ? '存在重复键。可加选匹配列，或检查原行。'
                      : ''}
                    {r.issues.some((x) => x.kind === 'empty') ? '存在空键，请补齐空值。' : ''}
                  </p>
                  <B c="flat" on={() => Raw(!raw)}>
                    {raw ? '收起原行' : '查看原行'}
                  </B>
                </Alert>
              )}
              {raw && r.partial && (
                <Grid
                  cols={['表格', '记录号', '原因', '原始行']}
                  rows={r.skipped.map((x) => [
                    x.side === 'left' ? '基准表' : '对照表',
                    x.number,
                    x.reason,
                    <code>{JSON.stringify(x.values)}</code>,
                  ])}
                />
              )}
              <p className="note">
                一致 {r.unchanged}　变化 {r.counts.changed}　仅基准表 {r.counts.left}　仅对照表 {r.counts.right}
              </p>
              {['left', 'right'].map(
                (side) =>
                  r.onlyColumns[side].length > 0 && (
                    <p key={side} className="note">
                      {kinds[side]}的列　{r.onlyColumns[side].join('、')}
                    </p>
                  ),
              )}
              <Grid
                empty={
                  filter !== 'all'
                    ? '当前筛选没有匹配项'
                    : r.partial
                      ? '已比较的范围内没有变化，仍有记录待处理'
                      : r.onlyColumns.left.length + r.onlyColumns.right.length
                        ? '共有字段无变化，请核对单侧列'
                        : '全部记录一致'
                }
                cols={['类型', keys.join(' + '), '基准表', '对照表']}
                rows={r.changes
                  .filter((x) => filter === 'all' || filter === x.kind)
                  .map((x) => [
                    <span className={'tag ' + x.kind}>{kinds[x.kind]}</span>,
                    x.key.join(' / '),
                    ...['left', 'right'].map((side) =>
                      x.kind === 'changed'
                        ? x.cells.map((c) => (
                            <div key={c.column}>
                              {c.column}　<code>{c[side] || '（空）'}</code>
                            </div>
                          ))
                        : x.kind === side
                          ? x.row.values.join(' · ')
                          : '—',
                    ),
                  ])}
              />
            </div>
          )}
        </div>
      </div>
    </>
  )
}
