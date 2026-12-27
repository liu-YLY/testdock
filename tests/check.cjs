const { spawn } = require('node:child_process')
const { mkdirSync } = require('node:fs')
const route = 'http://127.0.0.1:'
function run(port, script, ...args) {
  return new Promise((resolve, reject) => {
    const job = spawn(process.execPath, ['tests/' + script + '.cjs', ...args], {
      env: { ...process.env, TEST_URL: route + port + '/' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    let output = ''
    job.stdout.on('data', (data) => {
      output += data
      process.stdout.write(data)
    })
    job.on('error', reject)
    job.on('exit', (code) => {
      if (code !== 0 || /^(WARN|ERROR|CHECK|FAIL|EXTERNAL|CONSOLE)/m.test(output)) process.exitCode = 1
      resolve()
    })
  })
}
;(async () => {
  const { preview, runnerImport } = await import('vite')
  await runnerImport('./tests/contracts.mjs')
  const server = await preview({ mode: 'test', preview: { port: 0, open: false, host: '127.0.0.1' } })
  const port = server.httpServer.address().port
  mkdirSync('preview', { recursive: true })
  try {
    await Promise.all([
      run(port, 'run', 'watch8', 'selection9', 'clipboard9', 'regex9'),
      run(port, 'survey').then(() => run(port, 'use')),
      run(port, 'run', 'calendar9', 'transform9'),
      run(port, 'run', 'batch', 'bridge', 'csv', 'connect'),
      run(port, 'run', 'privacy', 'privacy9', 'transfer', 'journeys', 'external'),
      run(port, 'workspace').then(() => run(port, 'run', 'flows6', 'native6', 'images6', 'http7')),
    ])
  } finally {
    await server.close()
  }
})()
