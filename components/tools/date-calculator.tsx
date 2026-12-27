'use client'

import { useEffect, useState, memo } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Calendar, Plus, Minus, Calculator } from 'lucide-react'

type CalculateMode = 'diff' | 'add' | 'subtract'

const today = () => {
  const local = new Date()
  return [
    local.getFullYear(),
    String(local.getMonth() + 1).padStart(2, '0'),
    String(local.getDate()).padStart(2, '0'),
  ].join('-')
}
// These inputs are calendar dates. Use a constant-length day, independent of DST.
const dayAt = (text: string) => new Date(text + 'T00:00:00Z')
const valid = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(dayAt(text).getTime())
const formatDate = (text: string) =>
  valid(text)
    ? dayAt(text).toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'long',
        timeZone: 'UTC',
      })
    : ''

function DateCalculatorInner() {
  const [mode, setMode] = useState<CalculateMode>('diff')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [diffResult, setDiffResult] = useState<{ days: number; workdays: number } | null>(null)
  const [baseDate, setBaseDate] = useState(today)
  const [amount, setAmount] = useState('1')
  const [unit, setUnit] = useState('days')
  const [addSubResult, setAddSubResult] = useState('')
  const [error, setError] = useState('')
  const validAmount = amount !== '' && Number.isSafeInteger(+amount) && +amount >= 0
  useEffect(() => {
    setDiffResult(null)
    setAddSubResult('')
    setError('')
  }, [mode, startDate, endDate, baseDate, amount, unit])
  const calculateDiff = () => {
    const start = +dayAt(startDate),
      end = +dayAt(endDate)
    const days = Math.abs(end - start) / 86400000
    const first = new Date(Math.min(start, end)).getUTCDay()
    // Include both endpoints in the weekday count, even when the dates are reversed.
    let workdays = Math.floor((days + 1) / 7) * 5
    for (let i = 0; i < (days + 1) % 7; i++) {
      const weekday = (first + i) % 7
      if (weekday !== 0 && weekday !== 6) workdays++
    }
    setDiffResult({ days, workdays })
  }
  const calculateAddSub = () => {
    const date = dayAt(baseDate)
    const value = Number(amount) * (mode === 'add' ? 1 : -1)
    if (unit === 'days' || unit === 'weeks') {
      date.setUTCDate(date.getUTCDate() + value * (unit === 'weeks' ? 7 : 1))
    } else {
      const targetDay = date.getUTCDate()
      // Move to the last day of the target month before clamping the original day.
      date.setUTCMonth(date.getUTCMonth() + value * (unit === 'years' ? 12 : 1) + 1, 0)
      date.setUTCDate(Math.min(targetDay, date.getUTCDate()))
    }
    if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
      setError('计算结果超出日期范围，请使用 0001 至 9999 年。')
      return
    }
    setAddSubResult(date.toISOString().slice(0, 10))
  }

  return (
    <div className="space-y-6">
      {/* Mode Selection */}
      <SegmentedControl<CalculateMode>
        ariaLabel="计算模式"
        value={mode}
        onValueChange={setMode}
        items={[
          { value: 'diff', label: '日期差计算', icon: Calculator },
          { value: 'add', label: '日期加法', icon: Plus },
          { value: 'subtract', label: '日期减法', icon: Minus },
        ]}
      />

      {/* Date Diff Calculator */}
      {mode === 'diff' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>开始日期</Label>
              <div className="flex gap-2">
                <Input
                  type="date"
                  aria-label="开始日期"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="flex-1"
                />
                <Button variant="ghost" size="sm" onClick={() => setStartDate(today())}>
                  今天
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>结束日期</Label>
              <div className="flex gap-2">
                <Input
                  type="date"
                  aria-label="结束日期"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="flex-1"
                />
                <Button variant="ghost" size="sm" onClick={() => setEndDate(today())}>
                  今天
                </Button>
              </div>
            </div>
          </div>

          <Button variant="accent" disabled={!valid(startDate) || !valid(endDate)} onClick={calculateDiff}>
            <Calculator />
            计算日期差
          </Button>

          {diffResult && (
            <div className="space-y-3">
              <div className="p-4 rounded-lg border border-border bg-secondary/30">
                <div className="grid md:grid-cols-2 gap-2 text-sm">
                  {[
                    { label: '总计天数', value: `${diffResult.days} 天` },
                    { label: '工作日', value: `${diffResult.workdays} 天` },
                    { label: '周数', value: `${(diffResult.days / 7).toFixed(1)} 周` },
                    { label: '约合月数', value: `${(diffResult.days / 30).toFixed(1)} 月` },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex items-center justify-between">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-medium font-mono">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Date Add/Subtract */}
      {(mode === 'add' || mode === 'subtract') && (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">基准日期</label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label="基准日期"
                min="0001-01-01"
                max="9999-12-31"
                value={baseDate}
                onChange={(e) => setBaseDate(e.target.value)}
                className="w-auto"
              />
              <Button variant="ghost" size="sm" onClick={() => setBaseDate(today())}>
                今天
              </Button>
              <span className="text-xs text-muted-foreground">{formatDate(baseDate)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">
              {mode === 'add' ? '增加' : '减少'}
            </label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-20 font-mono text-center"
              />
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="days">天</SelectItem>
                  <SelectItem value="weeks">周</SelectItem>
                  <SelectItem value="months">月</SelectItem>
                  <SelectItem value="years">年</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button variant="accent" disabled={!valid(baseDate) || !validAmount} onClick={calculateAddSub}>
            {mode === 'add' ? <Plus /> : <Minus />}
            计算结果
          </Button>

          {(!validAmount || error) && (
            <p role="alert" className="text-sm text-destructive">
              {error || '数量须为非负整数。'}
            </p>
          )}
          {addSubResult && (
            <div className="p-5 rounded-lg border border-border bg-secondary/30">
              <div className="flex items-center gap-4">
                <Calendar className="h-5 w-5 text-accent flex-shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground mb-0.5">结果日期</p>
                  <p className="text-xl font-semibold font-mono">{addSubResult}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{formatDate(addSubResult)}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tips */}
      <div className="text-xs text-muted-foreground space-y-1 p-3 rounded-lg bg-accent/10">
        <p>日期差按自然日计算。工作日包含首尾日期，只排除周六和周日。</p>
        <p>按月或年加减时，目标月份没有对应日期就取月末。</p>
        <p>今天取自本机时区。约合月数按每月 30 天估算。</p>
      </div>
    </div>
  )
}

export const DateCalculator = memo(DateCalculatorInner)
