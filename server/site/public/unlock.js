const form = document.querySelector('form')
const input = document.querySelector('input')
const button = document.querySelector('button')
const alertText = document.querySelector('[role=alert]')
form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const key = input.value.trim()
  button.disabled = true
  alertText.textContent = ''
  try {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('access:' + key))
    const prefix = Array.from(new Uint8Array(hash).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    )
    if (!/^[a-f0-9]{32}$/.test(key)) return invalid()
    const res = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'X-TestDock-Gate': prefix, 'X-TestDock-Login': key },
      cache: 'no-store',
      redirect: 'error',
    })
    if (res.status === 204) {
      input.value = ''
      location.replace('/' + location.hash)
      return
    }
    if (res.status === 403) return invalid()
    alertText.textContent = '验证服务暂不可用，请稍后重试。'
  } catch {
    alertText.textContent = '连接失败，请检查网络后重试。'
  } finally {
    button.disabled = false
  }
})
function invalid() {
  alertText.textContent = '口令无效，请检查后重试。'
  input.select()
}
