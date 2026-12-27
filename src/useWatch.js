import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Active } from './activity'

const interval = 15000
// One holder per origin and endpoint. Never enqueue a background tab to take over later.
export function useWatch(id, enabled, read, busy) {
  const active = useContext(Active)
  const current = useRef(null)
  const [minutes, setMinutes] = useState('1')
  const [state, show] = useState({ kind: 'idle' })
  const [reading, setReading] = useState(false)
  function finish(note = '', pause = false) {
    const job = current.current
    current.current = null
    if (job) {
      clearInterval(job.timer)
      job.controller?.abort()
      job.release?.()
    }
    setReading(false)
    if (pause && job?.left > 0)
      show({
        kind: 'paused',
        left: job.left,
        note,
        delay: Math.max(0, job.next - job.last),
        failures: job.failures,
      })
    else show({ kind: 'idle', note })
  }
  const tick = useEffectEvent(async (job) => {
    if (current.current !== job) return
    const now = Date.now()
    if (!active || document.hidden || now - job.last > 5000 || now < job.last) {
      finish('页面离开或设备休眠，需手动恢复', true)
      return
    }
    job.left -= now - job.last
    job.last = now
    if (job.left <= 0) return finish('监听已结束')
    show({ kind: 'running', left: job.left, failures: job.failures })
    if (now < job.next || job.controller || busy) return
    job.next = now + interval
    const controller = new AbortController()
    job.controller = controller
    setReading(true)
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      await read(controller.signal)
      job.failures = 0
    } catch (e) {
      if (current.current !== job) return
      if (e.status && (e.status < 500 || e.status === 503)) return finish(e.message + ' 监听已停止。')
      if (++job.failures >= 3) return finish('连续 3 次查询失败，监听已停止。请检查连接后手动刷新。')
    } finally {
      clearTimeout(timeout)
      job.controller = null
      if (current.current === job) setReading(false)
    }
  })
  function start() {
    if (!active || document.hidden || !enabled || current.current) return
    const resumed = state.kind === 'paused'
    const job = { left: resumed ? state.left : Number(minutes) * 60000, failures: resumed ? state.failures : 0 }
    current.current = job
    show({ kind: 'starting' })
    navigator.locks
      .request('testdock:watch:' + id, { ifAvailable: true }, async (lock) => {
        if (current.current !== job) return
        if (!lock) return finish('另一个标签页正在监听此地址，可在此手动刷新。')
        job.last = Date.now()
        job.next = job.last + (resumed ? state.delay : 0)
        await new Promise((resolve) => {
          job.release = resolve
          job.timer = setInterval(() => tick(job), 1000)
          tick(job)
        })
      })
      .catch(() => {
        if (current.current === job) finish('无法取得标签页锁，请手动刷新。')
      })
  }
  useEffect(() => {
    if (!active && current.current) finish('切换工具后已暂停，需手动恢复', true)
  }, [active])
  useEffect(() => {
    return () => finish()
  }, [id, enabled])
  useEffect(() => {
    const pause = () => {
      if (current.current) finish('切到后台后已暂停，需手动恢复', true)
    }
    const visibility = () => {
      if (document.hidden) pause()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', pause)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', pause)
    }
  }, [])
  return {
    ...state,
    reading,
    minutes,
    setMinutes,
    start,
    stop: () => finish(),
    pause: () => finish('监听已暂停', true),
    supported: !!navigator.locks,
    enabled,
  }
}
