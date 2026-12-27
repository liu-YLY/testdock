'use client'

import { writeClipboard } from '@/lib/clipboard'
import { v1, v4, v5, validate } from 'uuid'
import { useState, memo } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Copy, Check, RefreshCw, Trash2, Info } from 'lucide-react'

type UuidVersion = 'v4' | 'v1' | 'v5'

function UuidGeneratorInner() {
  const [uuids, setUuids] = useState<string[]>([])
  const [count, setCount] = useState(1)
  const [version, setVersion] = useState<UuidVersion>('v4')
  const [namespace, setNamespace] = useState('')
  const [name, setName] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  const ns =
    (
      {
        DNS: v5.DNS,
        URL: v5.URL,
        OID: '6ba7b812-9dad-11d1-80b4-00c04fd430c8',
        X500: '6ba7b814-9dad-11d1-80b4-00c04fd430c8',
      } as Record<string, string>
    )[namespace.trim().toUpperCase() || 'DNS'] || namespace.trim()
  const generate = () => {
    const ids = Array.from({ length: version === 'v5' ? 1 : count }, () =>
      version === 'v5' ? v5(name, ns) : version === 'v1' ? v1() : v4(),
    )
    setUuids([...new Set([...ids, ...uuids])])
  }

  const copy = async (text: string, key: string) => {
    if (!(await writeClipboard(text))) return
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  const copyAll = async () => {
    if (!(await writeClipboard(uuids.join('\n')))) return
    setCopied('all')
    setTimeout(() => setCopied(null), 2000)
  }

  const remove = (index: number) => {
    setUuids(uuids.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-4">
      {/* Version Selection */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="space-y-2">
            <Label className="text-sm">UUID 版本</Label>
            <Select value={version} onValueChange={(v) => setVersion(v as UuidVersion)}>
              <SelectTrigger className="w-36 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="v4">UUID v4 (随机)</SelectItem>
                <SelectItem value="v1">UUID v1 (时间戳)</SelectItem>
                <SelectItem value="v5">UUID v5 (命名)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm">生成数量</Label>
            <Input
              disabled={version === 'v5'}
              type="number"
              min={1}
              max={100}
              value={version === 'v5' ? 1 : count}
              onChange={(e) => setCount(Math.min(100, Math.max(1, parseInt(e.target.value) || 1)))}
              className="w-24 font-mono bg-secondary border-border h-9"
            />
          </div>
        </div>

        {/* UUID v5 额外输入 */}
        {version === 'v5' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="text-sm">命名空间（默认 DNS）</Label>
              <Input
                placeholder="例如: DNS, URL, OID, X500"
                value={namespace}
                onChange={(e) => setNamespace(e.target.value)}
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">名称</Label>
              <Input
                placeholder="输入名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="font-mono text-sm"
              />
            </div>
          </div>
        )}

        <div className="flex gap-2 items-center">
          {version === 'v5' && !validate(ns) && <p role="alert">请填 DNS、URL、OID、X500 或有效的命名空间 UUID</p>}
          <Button variant="accent" disabled={version === 'v5' && (!validate(ns) || !name)} onClick={generate}>
            <RefreshCw />
            生成 UUID
          </Button>
          {uuids.length > 0 && (
            <>
              <Button variant="ghost" size="sm" onClick={copyAll}>
                {copied === 'all' ? <Check className="text-signal-ok" /> : <Copy />}
                复制全部
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setUuids([])}>
                清空
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Version Info */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-accent/10 text-sm">
        <Info className="h-4 w-4 mt-0.5 flex-shrink-0 text-accent" />
        <div className="text-muted-foreground">
          {version === 'v4' && 'UUID v4 使用随机数生成，适合大多数场景'}
          {version === 'v1' && 'UUID v1 基于时间戳和随机节点，每次生成都唯一且有时序'}
          {version === 'v5' && 'UUID v5 基于命名空间和名称的 SHA-1 哈希，相同输入产生相同 UUID'}
        </div>
      </div>

      {uuids.length > 0 && (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {uuids.map((uuid, index) => (
            <div
              key={`${uuid}-${index}`}
              className="flex items-center gap-2 p-2 rounded-lg bg-secondary border border-border"
            >
              <code className="flex-1 font-mono text-sm">{uuid}</code>
              <Button variant="ghost" size="icon-sm" onClick={() => copy(uuid, uuid)}>
                {copied === uuid ? <Check className="text-signal-ok" /> : <Copy />}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(index)}
                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}

      {uuids.length === 0 && (
        <div className="flex items-center justify-center h-32 rounded-lg bg-secondary border border-border border-dashed">
          <p className="text-muted-foreground text-sm">点击上方按钮生成 UUID</p>
        </div>
      )}
    </div>
  )
}

export const UuidGenerator = memo(UuidGeneratorInner)
