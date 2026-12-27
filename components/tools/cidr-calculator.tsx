'use client'

import { writeClipboard } from '@/lib/clipboard'
import { useState, useEffect, memo } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Network, Copy, Check, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'

const netmaskFor = (bits: number) => (bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0)
function CidrCalculatorInner() {
  const [ip, setIp] = useState('192.168.1.1')
  const [mask, setMask] = useState('24')
  const [result, setResult] = useState<any>(null)

  // IP 归属检测状态
  const [checkIpAddr, setCheckIpAddr] = useState('')
  const [subnetList, setSubnetList] = useState('')
  const [matchResults, setMatchResults] = useState<Array<{ subnet: string; contains: boolean | null }>>([])

  useEffect(() => {
    calculate()
  }, [ip, mask])

  const calculate = () => {
    try {
      if (!isValidIp(ip)) {
        setResult(null)
        return
      }

      const maskNum = parseInt(mask, 10)
      const ipNum = ipToLong(ip)

      const netmaskNum = netmaskFor(maskNum)
      const networkNum = (ipNum & netmaskNum) >>> 0
      const broadcastNum = (networkNum | (~netmaskNum >>> 0)) >>> 0

      const firstHostNum = (networkNum + 1) >>> 0
      const lastHostNum = (broadcastNum - 1) >>> 0
      const totalHosts = Math.pow(2, 32 - maskNum) - 2

      setResult({
        network: longToIp(networkNum),
        netmask: longToIp(netmaskNum),
        broadcast: longToIp(broadcastNum),
        firstHost: maskNum >= 31 ? longToIp(networkNum) : longToIp(firstHostNum),
        lastHost: maskNum >= 31 ? longToIp(broadcastNum) : longToIp(lastHostNum),
        totalHosts: maskNum >= 31 ? 2 ** (32 - maskNum) : totalHosts,
        cidr: `/${maskNum}`,
        wildcard: longToIp(~netmaskNum >>> 0),
      })
    } catch (e) {
      console.error(e)
      setResult(null)
    }
  }

  const checkIpInSubnets = () => {
    if (!isValidIp(checkIpAddr)) {
      toast.error('请输入有效的 IP 地址')
      return
    }

    if (!subnetList.trim()) {
      toast.error('请输入子网列表')
      return
    }

    const subnets = subnetList
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s)
    const results: Array<{ subnet: string; contains: boolean | null }> = []

    const targetIpLong = ipToLong(checkIpAddr)

    for (const subnet of subnets) {
      const [address, bits] = subnet.split('/')
      if (
        subnet.split('/').length !== 2 ||
        !isValidIp(address) ||
        !/^\d{1,2}$/.test(bits) ||
        Number(bits) > 32
      ) {
        results.push({ subnet, contains: null })
        continue
      }
      const netmask = netmaskFor(Number(bits))
      results.push({ subnet, contains: (ipToLong(address) & netmask) === (targetIpLong & netmask) })
    }
    setMatchResults(results)
  }

  const isValidIp = (ip: string) => {
    const parts = ip.split('.')
    if (parts.length !== 4) return false
    return parts.every((part) => {
      const num = parseInt(part, 10)
      return /^\d{1,3}$/.test(part) && num <= 255
    })
  }

  const ipToLong = (ip: string) => {
    return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0
  }

  const longToIp = (long: number) => {
    return [(long >>> 24) & 0xff, (long >>> 16) & 0xff, (long >>> 8) & 0xff, long & 0xff].join('.')
  }

  const copyToClipboard = async (text: string) => {
    if (!(await writeClipboard(text))) return
    toast.success('已复制到剪贴板')
  }

  return (
    <div className="space-y-8">
      {/* CIDR 计算部分 */}
      <div className="space-y-6">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Network className="h-5 w-5" />
          CIDR 详情计算
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label>IP 地址</Label>
            <Input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="例如: 192.168.1.1" />
          </div>
          <div className="space-y-2">
            <Label>子网掩码 (CIDR)</Label>
            <Select value={mask} onValueChange={setMask}>
              <SelectTrigger>
                <SelectValue placeholder="选择掩码位" />
              </SelectTrigger>
              <SelectContent className="max-h-[300px]">
                {Array.from({ length: 33 }).map((_, i) => (
                  <SelectItem key={i} value={i.toString()}>
                    /{i} ({longToIp(netmaskFor(i))})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {!result && ip && <p className="text-sm text-destructive">请输入四段有效的 IPv4 地址。</p>}
        {result && Number(mask) >= 31 && (
          <p className="text-sm text-muted-foreground">
            /31 按点对点链路计算，/32 表示单个地址，均无独立广播地址。
          </p>
        )}
        {result && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <ResultCard
              title="网络地址"
              value={`${result.network}${result.cidr}`}
              onCopy={() => copyToClipboard(`${result.network}${result.cidr}`)}
            />
            <ResultCard
              title="子网掩码"
              value={result.netmask}
              onCopy={() => copyToClipboard(result.netmask)}
            />
            <ResultCard
              title="可用主机数"
              value={result.totalHosts.toLocaleString()}
              onCopy={() => copyToClipboard(result.totalHosts.toString())}
            />
            <ResultCard
              title="起始 IP"
              value={result.firstHost}
              onCopy={() => copyToClipboard(result.firstHost)}
            />
            <ResultCard
              title="结束 IP"
              value={result.lastHost}
              onCopy={() => copyToClipboard(result.lastHost)}
            />
            <ResultCard
              title={Number(mask) >= 31 ? '末地址' : '广播地址'}
              value={result.broadcast}
              onCopy={() => copyToClipboard(result.broadcast)}
            />
            <ResultCard
              title="通配符掩码"
              value={result.wildcard}
              onCopy={() => copyToClipboard(result.wildcard)}
            />
            <ResultCard
              title="IP 类型"
              value={getIpClass(result.network)}
              onCopy={() => copyToClipboard(getIpClass(result.network))}
            />
          </div>
        )}
      </div>

      <Separator />

      {/* IP 归属检测部分 */}
      <div className="space-y-6">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Search className="h-5 w-5" />
          IP 归属检测
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>待检测 IP</Label>
              <Input
                value={checkIpAddr}
                onChange={(e) => {
                  setMatchResults([])
                  setCheckIpAddr(e.target.value)
                }}
                placeholder="例如: 10.0.0.5"
              />
            </div>
            <div className="space-y-2">
              <Label>子网列表 (每行一个，例如 10.0.0.0/24)</Label>
              <Textarea
                value={subnetList}
                onChange={(e) => {
                  setMatchResults([])
                  setSubnetList(e.target.value)
                }}
                placeholder={`192.168.1.0/24\n10.0.0.0/8\n172.16.0.0/12`}
                className="h-[200px] font-mono text-sm"
              />
            </div>
            <Button variant="accent" onClick={checkIpInSubnets}>
              检测归属
            </Button>
          </div>

          <div className="space-y-4">
            <Label>检测结果</Label>
            <div className="rounded-lg border bg-muted/50 p-4 h-[332px] overflow-y-auto space-y-2">
              {matchResults.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-12">
                  输入 IP 和子网列表以开始检测
                </div>
              ) : (
                <div className="space-y-2">
                  {matchResults.map((res, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded border border-border bg-card"
                    >
                      <span className="font-mono text-sm">{res.subnet}</span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded ${res.contains ? 'bg-signal-ok/15 text-signal-ok' : 'bg-secondary text-muted-foreground'}`}
                      >
                        {res.contains === null ? '格式无效' : res.contains ? '包含' : '不包含'}
                      </span>
                    </div>
                  ))}
                  {matchResults.length > 0 && matchResults.every((r) => r.contains === false) && (
                    <div className="flex items-center justify-center p-2 text-sm text-destructive font-medium">
                      该 IP 不在上述任何子网中
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export const CidrCalculator = memo(CidrCalculatorInner)

function ResultCard({ title, value, onCopy }: { title: string; value: string; onCopy: () => void }) {
  return (
    <div className="p-4 rounded-lg border border-border bg-card flex flex-col justify-between space-y-2 hover:border-accent/40 transition-colors duration-150">
      <span className="text-sm font-medium text-muted-foreground">{title}</span>
      <div className="flex items-center justify-between gap-2">
        <span className="text-lg font-bold font-mono truncate" title={value}>
          {value}
        </span>
        <Button variant="ghost" size="icon-sm" className="flex-shrink-0" onClick={onCopy}>
          <Copy />
        </Button>
      </div>
    </div>
  )
}

function getIpClass(ip: string) {
  const firstOctet = parseInt(ip.split('.')[0], 10)
  if (firstOctet >= 1 && firstOctet <= 126) return 'Class A'
  if (firstOctet >= 128 && firstOctet <= 191) return 'Class B'
  if (firstOctet >= 192 && firstOctet <= 223) return 'Class C'
  if (firstOctet >= 224 && firstOctet <= 239) return 'Class D (Multicast)'
  if (firstOctet >= 240 && firstOctet <= 254) return 'Class E (Experimental)'
  if (firstOctet === 127) return 'Loopback'
  return 'Unknown'
}
