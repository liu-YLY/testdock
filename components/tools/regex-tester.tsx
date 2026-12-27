'use client'

import { writeClipboard } from '@/lib/clipboard'
import { useState, useEffect, useMemo, memo } from 'react'
import { Input } from '@/components/ui/input'
import { CodeEditor } from '@/components/ui/code-editor'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Copy, Check, Trash2 } from 'lucide-react'
import useWorker from '@/src/useWorker'
import { cn } from '@/lib/utils'

const pageSize = 100
type Result = { highlightedText: string; ranges: Uint32Array }

function RegexTesterInner({ active = true }: { active?: boolean }) {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState({ g: true, i: false, m: false, s: false })
  const [testString, setTestString] = useState('')
  const [copied, setCopied] = useState(false)

  const [page, setPage] = useState(0)
  const flagString = Object.entries(flags)
    .filter(([, v]) => v)
    .map(([key]) => key)
    .join('')
  const task = useMemo(
    () => ({ pattern, flags: flagString, text: testString }),
    [pattern, flagString, testString],
  )
  const [completed, setCompleted] = useState<{ task: typeof task; result: Result } | null>(null)
  const result = completed?.task === task ? completed.result : null
  const { run, cancel, busy, error } = useWorker('regex', (result: Result) => setCompleted({ task, result }))
  useEffect(() => {
    if (!active || result) return
    setPage(0)
    setCompleted(null)
    if (!pattern || !testString) {
      cancel()
      return
    }
    run(task)
    return cancel
  }, [active, task])
  const ranges = result?.ranges
  const count = (ranges?.length ?? 0) / 2
  const offset = page * pageSize
  const rows = ranges
    ? Array.from({ length: Math.min(count - offset, pageSize) }, (_, i) => {
        const index = offset + i
        const start = ranges[2 * index]
        return { index, start, value: testString.slice(start, ranges[2 * index + 1]) }
      })
    : []

  const copyPattern = async () => {
    if (!pattern) return
    if (!(await writeClipboard(`/${pattern}/${flagString}`))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const flagDescriptions: Record<string, string> = {
    g: '全局匹配',
    i: '忽略大小写',
    m: '多行模式',
    s: '点号匹配换行',
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium tracking-wide text-muted-foreground">正则表达式</label>
          <Button variant="ghost" size="sm" onClick={copyPattern}>
            {copied ? (
              <>
                <Check className="text-signal-ok" />
                <span className="text-xs text-signal-ok">已复制</span>
              </>
            ) : (
              <>
                <Copy />
                <span className="text-xs">复制</span>
              </>
            )}
          </Button>
        </div>
        <div className="flex gap-2 items-center">
          <span className="text-muted-foreground font-mono text-lg">/</span>
          <Input
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="输入正则表达式..."
            className="font-mono bg-secondary border-border flex-1"
          />
          <span className="text-muted-foreground font-mono text-lg">/</span>
          <span className="font-mono text-accent min-w-[40px]">{flagString}</span>
        </div>

        {/* Flags */}
        <div className="flex flex-wrap gap-4 p-3 rounded-lg bg-secondary/50">
          {Object.entries(flags).map(([flag, checked]) => (
            <div key={flag} className="flex items-center gap-2">
              <Checkbox
                id={`flag-${flag}`}
                checked={checked}
                onCheckedChange={(c) => setFlags({ ...flags, [flag]: !!c })}
              />
              <Label htmlFor={`flag-${flag}`} className="cursor-pointer flex items-center gap-1.5">
                <span className="font-mono text-sm font-semibold">{flag}</span>
                <span className="text-xs text-muted-foreground">{flagDescriptions[flag]}</span>
              </Label>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">测试字符串</label>
        <CodeEditor value={testString} onChange={setTestString} language="text" height="160px" />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20"
        >
          <span className="text-sm text-destructive">{error}</span>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium tracking-wide text-muted-foreground">匹配结果</label>
          <span
            className={cn(
              'text-xs font-medium px-2 py-0.5 rounded-full',
              count > 0 ? 'bg-accent/10 text-accent' : 'bg-muted text-muted-foreground',
            )}
          >
            {busy ? '匹配中…' : count + ' 个匹配'}
          </span>
        </div>
        <div className="p-4 rounded-lg bg-secondary border border-border font-mono text-sm whitespace-pre-wrap break-all min-h-[80px] max-h-64 overflow-auto">
          {result?.highlightedText || testString || <span className="text-muted-foreground">暂无匹配结果</span>}
        </div>
      </div>

      {count > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap justify-between gap-2 items-center">
            <span className="text-xs font-medium text-muted-foreground">匹配详情</span>
            {count > pageSize && (
              <div className="flex items-center gap-2 text-xs">
                <Button size="sm" variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>
                  上一页
                </Button>
                {page + 1} / {Math.ceil(count / pageSize)}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={offset + pageSize >= count}
                  onClick={() => setPage(page + 1)}
                >
                  下一页
                </Button>
              </div>
            )}
          </div>
          <div key={page} className="space-y-1.5 max-h-[200px] overflow-auto">
            {rows.map(({ index, start, value }) => (
              <div
                key={index}
                className="flex items-center gap-4 text-sm font-mono p-2.5 rounded-lg bg-secondary border border-border"
              >
                <span className="text-muted-foreground shrink-0">#{index + 1}</span>
                <span className="text-accent font-medium flex-1 truncate">{`"${value}"`}</span>
                <span className="text-xs text-muted-foreground">位置: {start}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setPattern('')
            setTestString('')
          }}
          className="gap-2"
        >
          <Trash2 />
          清空
        </Button>
      </div>
    </div>
  )
}

export const RegexTester = memo(RegexTesterInner)
