// A fresh document can straddle two deployments. Never reload a working tab or loop.
let canRetry = !history.state?.testdockRetry
if (!canRetry) history.replaceState(null, '')
for (const event of ['pointerdown', 'keydown', 'input', 'hashchange', 'popstate']) {
  window.addEventListener(
    event,
    () => {
      canRetry = false
    },
    { once: true, capture: true },
  )
}

let retrying = false
async function recover() {
  if (!canRetry || retrying) return
  retrying = true
  // Do not immediately hit the same edge while a deployment is propagating.
  await new Promise((resolve) => setTimeout(resolve, 2000))
  if (!canRetry) return
  // A previous release could cache a 404 for one hour. Replace just those cached responses.
  const missing = performance
    .getEntriesByType('resource')
    .filter((entry) => entry.responseStatus === 404 && entry.name.startsWith(location.origin + '/assets/'))
    .map((entry) => entry.name)
  await Promise.allSettled([...new Set(missing)].map((name) => fetch(name, { cache: 'reload' })))
  if (!canRetry) return
  canRetry = false
  history.replaceState({ testdockRetry: true }, '')
  location.reload()
}

window.addEventListener('load', () => {
  const style = document.querySelector('link[rel="stylesheet"][href^="/assets/"]')
  if (style && performance.getEntriesByName(style.href, 'resource').some((r) => r.responseStatus === 404))
    recover()
})
window.addEventListener('vite:preloadError', recover, { once: true })
window.addEventListener(
  'error',
  (event) => {
    const script = event.target
    if (!(script instanceof HTMLScriptElement) || script.type !== 'module') return
    const root = document.getElementById('root')
    if (root.hasChildNodes()) return
    const retry = document.createElement('button')
    retry.textContent = '重新加载'
    retry.onclick = () => location.reload()
    root.append('网站资源暂时不可用，请稍后重试。', retry)
    recover()
  },
  true,
)
