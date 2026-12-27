import { build, preview } from 'vite'
import { attachMock } from './plugin.mjs'

const target = new URL(process.argv[2])
if (target.protocol !== 'https:' || target.origin !== process.argv[2])
  throw Error('请提供独立 Worker 的 HTTPS 来源，不带路径或尾部斜线')
const admin = process.env.TESTDOCK_ADMIN
delete process.env.TESTDOCK_ADMIN
if (!/^[a-f0-9]{64}$/.test(admin)) throw Error('请配置 TESTDOCK_ADMIN')
const config = {
  mode: 'cloud',
  define: { 'import.meta.env.TESTDOCK_ORIGIN': JSON.stringify(target.origin) },
  build: { outDir: 'preview/cloud' },
}
await build(config)
const server = await preview({
  ...config,
  preview: { port: 4518, host: '127.0.0.1', cors: false },
  plugins: [
    {
      name: 'testdock-cloud-bridge',
      configurePreviewServer(server) {
        attachMock(server, { origin: target.origin, admin })
      },
    },
  ],
})
server.printUrls()
