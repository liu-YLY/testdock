const el = (id) => document.getElementById(id)
const dialog = document.querySelector('dialog')
const form = document.querySelector('form')
const fmt = (time) => new Date(time).toLocaleString('zh-CN', { hour12: false })
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('testdock-session')
let paused = false,
  timer,
  changing = false

async function api(path, headers) {
  const r = await fetch('/auth/owner' + path, {
    method: headers ? 'POST' : 'GET',
    headers,
    cache: 'no-store',
    redirect: 'error',
  })
  if (!r.ok) {
    if (r.status === 401) {
      location.replace('/unlock')
      throw Error('请先验证访问口令。')
    }
    if (r.status === 403 && path !== '/login') showLogin()
    const problem = r.headers.get('content-type')?.includes('application/json') ? await r.json() : {}
    throw Error(problem.error || '访问已受限，请先从首页验证。')
  }
  return r.status === 204 ? null : r.json()
}
function showLogin() {
  clearTimeout(timer)
  dialog.close()
  el('panel').hidden = true
  el('login').hidden = false
  form.reset()
}
async function refresh() {
  const state = await api('')
  if (!state.owner) return showLogin()
  const data = await api('/stats')
  paused = !!data.paused
  for (const k of ['created', 'called', 'active', 'publicUsed', 'publicCreated'])
    el(k).textContent = data[k].toLocaleString('zh-CN')
  el('reads').textContent = (data.used - data.created - data.called).toLocaleString('zh-CN')
  el('status').textContent = paused ? '已暂停' : '未暂停'
  el('status').dataset.paused = paused
  el('toggle').textContent = paused ? '恢复公共服务' : '暂停公共服务'
  el('toggle').dataset.pause = !paused
  el('time').textContent = 'UTC 零点重置 · 更新于 ' + fmt(Date.now())
  el('expiry').textContent = '站长身份有效至 ' + fmt(Date.now() + data.remaining)
  el('login').hidden = true
  el('panel').hidden = false
  clearTimeout(timer)
  timer = setTimeout(showLogin, data.remaining)
}
async function act(fn) {
  if (changing) return
  changing = true
  el('notice').textContent = ''
  el('retry').hidden = true
  for (const b of document.querySelectorAll('button')) b.disabled = true
  try {
    await fn()
  } catch (e) {
    el('notice').textContent = e instanceof TypeError ? '连接异常，请重新检查状态。' : e.message
    el('retry').hidden = false
  } finally {
    for (const b of document.querySelectorAll('button')) b.disabled = false
    changing = false
  }
}
form.onsubmit = (e) => {
  e.preventDefault()
  act(async () => {
    await api('/login', { 'X-TestDock-Login': el('owner-key').value.trim() })
    form.reset()
    channel?.postMessage('login')
    await refresh()
  })
}
el('logout').onclick = () =>
  act(async () => {
    await api('/logout', {})
    channel?.postMessage('login')
    showLogin()
  })
el('refresh').onclick = el('retry').onclick = () => act(refresh)
el('toggle').onclick = () => {
  el('action').textContent = paused ? '恢复公共 Mock？' : '暂停公共 Mock？'
  el('detail').textContent = paused
    ? '未过期且未单独暂停的公共地址将可以再次调用。'
    : '公共地址将停止对外调用。已接收的请求会继续完成。'
  dialog.showModal()
}
el('cancel').onclick = () => dialog.close()
el('apply').onclick = () =>
  act(async () => {
    dialog.close()
    await api('/public', { 'X-TestDock-Public': paused ? 'active' : 'paused' })
    await refresh()
  })
channel?.addEventListener('message', () => {
  dialog.close()
  act(refresh)
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) act(refresh)
})
act(refresh)
