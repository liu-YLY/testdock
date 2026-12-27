'use client'

import { writeClipboard } from '@/lib/clipboard'
import { useState, memo } from 'react'
import { EncodingActions } from '@/components/ui/encoding-actions'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Copy, Check, Trash2 } from 'lucide-react'

type Mode = 'encode' | 'decode'
type Format = 'u' | 'uHex' | 'x' | 'all'

function encodeUnicode(text: string, format: Format): string {
  if (format === 'all') return Array.from(text, (c) => '&#' + c.codePointAt(0) + ';').join('')
  // Protect literal escape markers so encoding followed by decoding preserves text.
  const source =
    format === 'u'
      ? text.replace(/\\|&(?=#)|U(?=\+)/gi, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
      : text
  return source
    .split('')
    .map((c) => {
      const code = c.charCodeAt(0)
      if (format === 'u' && code < 128) return c
      if (format === 'x' && code <= 255) return '\\x' + code.toString(16).padStart(2, '0').toUpperCase()
      return '\\u' + code.toString(16).padStart(4, '0').toUpperCase()
    })
    .join('')
}

function decodeUnicode(text: string): string {
  // Decode only tokens in the original input. A decoded backslash must not start another escape.
  return text.replace(
    /\\{1,2}u([0-9a-f]{4})|\\u\{([0-9a-f]+)\}|\\x([0-9a-f]{2})|&#x([0-9a-f]+);|&#(\d+);|U\+([0-9a-f]{4,6})/gi,
    (_, u, point, byte, hex, decimal, plus) =>
      String.fromCodePoint(decimal ? Number(decimal) : parseInt(u || point || byte || hex || plus, 16)),
  )
}

function UnicodeEscapeInner() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [mode, setMode] = useState<Mode>('encode')
  const [format, setFormat] = useState<Format>('u')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const process = () => {
    if (!input) {
      setError('请输入内容')
      return
    }
    try {
      setOutput(mode === 'encode' ? encodeUnicode(input, format) : decodeUnicode(input))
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
          <span className="text-xs font-medium tracking-wide text-muted-foreground">输出格式</span>
          <SegmentedControl<Format>
            ariaLabel="输出格式"
            value={format}
            onValueChange={(v) => {
              setFormat(v)
              setOutput('')
              setError('')
            }}
            items={[
              { value: 'u', label: <span className="font-mono">\u (仅非ASCII)</span> },
              { value: 'uHex', label: <span className="font-mono">\u (全部)</span> },
              { value: 'x', label: <span className="font-mono">\x / \u</span> },
              { value: 'all', label: <span className="font-mono">&#dec;</span> },
            ]}
          />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label className="text-xs font-medium tracking-wide text-muted-foreground">
            {mode === 'encode' ? '原始文本' : 'Unicode 转义字符串'}
          </label>
          <Textarea
            placeholder={
              mode === 'encode'
                ? '输入要转义的文本（如：你好 World）...'
                : '输入转义序列（如：\\u4F60\\u597D 或 &#20320;&#22909;）...'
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
          {mode === 'encode' ? '转义' : '还原'}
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

      <div className="text-xs text-muted-foreground space-y-1 p-3 rounded-lg bg-accent/10">
        <p className="font-medium">支持解析的格式：</p>
        <p className="font-mono">
          {'• \\u4F60 / \\\\u4F60 / \\u{1F600} / \\x41 / U+4F60 / &#20320; / &#x4F60;'}
        </p>
      </div>
    </div>
  )
}

export const UnicodeEscape = memo(UnicodeEscapeInner)
