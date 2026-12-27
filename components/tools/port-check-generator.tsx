import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsContent, TabsTrigger } from '@/components/ui/tabs'
import { LocalPort } from './local-port'
function Address() {
  const [source, set] = useState('https://example.org:8443/items?page=2')
  let u
  try {
    u = new URL(source)
  } catch {}
  return (
    <div className="space-y-4">
      <label>
        完整网址
        <Input value={source} onChange={(e) => set(e.target.value)} />
      </label>
      {u?.hostname ? (
        Object.entries({
          协议: u.protocol,
          主机: u.hostname,
          端口: u.port || { 'https:': '443', 'http:': '80', 'ws:': '80', 'wss:': '443' }[u.protocol] || '未指定',
          路径: u.pathname,
          查询参数: u.search || '无',
          片段: u.hash || '无',
        }).map(([k, v]) => (
          <div key={k} className="flex gap-4">
            <b>{k}</b>
            <code>{v}</code>
          </div>
        ))
      ) : (
        <p>请填写包含协议和主机名的网址</p>
      )}
    </div>
  )
}

export function PortCheckGenerator() {
  return (
    <Tabs defaultValue="address">
      <TabsList>
        <TabsTrigger value="address">网址解析</TabsTrigger>
        <TabsTrigger value="port">本地端口检测命令</TabsTrigger>
      </TabsList>
      <TabsContent value="address" forceMount className="data-[state=inactive]:hidden">
        <Address />
      </TabsContent>
      <TabsContent value="port" forceMount className="data-[state=inactive]:hidden">
        <LocalPort />
      </TabsContent>
    </Tabs>
  )
}
