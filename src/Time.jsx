import React, { useState as use, useEffect as effect } from 'react'
import { B, json, download, Copy, Drop, Select, Title, Alert, ReturnLink, Session } from './shared'
import { timeBoundaries, parseInstant } from 'features/time/boundaries.ts'
const timeEx = [
  ['跨年零点', '2027-01-01T00:00:00+08:00', 'Asia/Shanghai'],
  ['闰日', '2028-02-29T00:00:00Z', 'UTC'],
  ['纽约夏令时', '2026-03-08T07:00:00Z', 'America/New_York'],
]
export default function Time({ incoming, mark }) {
  const { send } = React.useContext(Session)
  let [input, U] = use(timeEx[0][1]),
    [type, T] = use('iso'),
    [zone, Z] = use(timeEx[0][2]),
    [step, S] = use('1000'),
    r,
    err
  try {
    r = timeBoundaries(input, type, +step, zone)
  } catch (e) {
    err = e.message
  }
  function setType(v) {
    try {
      let ms = parseInstant(input, type)
      U(v === 'iso' ? new Date(ms).toISOString() : String(v === 'seconds' ? ms / 1000 : ms))
    } catch {
      U('')
    }
    T(v)
  }
  let [display, Display] = use('zoned'),
    [open, Open] = use(-1)
  let samples = r?.samples || [],
    labels = ['边界前', '边界点', '边界后']
  effect(() => {
    if (incoming) {
      U(incoming.a)
      T('milliseconds')
      Z(incoming.zone || 'UTC')
      Open(-1)
    }
  }, [incoming])
  let offset = (s) => s.zoned.match(/GMT[+-]?[\d:]*/)?.[0] || 'UTC',
    clean = (s) => s.replace('公元', '')
  let values = samples.map((s) => (display === 'zoned' ? clean(s.zoned) : s[display])),
    shift = samples.length && offset(samples[0]) !== offset(samples[2])
  return (
    <>
      <Title id="time">
        <ReturnLink item={incoming} />
        <B
          i="time"
          on={() => {
            mark()
            U(new Date().toISOString())
            T('iso')
          }}
        >
          当前时间
        </B>
        {r && (
          <Drop name="使用样本">
            <B
              i="time"
              on={() =>
                send('timestamp', {
                  a: String(r.samples[1].unixMilliseconds),
                  sa: '时间边界 · 边界点',
                  unit: 'milliseconds',
                  zone: r.timeZone,
                })
              }
            >
              转换边界时间
            </B>
            <Copy v={json(r.samples)} c="">
              复制 JSON
            </Copy>
            <B
              i="format"
              on={() => send('format', { a: json(r.samples), sa: zone + ' · ' + step + ' ms 边界样本' })}
            >
              打开格式化
            </B>
            <B i="mock" on={() => send('mock', { a: json(r.samples), sa: '时间边界 · ' + r.timeZone })}>
              作为 Mock 响应
            </B>
            <B i="download" on={() => download(json(r), 'time.json')}>
              下载 JSON
            </B>
          </Drop>
        )}
      </Title>
      <div className="box timebox">
        <div className="timeinput">
          <label>
            输入格式
            <Select
              label="输入格式"
              v={type}
              on={setType}
              items={{ iso: 'ISO 8601', seconds: 'Unix 秒', milliseconds: 'Unix 毫秒' }}
            />
          </label>
          <label>
            基准时间
            <input value={input} onChange={(e) => U(e.target.value)} />
          </label>
          <label>
            显示时区
            <input list="zones" value={zone} onChange={(e) => Z(e.target.value)} />
            <datalist id="zones">
              {[
                'UTC',
                'Asia/Shanghai',
                'Asia/Tokyo',
                'America/New_York',
                'Europe/London',
                'America/Los_Angeles',
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </datalist>
          </label>
          <label>
            时间间隔
            <Select label="时间间隔" v={step} on={S} items={{ 1: '1 毫秒', 1000: '1 秒', 60000: '1 分钟' }} />
          </label>
        </div>
        <div className="actions presets">
          <small>常用场景</small>
          {timeEx.map(([name, value, z]) => (
            <B
              c="flat"
              key={name}
              on={() => {
                mark()
                U(value)
                Z(z)
                T('iso')
              }}
            >
              {name}
            </B>
          ))}
        </div>
      </div>
      {err ? (
        <Alert>{err}</Alert>
      ) : (
        <>
          <div className="between subhead">
            <h2>边界样本</h2>
            <div className="actions">
              <Select
                label="复制格式"
                items={{ zoned: '当地时间', iso: 'UTC', unixSeconds: 'Unix 秒', unixMilliseconds: 'Unix 毫秒' }}
                v={display}
                on={Display}
              />
              <Copy label="复制三条" c="" v={values.join('\n')}>
                复制三条
              </Copy>
            </div>
          </div>
          {shift ? (
            <p className="zonechange">
              时区偏移变化　{offset(samples[0])} → {offset(samples[2])}
            </p>
          ) : null}
          <div className="box times">
            {samples.map((s, i) => (
              <div key={i} className={i === 1 ? 'midtime' : ''}>
                <div className="tline">
                  <B c="flat" i={open === i ? 'down' : 'right'} on={() => Open(open === i ? -1 : i)}>
                    {labels[i]}
                  </B>
                  <code>{display === 'zoned' ? clean(s.zoned).replace(offset(s), '').trim() : values[i]}</code>
                  {display === 'zoned' && <small>{offset(s)}</small>}
                  <Copy label={'复制' + labels[i]} v={values[i]} />
                </div>
                {open === i && (
                  <div className="moretimes">
                    {[
                      ['当地', clean(s.zoned)],
                      ['UTC', s.iso],
                      ['秒', s.unixSeconds],
                      ['毫秒', s.unixMilliseconds],
                    ].map(([key, v]) => (
                      <div key={key}>
                        <small>{key}</small>
                        <code>{v}</code>
                        <Copy label={'复制' + key} v={v} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="note">展开一条可查看其他格式。切换时区不改变时间戳。</p>
        </>
      )}
    </>
  )
}
