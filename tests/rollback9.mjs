// Exercise the previous public snapshot against the same disposable D1 state.
// Never check out files over the developer's worktree or reuse their .mock-state.
import { execFileSync } from 'node:child_process'
import { mkdtemp, cp, readFile, symlink, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, preview } from 'vite'
import assert from 'node:assert/strict'

const baseline = '04c25e6197ca19c50a134ce6517b6da291f9899d'
const candidateVersion = JSON.parse(await readFile('package.json', 'utf8')).version
const project = process.cwd()
const sandbox = await mkdtemp(join(tmpdir(), 'testdock-rollback-'))
const previous = join(sandbox, 'previous'),
  candidate = join(sandbox, 'candidate')
const headers = (key) => ({ Authorization: 'Bearer ' + key })
let port, link
const html = new Map()
async function stage(dir, version, seq, disabled = false) {
  process.chdir(dir)
  if (disabled) process.env.TESTDOCK_MOCK = 'off'
  else delete process.env.TESTDOCK_MOCK
  assert.equal(JSON.parse(await readFile('package.json', 'utf8')).version, version)
  if (!html.has(version)) {
    await build({ logLevel: 'error' })
    html.set(version, await readFile('dist/index.html', 'utf8'))
  }
  const server = await preview({ preview: { host: '127.0.0.1', port: port ?? 0, strictPort: true } })
  try {
    port = server.httpServer.address().port
    const url = 'http://127.0.0.1:' + port
    const index = await (await fetch(url)).text()
    assert.equal(index, html.get(version))
    const entry = index.match(/src="(\/assets\/[^"]+\.js)"/)[1]
    const js = await fetch(url + entry)
    assert.match(js.headers.get('content-type'), /javascript/)
    await js.arrayBuffer()
    if (!link) {
      const res = await fetch(url + '/api/mock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'GET',
          path: '/progress',
          steps: [10, 40, 100].map((progress) => ({ code: 200, body: JSON.stringify({ progress }), delay: 0 })),
        }),
      })
      assert.equal(res.status, 201)
      link = await res.json()
    }
    const admin = url + '/api/mock/' + link.id
    const invoke = await fetch(url + '/m/' + link.id + '/progress', { headers: headers(link.caller) })
    if (disabled) {
      assert.equal(invoke.status, 503)
      await invoke.text()
      console.log('PASS', version, 'HTTP off, previous address unavailable, static entry OK')
      return
    }
    assert.equal(invoke.status, 200)
    assert.equal(invoke.headers.get('X-Mock-Sequence'), String(seq))
    assert.equal((await invoke.json()).progress, [10, 40, 100][seq - 1])
    const status = await fetch(admin, { headers: headers(link.manager) })
    const data = await status.json()
    assert.deepEqual(
      data.logs.map((x) => x.seq),
      Array.from({ length: seq }, (_, i) => i + 1),
    )
    assert.equal(data.usage.used, 1 + seq * 2)
    if (seq === 3) {
      const res = await fetch(admin, { method: 'DELETE', headers: headers(link.manager) })
      assert.equal(res.status, 200)
      await res.text()
    }
    console.log('PASS', version, 'HTTP on, same address, sequence', seq, 'daily count', data.usage.used)
  } finally {
    await server.close()
  }
}
try {
  await mkdir(previous)
  await mkdir(candidate)
  const archive = execFileSync('git', ['archive', '--format=tar', baseline], { maxBuffer: 32 * 1024 * 1024 })
  execFileSync('tar', ['-xf', '-', '-C', previous], { input: archive })
  for (const name of [
    'components',
    'hooks',
    'lib',
    'licenses',
    'qa',
    'server',
    'src',
    'index.html',
    'LICENSE',
    'package.json',
    'pnpm-lock.yaml',
    'postcss.config.js',
    'tsconfig.json',
    'vite.config.ts',
  ]) {
    await cp(name, join(candidate, name), { recursive: true })
  }
  assert.deepEqual(
    await readFile(join(previous, 'pnpm-lock.yaml')),
    await readFile(join(candidate, 'pnpm-lock.yaml')),
  )
  const state = join(sandbox, 'data')
  await mkdir(state)
  for (const dir of [candidate, previous]) {
    await symlink(join(project, 'node_modules'), join(dir, 'node_modules'), 'dir')
    await symlink(state, join(dir, '.mock-state'), 'dir')
  }
  await stage(previous, '1.0.2', 1)
  await stage(candidate, candidateVersion, 2)
  assert.notEqual(html.get('1.0.2'), html.get(candidateVersion))
  await stage(candidate, candidateVersion, null, true)
  await stage(previous, '1.0.2', 3)
  console.log('PASS rollback original assets, state, sequence and quota')
} finally {
  process.chdir(project)
  await rm(sandbox, { recursive: true, force: true })
}
