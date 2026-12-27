import pkg from './package.json' with { type: 'json' }
import { attachMock } from './server/plugin.mjs'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
const local = (path: string) => fileURLToPath(new URL(path, import.meta.url))
export default defineConfig({
  plugins: [
    {
      name: 'testdock-mock',
      configureServer: attachMock,
      configurePreviewServer(server) {
        if (server.config.mode !== 'cloud') attachMock(server)
      },
    },
  ],
  resolve: {
    alias: {
      '@': local('.'),
      fixtures: local('./qa/packages/fixtures'),
      features: local('./qa/apps/web/src/features'),
    },
  },
  server: {
    host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/.mock-state/**', '**/.dev.vars*'] },
    watch: { ignored: ['**/.mock-state/**'] },
  },
  preview: { host: '127.0.0.1', port: 4517, strictPort: true },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    license: { fileName: 'dependencies.txt' },
    rolldownOptions: {
      onwarn(warning, warn) {
        // This application only emits browser code. All components are client components.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        warn(warning)
      },
    },
  },
  define: { 'import.meta.env.TESTDOCK_VERSION': JSON.stringify(pkg.version), global: 'globalThis' },
})
