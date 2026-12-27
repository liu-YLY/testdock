'use client'

import { writeClipboard } from '@/lib/clipboard'
import { useState, memo } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Copy, Check, AlertCircle, Trash2 } from 'lucide-react'

function NumberBaseConverterInner() {
  const [binary, setBinary] = useState('')
  const [octal, setOctal] = useState('')
  const [decimal, setDecimal] = useState('')
  const [hexadecimal, setHexadecimal] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<string>('')

  const convert = (value: string, fromBase: number) => {
    setError('')

    if (!value.trim()) {
      setBinary('')
      setOctal('')
      setDecimal('')
      setHexadecimal('')
      return
    }

    try {
      const prefix: Record<number, string> = { 2: '0b', 8: '0o', 10: '', 16: '0x' }
      const clean = value.trim().toLowerCase()
      const unsigned = clean.replace(/^-/, '')
      const digits = unsigned.startsWith(prefix[fromBase]) ? unsigned.slice(prefix[fromBase].length) : unsigned
      const valid =
        fromBase === 2 ? /^[01]+$/ : fromBase === 8 ? /^[0-7]+$/ : fromBase === 10 ? /^\d+$/ : /^[0-9a-f]+$/
      if (!valid.test(digits)) throw new Error('无效的' + getBaseName(fromBase) + '格式')
      const magnitude = BigInt(prefix[fromBase] + digits)
      const decimalValue = clean.startsWith('-') ? -magnitude : magnitude
      if (fromBase !== 2) setBinary(decimalValue.toString(2))
      if (fromBase !== 8) setOctal(decimalValue.toString(8))
      if (fromBase !== 10) setDecimal(decimalValue.toString(10))
      if (fromBase !== 16) setHexadecimal(decimalValue.toString(16).toUpperCase())
    } catch (e) {
      setError((e as Error).message)
      if (fromBase !== 2) setBinary('')
      if (fromBase !== 8) setOctal('')
      if (fromBase !== 10) setDecimal('')
      if (fromBase !== 16) setHexadecimal('')
    }
  }

  const getBaseName = (base: number) => {
    switch (base) {
      case 2:
        return '二进制'
      case 8:
        return '八进制'
      case 10:
        return '十进制'
      case 16:
        return '十六进制'
      default:
        return ''
    }
  }

  const handleBinaryChange = (value: string) => {
    setBinary(value)
    convert(value, 2)
  }

  const handleOctalChange = (value: string) => {
    setOctal(value)
    convert(value, 8)
  }

  const handleDecimalChange = (value: string) => {
    setDecimal(value)
    convert(value, 10)
  }

  const handleHexChange = (value: string) => {
    setHexadecimal(value)
    convert(value.toUpperCase(), 16)
  }

  const copyToClipboard = async (text: string, base: string) => {
    if (!(await writeClipboard(text))) return
    setCopied(base)
    setTimeout(() => setCopied(''), 2000)
  }

  const clear = () => {
    setBinary('')
    setOctal('')
    setDecimal('')
    setHexadecimal('')
    setError('')
  }

  const addGrouping = (value: string, groupSize: number, separator: string = ' '): string => {
    if (!value) return ''
    if (value.startsWith('-')) return '-' + addGrouping(value.slice(1), groupSize, separator)
    return value
      .split('')
      .reverse()
      .reduce((acc, char, i) => {
        return i > 0 && i % groupSize === 0 ? char + separator + acc : char + acc
      }, '')
  }

  const commonNumbers = [
    { label: '8', decimal: '8' },
    { label: '16', decimal: '16' },
    { label: '32', decimal: '32' },
    { label: '64', decimal: '64' },
    { label: '128', decimal: '128' },
    { label: '256', decimal: '256' },
    { label: '512', decimal: '512' },
    { label: '1024', decimal: '1024' },
    { label: '2048', decimal: '2048' },
    { label: '4096', decimal: '4096' },
  ]

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-4">
        {/* 二进制 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>二进制 (Binary)</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(binary, 'binary')}
              disabled={!binary}
            >
              {copied === 'binary' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <Input
            value={binary}
            onChange={(e) => handleBinaryChange(e.target.value)}
            placeholder="输入二进制数 (例如: 1010)"
            className="font-mono"
          />
          {binary && !error && <p className="text-xs text-muted-foreground">分组: {addGrouping(binary, 4)}</p>}
        </div>

        {/* 八进制 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>八进制 (Octal)</Label>
            <Button variant="ghost" size="sm" onClick={() => copyToClipboard(octal, 'octal')} disabled={!octal}>
              {copied === 'octal' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <Input
            value={octal}
            onChange={(e) => handleOctalChange(e.target.value)}
            placeholder="输入八进制数 (例如: 12)"
            className="font-mono"
          />
        </div>

        {/* 十进制 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>十进制 (Decimal)</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(decimal, 'decimal')}
              disabled={!decimal}
            >
              {copied === 'decimal' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <Input
            value={decimal}
            onChange={(e) => handleDecimalChange(e.target.value)}
            placeholder="输入十进制数 (例如: 10)"
            className="font-mono"
          />
          {decimal && !error && /^-?\d+$/.test(decimal.trim()) && (
            <p className="text-xs text-muted-foreground">千分位: {BigInt(decimal).toLocaleString()}</p>
          )}
        </div>

        {/* 十六进制 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>十六进制 (Hexadecimal)</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(hexadecimal, 'hex')}
              disabled={!hexadecimal}
            >
              {copied === 'hex' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <Input
            value={hexadecimal}
            onChange={(e) => handleHexChange(e.target.value)}
            placeholder="输入十六进制数 (例如: A 或 0xFF)"
            className="font-mono"
          />
          {hexadecimal && !error && (
            <p className="text-xs text-muted-foreground">
              带前缀: {hexadecimal.startsWith('-') ? '-' : ''}0x{hexadecimal.replace(/^-?(0x)?/i, '')}
            </p>
          )}
        </div>
      </div>

      <Button onClick={clear} variant="ghost" size="sm">
        <Trash2 />
        清空
      </Button>

      {/* 常用数字 */}
      <div className="space-y-3">
        <Label>常用数字</Label>
        <div className="grid grid-cols-5 gap-2">
          {commonNumbers.map((num) => (
            <Button
              key={num.decimal}
              variant="outline"
              size="sm"
              onClick={() => handleDecimalChange(num.decimal)}
              className="font-mono"
            >
              {num.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-start gap-2 p-3 rounded-lg bg-accent/10 text-sm">
        <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-accent" />
        <div className="space-y-1 text-muted-foreground text-xs">
          <p>• 按整数精确转换，支持负数和超过 16 位的标识符</p>
          <p>• 在任意输入框输入数字，其他进制会自动转换</p>
          <p>• 二进制前缀 0b、八进制前缀 0o、十六进制前缀 0x 会被自动忽略</p>
        </div>
      </div>
    </div>
  )
}

export const NumberBaseConverter = memo(NumberBaseConverterInner)
