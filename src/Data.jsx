import { SendMenu } from '@/components/ui/send-menu'
import React, { useState as use, useRef as ref, useEffect as effect } from 'react'
import {
  I,
  B,
  json,
  download,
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
  Pager,
  PairLine,
  small,
  Session,
} from './shared'
import useWorker from './useWorker'
import { COUNTRY_PRESETS as countries, TEMPLATE_LABELS as templates } from 'fixtures/presets.ts'
import { fixtureSchema } from 'fixtures/schemas.ts'
import {
  createFixtureConfig,
  exportFixtureConfig,
  importFixtureConfig,
  configFromMeta,
} from 'fixtures/config.ts'
import { fixturesCsv } from 'fixtures/csv.ts'
import {
  fixturePerson,
  fixtureAddress,
  fullAddress,
  fixtureSearchText,
  moneyParts,
} from 'features/data/presentation.ts'
function Stamp({ country }) {
  return (
    <svg className="stamp" viewBox="0 0 185 100" fill="none" stroke="currentColor">
      {[0, 7, 14, 21, 28].map((n) => (
        <path key={n} d={'M3 ' + (32 + n) + ' q18 -7 36 0t36 0 36 0'} />
      ))}
      <g transform="rotate(-12 130 50)">
        <circle cx="130" cy="50" r="42" strokeWidth="2" />
        <circle cx="130" cy="50" r="37" />
        <path d="M100 36h60m-60 28h60" />
        <text x="130" y="59" fontSize="26" fontWeight="700" fill="currentColor" textAnchor="middle">
          {country}
        </text>
        <path d="m130 18 2 5 6 1-4 4 1 5-5-3-5 3 1-5-4-4 6-1zM118 74h24m-21 5h18" />
      </g>
    </svg>
  )
}
export default function Data() {
  const { send, toast } = React.useContext(Session)
  let [opt, O] = use({
      country: 'US',
      template: 'recipient',
      addressMode: 'linked-geography',
      quantity: 6,
      seed: 4827,
      referenceTime: '2026-12-25T00:00:00.000Z',
    }),
    [out, R] = use(),
    [index, X] = use(0),
    [q, Q] = use(''),
    [tab, T] = use('detail'),
    [show, S] = use(false),
    [page, P] = use(0),
    [error, E] = use('')
  let [fold, Fold] = use(false),
    [slow, setSlow] = use(false),
    [compare, Compare] = use(false),
    [pick, Pick] = use([]),
    rail = ref()
  let worker = useWorker('data', (r) => {
    // Commit the random seed with its results, keeping any edits made while generating.
    O((current) => (current === opt ? configFromMeta(r.meta) : current))
    Compare(false)
    Pick([])
    R(r)
    X(0)
    P(0)
    Q('')
    T('detail')
  })
  effect(() => {
    if (!worker.busy) {
      setSlow(false)
      return
    }
    const timer = setTimeout(() => setSlow(true), 300)
    return () => clearTimeout(timer)
  }, [worker.busy])
  const showProgress = worker.busy && slow
  const progress = worker.progress
  function generate(opts) {
    try {
      E('')
      let config = createFixtureConfig({ ...opts, seed: Number(opts.seed), quantity: Number(opts.quantity) })
      worker.run({ jobId: 1, kind: 'generate', config })
    } catch (e) {
      E(e.message)
    }
  }
  effect(() => generate(opt), [])
  let rec = out?.records[index],
    p = rec && fixturePerson(rec),
    a = rec && fixtureAddress(rec),
    meta = out?.meta
  let list =
    out?.records
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => !q || fixtureSearchText(r).includes(q.toLowerCase())) || []
  function hand(all) {
    send('schema', {
      sa: all ? batch : recordName(index),
      sb: templates[meta.template] + (all ? ' · 批量规则' : ' · 单条规则'),
      a: json(all ? out.records : rec),
      b: json(fixtureSchema(meta.template, all ? 'array' : 'single')),
    })
  }
  let changedConfig =
    out &&
    ['country', 'template', 'addressMode', 'quantity', 'seed', 'referenceTime'].some(
      (k) => String(meta[k]) !== String(opt[k]),
    )
  const batch =
    out && countries[meta.country].label + ' · ' + templates[meta.template] + ' · ' + out.records.length + ' 条'
  const recordName = (i) =>
    countries[meta.country].label + ' #' + (i + 1) + ' ' + fixturePerson(out.records[i]).name
  const pos = list.findIndex((x) => x.i === index)
  function selectPos(i) {
    P(Math.floor(i / 25))
    X(list[i].i)
  }
  function pageTo(n) {
    selectPos(n * 25)
    if (rail.current) {
      rail.current.scrollTo(0, 0)
      rail.current.closest('.profiles').scrollIntoView({ block: 'start' })
    }
  }
  effect(() => {
    let el = rail.current?.querySelector('.chosen')
    if (el) {
      let box = rail.current
      if (box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - 10
      if (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.clientHeight + box.scrollTop)
        box.scrollTop = el.offsetTop
    }
  }, [index, page, out, q])
  function markPair(i) {
    Pick(pick.includes(i) ? pick.filter((k) => k !== i) : [...pick, i].sort((a, b) => a - b))
  }
  function sendPair() {
    let [a, b] = pick
    send('diff', { a: json(out.records[a]), b: json(out.records[b]), sa: recordName(a), sb: recordName(b) })
  }
  let details = rec
    ? [
        ['电子邮箱', p.email],
        ['联系电话', p.phone],
        ['城市', a.place],
        ['州 / 地区', a.region || a.regionCode],
        ['邮政编码', a.postalCode],
        ['国家代码', a.country],
        ...(rec.company ? [['公司', rec.company]] : []),
        ...(rec.orderId
          ? [
              ['订单号', rec.orderId],
              ['订单金额', moneyParts(rec.amountMinor, rec.currency).display],
              ['创建时间', rec.createdAt],
            ]
          : []),
      ]
    : []
  return (
    <>
      <Title id="data">
        <B i="settings" c="flat" on={() => S(true)}>
          复现配置
        </B>
      </Title>
      {fold && (
        <B c="foldconfig" i="settings" on={() => Fold(false)}>
          {countries[opt.country].label} · {templates[opt.template]} · {opt.quantity} 条　调整参数
          <I v="down" />
        </B>
      )}
      <div className={'box config ' + (fold ? 'folded' : '')} aria-busy={worker.busy}>
        <label>
          国家 / 地区
          <Select
            label="国家或地区"
            items={Object.fromEntries(Object.entries(countries).map(([k, c]) => [k, c.label + '　' + k]))}
            v={opt.country}
            on={(k) =>
              O({ ...opt, country: k, addressMode: countries[k].linked ? opt.addressMode : 'synthetic-format' })
            }
          />
        </label>
        <label>
          资料模板
          <Select label="资料模板" items={templates} v={opt.template} on={(v) => O({ ...opt, template: v })} />
        </label>
        <label>
          地址模式
          <Select
            label="地址模式"
            items={{
              'synthetic-format': '合成格式',
              ...(countries[opt.country].linked ? { 'linked-geography': '地域关联' } : {}),
            }}
            v={opt.addressMode}
            on={(v) => O({ ...opt, addressMode: v })}
          />
        </label>
        <label>
          数量
          <input
            type="number"
            min="1"
            max="1000"
            value={opt.quantity}
            onChange={(e) => O({ ...opt, quantity: e.target.value })}
          />
        </label>
        <B c="collapseconfig" i="down" on={() => Fold(true)}>
          收起参数
        </B>
        <B
          c="primary"
          i={showProgress ? 'close' : 'again'}
          aria-disabled={worker.busy && !showProgress}
          on={() => {
            if (showProgress) worker.cancel()
            else if (!worker.busy) generate({ ...opt, seed: Math.floor(Math.random() * 1e9) })
          }}
        >
          {showProgress ? '取消生成' : '生成资料'}
        </B>
        {showProgress && (
          <progress
            aria-label={progress?.phase === 'generating' ? '正在生成资料' : '加载资料'}
            title={
              progress?.phase === 'generating'
                ? `生成中 ${progress.completed} / ${progress.total}`
                : '加载资料…'
            }
            value={progress?.phase === 'generating' ? progress.completed : undefined}
            max={progress?.total}
          />
        )}
      </div>
      {(worker.error || error) && <Alert>{worker.error || error}</Alert>}
      {out && (
        <>
          <div className="between batch">
            <div className="actions">
              <h2>{batch}</h2>
              {changedConfig && <span className="tag">条件已修改，尚未重新生成</span>}
            </div>
            <div className="actions">
              <B
                i="diff"
                c={compare ? 'active' : 'flat'}
                on={() => {
                  Compare(!compare)
                  Pick([])
                }}
                disabled={out.records.length < 2}
              >
                {compare ? '结束选择' : '选两条对比'}
              </B>
              <B i="schema" c="flat" on={() => hand(true)}>
                校验整批
              </B>
              <Drop i="download" name="导出">
                <B i="format" on={() => send('format', { a: JSON.stringify(out.records), sa: batch })}>
                  整批 JSON 格式化
                </B>
                <B i="mock" on={() => send('mock', { a: JSON.stringify(out.records), sa: batch })}>
                  整批作为 Mock 响应
                </B>
                <B on={() => download(json(out.records), 'fixtures.json')}>
                  本批 JSON · {out.records.length} 条
                </B>
                <B on={() => download(fixturesCsv(out.records, meta.template), 'fixtures.csv')}>本批 CSV</B>
                <B
                  i="csv"
                  on={() => send('csv', { sa: batch, a: fixturesCsv(out.records, meta.template), side: 0 })}
                >
                  送到对账 · 基准表
                </B>
                <B
                  i="csv"
                  on={() => send('csv', { sa: batch, a: fixturesCsv(out.records, meta.template), side: 1 })}
                >
                  送到对账 · 对照表
                </B>
                <B on={() => download(exportFixtureConfig(configFromMeta(meta)), 'config.json')}>生成配置</B>
              </Drop>
            </div>
          </div>
          {compare && (
            <PairLine
              labels={pick.map(recordName)}
              swap={() => Pick([...pick].reverse())}
              run={sendPair}
              reset={() => Pick([])}
            />
          )}
          <div className="box profiles">
            <div className="rail">
              <div className="bar">
                <b>
                  资料列表 <small>{list.length}</small>
                </b>
                {list.length > 25 && <Pager page={page} P={pageTo} total={list.length} size={25} />}
              </div>
              <div className="padsearch">
                <Find
                  v={q}
                  on={(x) => {
                    Q(x)
                    P(0)
                    let i = out.records.findIndex((r) => fixtureSearchText(r).includes(x.toLowerCase()))
                    if (i >= 0) X(i)
                  }}
                  ph="搜索姓名、城市或邮编"
                />
              </div>
              <div className="scrolllist" ref={rail}>
                {list.slice(page * 25, page * 25 + 25).map(({ r, i }) => {
                  let name = fixturePerson(r).name
                  return (
                    <div className="personrow" key={i}>
                      {compare && (
                        <input
                          aria-label={'选择第 ' + (i + 1) + ' 条'}
                          type="checkbox"
                          checked={pick.includes(i)}
                          disabled={pick.length === 2 && !pick.includes(i)}
                          onChange={() => markPair(i)}
                        />
                      )}
                      <B c={'person ' + (index === i ? 'chosen' : '')} on={() => X(i)}>
                        {!compare && (
                          <span className={'avatar a' + (i % 5)}>
                            {name
                              .split(' ')
                              .slice(0, 2)
                              .map((n) => n[0])
                              .join('')}
                          </span>
                        )}
                        <span className="stretch">
                          <b>{name}</b>
                          <small>
                            {compare ? '#' + (i + 1) + '　' : ''}
                            {fixtureAddress(r).place} · {fixtureAddress(r).postalCode}
                          </small>
                        </span>
                        {pick.includes(i) ? (
                          <small className="role">{pick[0] === i ? '基准' : '对照'}</small>
                        ) : (
                          i === index && <I v="right" />
                        )}
                      </B>
                    </div>
                  )
                })}
              </div>
            </div>
            {pos < 0 ? (
              <div className="empty">
                <h2>没有匹配的资料</h2>
                <p>搜索仅影响列表，整批操作仍使用全部 {out.records.length} 条。</p>
                <B
                  on={() => {
                    Q('')
                    P(0)
                    X(0)
                  }}
                >
                  清除搜索
                </B>
              </div>
            ) : (
              <div className="profile">
                <div className="bar">
                  <Tabs v={tab} on={T} opts={{ detail: '资料详情', raw: 'JSON' }} />
                  <div className="row">
                    <B c="flat" i="schema" on={() => hand(false)}>
                      校验本条
                    </B>
                    <SendMenu
                      items={[
                        ['JSON 格式化', () => send('format', { a: json(rec), sa: recordName(index) })],
                        ['作为对比基准', () => send('diff', { a: json(rec), sa: recordName(index) })],
                        ['作为 Mock 响应', () => send('mock', { a: json(rec), sa: recordName(index) })],
                      ]}
                    />
                  </div>
                </div>
                <div className="between recordtitle">
                  <h2 className="personname">
                    {p.name}
                    <Copy v={p.name} label="复制姓名" />
                  </h2>
                  <div className="row">
                    <B i="back" title="上一条" c="icon" disabled={pos <= 0} on={() => selectPos(pos - 1)} />
                    <small>
                      {index + 1} / {out.records.length}
                    </small>
                    <B
                      i="next"
                      title="下一条"
                      c="icon"
                      disabled={pos >= list.length - 1}
                      on={() => selectPos(pos + 1)}
                    />
                  </div>
                </div>
                {tab === 'detail' ? (
                  <div className="inside">
                    <div className="envelope">
                      <Stamp country={a.country} />
                      <div className="row">
                        <I v="pin" />
                        收货地址
                      </div>
                      <strong>{fullAddress(a)}</strong>
                      <Copy v={fullAddress(a)} c="flat" label="复制完整地址">
                        复制地址
                      </Copy>
                    </div>
                    <div className="fields">
                      {details.map(([label, v]) => (
                        <div key={label}>
                          <small>{label}</small>
                          <div className="between">
                            <span>{v ?? '未提供'}</span>
                            {v != null && <Copy label={'复制' + label} v={v} />}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="handoff-row record-tools">
                      <Copy c="flat" v={json(rec)} label="复制当前 JSON">
                        复制
                      </Copy>
                      <B c="flat" i="download" on={() => download(json(rec), 'record.json')}>
                        下载
                      </B>
                    </div>
                    <Code value={json(rec)} />
                  </>
                )}
              </div>
            )}
          </div>
          <p className="note">
            <I v="help" />
            {meta.geographyNotice}
          </p>
        </>
      )}
      {show && (
        <Dialog title="复现生成配置" close={() => S(false)}>
          <p>相同的种子、时间和生成选项将产生同一批资料。常规生成会更换种子。</p>
          <label>
            随机种子
            <input type="number" value={opt.seed} onChange={(e) => O({ ...opt, seed: e.target.value })} />
          </label>
          <label>
            基准时间（UTC）
            <input value={opt.referenceTime} onChange={(e) => O({ ...opt, referenceTime: e.target.value })} />
          </label>
          <div className="end">
            <FileBtn
              on={(t) => {
                Fold(false)
                O(importFixtureConfig(t))
                toast('配置已载入')
              }}
            >
              导入配置
            </FileBtn>
            <B
              c="primary"
              on={() => {
                S(false)
                Fold(false)
                generate(opt)
              }}
            >
              按配置生成
            </B>
          </div>
        </Dialog>
      )}
    </>
  )
}
