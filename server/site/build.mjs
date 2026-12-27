import { readFile, writeFile, readdir } from 'node:fs/promises'
import { build } from 'vite'
const mock = new URL(process.argv[2])
if (mock.protocol !== 'https:' || mock.origin !== process.argv[2])
  throw Error('请指定独立 Mock Worker 的 HTTPS 来源')
const outDir = process.argv[3] === '--test' ? 'preview/session-fixture' : 'preview/restricted'
await build({
  mode: 'restricted',
  worker: { format: 'es', rolldownOptions: { output: { entryFileNames: 'assets/isolated-[name]-[hash].js' } } },
  publicDir: 'server/site/public',
  build: { outDir },
  define: { 'import.meta.env.TESTDOCK_ORIGIN': JSON.stringify(mock.origin) },
})

// Ajv compiles JSON schemas in this dedicated, network-isolated worker only.
const scripts = (await readdir(outDir + '/assets')).filter((name) =>
  /^isolated-json-compute\.worker-[\w-]+\.js$/.test(name),
)
if (scripts.length !== 1) throw Error('未找到唯一的 JSON 计算脚本，停止构建')
const policy = await readFile(new URL('./headers', import.meta.url), 'utf8')
await writeFile(
  outDir + '/_headers',
  policy +
    `
/assets/${scripts[0]}
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; worker-src 'none'; frame-ancestors 'none'
`,
)
