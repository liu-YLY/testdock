import React, { useEffect, useRef, useState } from 'react'

export function expiredResponse(res) {
  if (import.meta.env.MODE !== 'restricted') return false
  if (
    res.status !== 401 &&
    !(res.status === 403 && !res.headers.get('Content-Type')?.includes('application/json'))
  )
    return false
  window.dispatchEvent(new Event('testdock-expired'))
  return true
}

const channel =
  import.meta.env.MODE === 'restricted' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('testdock-session')
    : null

export async function logout() {
  const res = await fetch('/auth/logout', { method: 'POST', redirect: 'error' })
  if (!res.ok) throw Error('logout failed')
  channel?.postMessage('logout')
  location.replace('/unlock')
}

export function SiteSession({ locked, setLocked, setOwner }) {
  const dialog = useRef(null)
  const retry = useRef(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let deadline = 0,
      timer,
      generation = 0
    const lock = () => {
      generation++
      clearTimeout(timer)
      setNotice('')
      setLocked(true)
    }
    async function check() {
      const attempt = ++generation
      try {
        const res = await fetch('/auth/session', { cache: 'no-store', redirect: 'error' })
        const { remaining, owner } = res.ok ? await res.json() : {}
        if (attempt !== generation) return
        if (!remaining) {
          lock()
          setNotice(res.status >= 500 ? '验证服务暂不可用，请稍后重试。' : '请完成验证，再回到这个标签页。')
          return
        }
        clearTimeout(timer)
        setOwner(!!owner)
        deadline = Date.now() + remaining
        timer = setTimeout(lock, remaining)
        setNotice('')
        setLocked(false)
      } catch {
        if (attempt !== generation) return
        lock()
        setNotice('无法连接验证服务，请检查网络。已保留本页草稿。')
      }
    }
    const onMessage = ({ data }) => {
      if (data === 'logout') location.replace('/unlock')
      if (data === 'login') check()
    }
    const visibility = () => {
      if (!document.hidden && deadline && Date.now() >= deadline) lock()
    }
    const restored = (event) => {
      if (event.persisted) check()
    }
    retry.current = check
    window.addEventListener('testdock-expired', lock)
    window.addEventListener('pageshow', restored)
    document.addEventListener('visibilitychange', visibility)
    channel?.addEventListener('message', onMessage)
    check()
    return () => {
      generation++
      clearTimeout(timer)
      window.removeEventListener('testdock-expired', lock)
      window.removeEventListener('pageshow', restored)
      document.removeEventListener('visibilitychange', visibility)
      channel?.removeEventListener('message', onMessage)
    }
  }, [setLocked, setOwner])
  useEffect(() => {
    if (locked) dialog.current.showModal()
    else dialog.current.close()
  }, [locked])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="td-session-title"
      className="td-session"
      onCancel={(e) => e.preventDefault()}
    >
      <h2 id="td-session-title">请重新验证访问权限</h2>
      <p>当前工具和草稿保留在此标签页。请勿刷新或关闭。验证后即可继续，刚才的操作不会自动重发。</p>
      <a href="/unlock" target="_blank" rel="noopener noreferrer">
        在新标签页验证
      </a>
      <button type="button" onClick={() => retry.current()}>
        已验证，重新检查
      </button>
      {notice && <p role="status">{notice}</p>}
    </dialog>
  )
}
