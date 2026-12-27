// Keep the exact Bitwarden URL while retaining a hash-only tool destination in memory.
const destination = /^#[a-z0-9-]{1,64}$/.test(location.hash) ? location.hash : ''
if (location.search || location.hash) history.replaceState(null, '', '/unlock')
if (destination)
  document.querySelector('main > p').textContent = '验证后会回到刚才的工具。每次登录有效期为 8 小时。'
const form = document.querySelector('form')
const input = document.querySelector('input')
const button = document.querySelector('button')
const alertText = document.querySelector('[role=alert]')
form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const key = input.value.trim()
  if (!/^[a-f0-9]{32}$/.test(key)) return invalid()
  button.disabled = true
  button.textContent = '正在验证…'
  alertText.textContent = ''
  try {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('access:' + key))
    const prefix = Array.from(new Uint8Array(hash).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    )
    const res = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'X-TestDock-Gate': prefix, 'X-TestDock-Login': key },
      cache: 'no-store',
      redirect: 'error',
    })
    if (res.status === 204) {
      input.value = ''
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('testdock-session')
        channel.postMessage('login')
        channel.close()
      }
      location.replace('/' + destination)
      return
    }
    if (res.status === 403) return invalid()
    if (res.status === 429) {
      alertText.textContent = '验证次数较多，请等待一分钟再试。'
      return
    }
    alertText.textContent = '验证服务暂不可用，请稍后重试。'
  } catch {
    alertText.textContent = '连接失败，请检查网络后重试。'
  } finally {
    button.disabled = false
    button.textContent = '进入工具箱 →'
  }
})
function invalid() {
  alertText.textContent = '口令无效，请检查后重试。'
  input.select()
}
