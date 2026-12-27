'use client'

import { writeClipboard } from '@/lib/clipboard'
import { parseInstant } from '@/qa/apps/web/src/features/time/boundaries'
import { useState, useEffect, memo } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Copy, Check, RefreshCw } from 'lucide-react'

function TimestampConverterInner({ initial, transfer, active, incoming }: any) {
  const [currentTimestamp, setCurrentTimestamp] = useState(Math.floor(Date.now() / 1000))
  const [inputTimestamp, setInputTimestamp] = useState(initial)
  const [unit, setUnit] = useState<'auto' | 'seconds' | 'milliseconds'>(incoming?.unit || 'auto')
  const [zone, setZone] = useState<string>(incoming?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [error, setError] = useState('')
  const [dateError, setDateError] = useState('')
  const [inputDate, setInputDate] = useState('')
  const [convertedDate, setConvertedDate] = useState<{ display: string; ms: number } | null>(null)
  const [convertedTimestamp, setConvertedTimestamp] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    if (!active) return
    let interval: number
    const tick = () => setCurrentTimestamp(Math.floor(Date.now() / 1000))
    const sync = () => {
      clearInterval(interval)
      if (document.hidden) return
      tick()
      interval = window.setInterval(tick, 1000)
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [active])

  const detected =
    unit === 'auto' ? (Math.abs(Number(inputTimestamp)) > 9999999999 ? 'milliseconds' : 'seconds') : unit
  const timestampToDate = () => {
    try {
      const ms = parseInstant(inputTimestamp, detected)
      const local = new Intl.DateTimeFormat('zh-CN', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        fractionalSecondDigits: 3,
        timeZoneName: 'shortOffset',
      }).format(ms)
      setConvertedDate({ ms, display: local + '\n' + new Date(ms).toISOString() })
      setError('')
    } catch (e) {
      setError((e as Error).message)
      setConvertedDate(null)
    }
  }
  const dateToTimestamp = () => {
    const date = new Date(inputDate)
    const normalized = inputDate.split('T')[1] || ''
    const [h, m] = normalized.split(':').map(Number)
    const ms = date.getTime()
    if (!Number.isFinite(ms) || date.getHours() !== h || date.getMinutes() !== m) {
      setDateError('本地时间无效，请检查夏令时跳变。')
      setConvertedTimestamp('')
      return
    }
    setDateError('')
    setConvertedTimestamp(ms / 1000 + ' 秒 · ' + ms + ' 毫秒')
  }

  const copy = async (text: string, key: string) => {
    if (!(await writeClipboard(text))) return
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  const formatCurrentDate = () => {
    return new Date(currentTimestamp * 1000).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
  }

  return (
    <div className="space-y-6">
      {/* Current Time */}
      <div className="p-4 rounded-lg bg-secondary border border-border">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground">当前时间</span>
          <Button variant="ghost" size="sm" onClick={() => setCurrentTimestamp(Math.floor(Date.now() / 1000))}>
            <RefreshCw />
          </Button>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          <div className="flex items-center gap-2">
            <code className="flex-1 p-2 rounded bg-background font-mono text-lg">{currentTimestamp}</code>
            <Button variant="ghost" size="sm" onClick={() => copy(currentTimestamp.toString(), 'current-ts')}>
              {copied === 'current-ts' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 p-2 rounded bg-background font-mono">{formatCurrentDate()}</code>
            <Button variant="ghost" size="sm" onClick={() => copy(formatCurrentDate(), 'current-date')}>
              {copied === 'current-date' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
        </div>
      </div>

      {/* Timestamp to Date */}
      <div className="space-y-3">
        <label className="text-xs font-medium tracking-wide text-muted-foreground">时间戳 → 日期</label>
        <div className="flex gap-2">
          <Input
            type="text"
            aria-label="时间戳"
            value={inputTimestamp}
            onChange={(e) => {
              setInputTimestamp(e.target.value)
              setConvertedDate(null)
              setError('')
            }}
            placeholder="输入时间戳（秒或毫秒）"
            className="font-mono bg-secondary border-border"
          />
          <select
            className="unit-picker"
            aria-label="时间戳单位"
            value={unit}
            onChange={(e) => {
              setUnit(e.target.value as typeof unit)
              setConvertedDate(null)
              setError('')
            }}
          >
            <option value="auto">自动</option>
            <option value="seconds">秒</option>
            <option value="milliseconds">毫秒</option>
          </select>
          <Button variant="accent" disabled={!inputTimestamp.trim()} onClick={timestampToDate}>
            转换
          </Button>
        </div>
        <div className="handoff-row">
          <small>
            {unit === 'auto' ? '自动识别为' : '单位为'}
            {detected === 'seconds' ? '秒' : '毫秒'} · 早期时间可手动选择单位
          </small>
          <select
            aria-label="结果时区"
            className="unit-picker"
            value={zone}
            onChange={(e) => {
              setZone(e.target.value)
              setConvertedDate(null)
            }}
          >
            {[
              ...new Set([
                zone,
                Intl.DateTimeFormat().resolvedOptions().timeZone,
                'UTC',
                'Asia/Shanghai',
                'Asia/Tokyo',
                'America/New_York',
                'Europe/London',
              ]),
            ].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {convertedDate && (
          <>
            <div className="flex items-center gap-2">
              <code className="result-clock flex-1 p-3 rounded bg-secondary font-mono">
                {convertedDate.display}
              </code>
              <Button
                aria-label="复制日期"
                variant="ghost"
                size="sm"
                onClick={() => copy(convertedDate.display, 'converted-date')}
              >
                {copied === 'converted-date' ? <Check /> : <Copy />}
              </Button>
            </div>
            <Button variant="outline" onClick={() => transfer('time', String(convertedDate.ms), { zone })}>
              生成时间边界
            </Button>
          </>
        )}
      </div>

      {/* Date to Timestamp */}
      <div className="space-y-3">
        <label className="text-xs font-medium tracking-wide text-muted-foreground">
          本地日期 → 时间戳 · {Intl.DateTimeFormat().resolvedOptions().timeZone}
        </label>
        <div className="flex gap-2">
          <Input
            type="datetime-local"
            aria-label="本地日期"
            step="0.001"
            value={inputDate}
            onChange={(e) => {
              setInputDate(e.target.value)
              setConvertedTimestamp('')
              setDateError('')
            }}
            className="font-mono bg-secondary border-border"
          />
          <Button variant="accent" disabled={!inputDate} onClick={dateToTimestamp}>
            转换
          </Button>
        </div>
        {dateError && (
          <p role="alert" className="text-destructive">
            {dateError}
          </p>
        )}
        {convertedTimestamp && (
          <div className="flex items-center gap-2">
            <code className="flex-1 p-3 rounded bg-secondary font-mono">{convertedTimestamp}</code>
            <Button variant="ghost" size="sm" onClick={() => copy(convertedTimestamp, 'converted-ts')}>
              {copied === 'converted-ts' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export const TimestampConverter = memo(TimestampConverterInner)
