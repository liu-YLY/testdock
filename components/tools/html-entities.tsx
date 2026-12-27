'use client'

import { writeClipboard } from '@/lib/clipboard'
import { useState, memo } from 'react'
import { EncodingActions } from '@/components/ui/encoding-actions'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Copy, Check, Trash2 } from 'lucide-react'

type Mode = 'encode' | 'decode'
type Strategy = 'named' | 'numeric' | 'hex' | 'all'

const namedEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '©': '&copy;',
  '®': '&reg;',
  '™': '&trade;',
  '\u00a0': '&nbsp;',
  '¢': '&cent;',
  '£': '&pound;',
  '¥': '&yen;',
  '€': '&euro;',
  '§': '&sect;',
  '¶': '&para;',
  '•': '&bull;',
  '…': '&hellip;',
  '—': '&mdash;',
  '–': '&ndash;',
  '‘': '&lsquo;',
  '’': '&rsquo;',
  '“': '&ldquo;',
  '”': '&rdquo;',
}

function encodeEntities(text: string, strategy: Strategy): string {
  return Array.from(text, (c) => {
    const code = c.codePointAt(0)!
    if (strategy === 'named') return namedEntities[c] || c
    if (strategy === 'all') return namedEntities[c] || '&#' + code + ';'
    if (/[a-zA-Z0-9]/.test(c)) return c
    return strategy === 'hex' ? '&#x' + code.toString(16).toUpperCase() + ';' : '&#' + code + ';'
  }).join('')
}

function decodeEntities(text: string): string {
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea')
    ta.innerHTML = text
    return ta.value
  }
  return text
}

function HtmlEntitiesInner() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [mode, setMode] = useState<Mode>('encode')
  const [strategy, setStrategy] = useState<Strategy>('named')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const process = () => {
    if (!input) {
      setError('请输入内容')
      return
    }
    try {
      setOutput(mode === 'encode' ? encodeEntities(input, strategy) : decodeEntities(input))
      setError('')
    } catch (e) {
      setError('处理失败：' + (e as Error).message)
      setOutput('')
    }
  }

  const copyOutput = async () => {
    if (!output) return
    if (!(await writeClipboard(output))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-4">
      <SegmentedControl<Mode>
        ariaLabel="编解码模式"
        value={mode}
        onValueChange={(v) => {
          setMode(v)
          setOutput('')
          setError('')
        }}
        items={[
          { value: 'encode', label: '编码' },
          { value: 'decode', label: '解码' },
        ]}
      />

      {mode === 'encode' && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium tracking-wide text-muted-foreground">编码方式</span>
          <SegmentedControl<Strategy>
            ariaLabel="编码方式"
            value={strategy}
            onValueChange={(v) => {
              setStrategy(v)
              setOutput('')
              setError('')
            }}
            items={[
              { value: 'named', label: '命名实体' },
              { value: 'numeric', label: '十进制' },
              { value: 'hex', label: '十六进制' },
              { value: 'all', label: '全部' },
            ]}
          />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label className="text-xs font-medium tracking-wide text-muted-foreground">
            {mode === 'encode' ? '原始文本' : 'HTML 实体字符串'}
          </label>
          <Textarea
            placeholder={
              mode === 'encode' ? '输入要编码的 HTML 文本...' : '输入 HTML 实体（如 &amp;lt;div&amp;gt;）...'
            }
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              setOutput('')
              setError('')
            }}
            className="h-64 font-mono text-sm bg-bg-inset border-border resize-none"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">输出</label>
            {output && (
              <Button variant="ghost" size="sm" aria-label="复制结果" title="复制结果" onClick={copyOutput}>
                {copied ? (
                  <>
                    <Check className="text-signal-ok" />
                    <span className="text-xs font-medium text-signal-ok">已复制</span>
                  </>
                ) : (
                  <>
                    <Copy />
                    <span className="text-xs font-medium">复制</span>
                  </>
                )}
              </Button>
            )}
          </div>
          <Textarea
            value={output}
            readOnly
            className="h-64 font-mono text-sm bg-secondary border-border resize-none"
            placeholder="结果将显示在这里..."
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/30">
          <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
          <span className="text-sm font-medium text-destructive">{error}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="accent" onClick={process}>
          {mode === 'encode' ? '编码' : '解码'}
        </Button>
        <EncodingActions
          input={input}
          output={output}
          mode={mode}
          replace={(value, next) => {
            setMode(next)
            setInput(value)
            setOutput('')
            setError('')
          }}
        />
      </div>
    </div>
  )
}

export const HtmlEntities = memo(HtmlEntitiesInner)
