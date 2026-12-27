'use client'

import { writeClipboard } from '@/lib/clipboard'
import { readJson } from '@/lib/strict-json'
import { SendMenu } from '@/components/ui/send-menu'
import { useState, memo } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Copy, Check, Trash2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

interface JWTPayload {
  header: Record<string, any>
  payload: Record<string, any>
  signature: string
  rawPayload: string
  rawHeader: string
}

function JwtDecoderInner({ initial, transfer }: any) {
  const [input, setInput] = useState('')
  const [decoded, setDecoded] = useState<JWTPayload | null>(null)
  const [error, setError] = useState('')
  const [copiedPart, setCopiedPart] = useState<string>('')

  const decodeJWT = () => {
    if (!input.trim()) {
      setError('请输入 JWT Token')
      setDecoded(null)
      return
    }

    try {
      const decode = (x: string) =>
        new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(x), (c) => c.charCodeAt(0)))
      const parts = input.trim().split('.')
      if (parts.length !== 3) {
        throw new Error('无效的 JWT 格式，应包含三个部分（header.payload.signature）')
      }

      const [headerB64, payloadB64, signature] = parts

      const rawHeader = decode(headerB64.replace(/-/g, '+').replace(/_/g, '/'))
      const rawPayload = decode(payloadB64.replace(/-/g, '+').replace(/_/g, '/'))
      const header = readJson(rawHeader)
      const payload = readJson(rawPayload)
      if (
        !header ||
        typeof header !== 'object' ||
        Array.isArray(header) ||
        !payload ||
        typeof payload !== 'object' ||
        Array.isArray(payload)
      )
        throw new Error('Header 和 Payload 必须是 JSON 对象')
      setDecoded({ header, payload, signature, rawPayload, rawHeader })
      setError('')
    } catch (e) {
      setError('JWT 解码失败：' + (e as Error).message)
      setDecoded(null)
    }
  }

  const copyToClipboard = async (text: string, part: string) => {
    if (!(await writeClipboard(text))) return
    setCopiedPart(part)
    setTimeout(() => setCopiedPart(''), 2000)
  }

  const clear = () => {
    setInput('')
    setDecoded(null)
    setError('')
  }

  const formatTimestamp = (timestamp: number) => {
    if (!Number.isFinite(new Date(timestamp * 1000).getTime())) return '超出日期范围'
    try {
      return new Date(timestamp * 1000).toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    } catch {
      return timestamp.toString()
    }
  }

  const isExpired = typeof decoded?.payload.exp === 'number' && decoded.payload.exp <= Date.now() / 1000
  const numericDates = ['exp', 'iat', 'nbf'].filter((k) => typeof decoded?.payload[k] === 'number')

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium tracking-wide text-muted-foreground">JWT Token</label>
          <Button variant="ghost" size="sm" onClick={clear}>
            <Trash2 />
            清空
          </Button>
        </div>
        <Textarea
          placeholder="粘贴 JWT Token 到这里..."
          value={input}
          onChange={(e) => {
            setError('')
            setInput(e.target.value)
            setDecoded(null)
          }}
          className="font-mono text-sm min-h-[128px] bg-bg-inset"
        />
      </div>

      <Button variant="accent" onClick={decodeJWT}>
        解码
      </Button>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {decoded && (
        <div className="handoff-row">
          <small>仅传所选字段，不携带签名</small>
          <SendMenu
            items={[
              ['格式化载荷', () => transfer('format', decoded.rawPayload, { sa: 'JWT · Payload' })],
              ['格式化头部', () => transfer('format', decoded.rawHeader, { sa: 'JWT · Header' })],
              ...numericDates.map((key): [string, () => void] => [
                key + ' → 时间戳转换',
                () =>
                  transfer('timestamp', String(decoded.payload[key]), {
                    unit: 'seconds',
                    zone: 'UTC',
                    sa: 'JWT · ' + key,
                  }),
              ]),
            ]}
          />
        </div>
      )}
      {decoded && (
        <div className="space-y-3">
          {/* Header */}
          <div className="rounded-lg border border-border bg-secondary/30 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 bg-secondary border-b border-border">
              <span className="text-sm font-medium">Header</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(JSON.stringify(decoded.header, null, 2), 'header')}
              >
                {copiedPart === 'header' ? <Check className="text-signal-ok" /> : <Copy />}
              </Button>
            </div>
            <pre className="p-4 text-xs overflow-x-auto">{JSON.stringify(decoded.header, null, 2)}</pre>
          </div>

          {/* Payload */}
          <div className="rounded-lg border border-border bg-secondary/30 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 bg-secondary border-b border-border">
              <span className="text-sm font-medium">Payload</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(JSON.stringify(decoded.payload, null, 2), 'payload')}
              >
                {copiedPart === 'payload' ? <Check className="text-signal-ok" /> : <Copy />}
              </Button>
            </div>
            <div className="p-4 space-y-2">
              {/* 时间戳特殊处理 */}
              {Object.entries(decoded.payload).map(([key, value]) => {
                const isTimestamp = ['exp', 'iat', 'nbf'].includes(key) && typeof value === 'number'
                return (
                  <div key={key} className="text-xs">
                    <span className="text-muted-foreground">{key}: </span>
                    <span
                      className={cn('font-mono', key === 'exp' && isExpired && 'text-destructive font-medium')}
                    >
                      {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                      {isTimestamp && ` (${formatTimestamp(value as number)})`}
                      {key === 'exp' && isExpired && ' ⚠️ 已过期'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Signature */}
          <div className="rounded-lg border border-border bg-secondary/30 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 bg-secondary border-b border-border">
              <span className="text-sm font-medium">Signature</span>
              <Button variant="ghost" size="sm" onClick={() => copyToClipboard(decoded.signature, 'signature')}>
                {copiedPart === 'signature' ? <Check className="text-signal-ok" /> : <Copy />}
              </Button>
            </div>
            <pre className="p-4 text-xs overflow-x-auto break-all">{decoded.signature}</pre>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-lg bg-accent/10 text-sm">
            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-accent" />
            <span className="text-muted-foreground">JWT 仅解码显示内容，不验证签名有效性</span>
          </div>
        </div>
      )}
    </div>
  )
}

export const JwtDecoder = memo(JwtDecoderInner)
