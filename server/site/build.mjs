import { readFile, writeFile, readdir, stat, unlink } from 'node:fs/promises'
import { build } from 'vite'
const mock = new URL(process.argv[2])
if (mock.protocol !== 'https:' || mock.origin !== process.argv[2])
  throw Error('请指定独立 Mock Worker 的 HTTPS 来源')
const publish = process.argv[3] === '--public'
const outDir = publish
  ? 'preview/public-site'
  : process.argv[3] === '--test'
    ? 'preview/session-fixture'
    : 'preview/restricted'
await build({
  mode: publish ? 'public-site' : 'restricted',
  worker: { format: 'es', rolldownOptions: { output: { entryFileNames: 'assets/isolated-[name]-[hash].js' } } },
  publicDir: 'server/site/public',
  build: { outDir },
  define: { 'import.meta.env.TESTDOCK_ORIGIN': JSON.stringify(mock.origin) },
})

// Ajv compiles JSON schemas in this dedicated, network-isolated worker only.
const assets = await readdir(outDir + '/assets')
const scripts = assets.filter((name) => /^isolated-json-compute\.worker-[\w-]+\.js$/.test(name))
if (scripts.length !== 1) throw Error('未找到唯一的 JSON 计算脚本，停止构建')
let policy = await readFile(new URL('./headers', import.meta.url), 'utf8')
let index = await readFile(outDir + '/index.html', 'utf8')
index = index.replace(
  /<link rel="icon"[^>]+>/,
  '<link rel="icon" href="/icon.svg"><link rel="apple-touch-icon" href="/touch.png">',
)
if (publish) {
  const origin = new URL(process.env.TESTDOCK_SITE_ORIGIN)
  if (origin.protocol !== 'https:' || origin.origin !== process.env.TESTDOCK_SITE_ORIGIN)
    throw Error('请提供公开站点的 HTTPS 来源')
  for (const ext of ['html', 'js', 'css']) await unlink(outDir + '/unlock.' + ext)
  index = index.replace(
    /<meta name="robots"[^>]+>/,
    `
    <link rel="canonical" href="${origin.href}">
    <meta property="og:title" content="测栈 TestDock · 40 个开发与测试工具">
    <meta property="og:description" content="在浏览器中生成测试数据、校验 JSON、核对表格和模拟接口。">
    <meta property="og:url" content="${origin.href}">
    <meta property="og:type" content="website">
    <meta property="og:image" content="${origin.origin}/share.png">
    <meta name="twitter:card" content="summary_large_image">`,
  )
  // Register before the module entry so a failed boot can recover without React.
  index = index.replace(
    '<script type="module"',
    '<script defer src="/recover.js"></script>\n    <script type="module"',
  )
  policy = policy.replace(/  X-Robots-Tag:.*\n/, '')
  await writeFile(outDir + '/_redirects', '/unlock / 302\n/unlock.html / 302\n')
  await writeFile(outDir + '/robots.txt', 'User-agent: *\nDisallow: /api/\nDisallow: /m/\nDisallow: /auth/\n')
}
// _headers also applies to 404s. Only name files shipped in this version.
// Reserve two of the 100 rules for the default policy and the isolated Ajv worker.
const candidates = await Promise.all(
  assets
    .filter((name) => name !== scripts[0] && /-[\w-]{8}\.(js|css)$/.test(name))
    .map(async (name) => ({
      name,
      entry: index.includes('"/assets/' + name + '"'),
      size: (await stat(outDir + '/assets/' + name)).size,
    })),
)
candidates.sort((a, b) => Number(b.entry) - Number(a.entry) || b.size - a.size)
const cache = `  ! Cache-Control
  Cache-Control: ${publish ? 'public' : 'private'}, max-age=3600, immutable
`
for (const { name } of candidates.slice(0, 98)) policy += `/assets/${name}\n${cache}`
await writeFile(outDir + '/index.html', index)
await writeFile(
  outDir + '/_headers',
  policy +
    `
/assets/${scripts[0]}
${cache}  ! Content-Security-Policy
  Content-Security-Policy: default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; worker-src 'none'; frame-ancestors 'none'
`,
)
