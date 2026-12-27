import { Active } from './activity'
import { useContext } from 'react'
import { useState as use, useRef as ref, useEffect as effect } from 'react'
import data from 'features/data/fixtures.worker.ts?worker'
import json from 'features/json/json-compute.worker.ts?worker'
import csv from './csv-worker.js?worker'
import regex from './regex-worker.js?worker'
const engines = { data, json, csv, regex }
export default function useWorker(key, done) {
  const active = useContext(Active)
  const [progress, setProgress] = use(null)
  let current = ref(),
    [busy, setBusy] = use(false),
    [error, fail] = use('')
  function cancel() {
    if (current.current) {
      clearTimeout(current.current.timer)
      current.current.terminate()
      current.current = null
    }
    setProgress(null)
    setBusy(false)
    fail('')
  }
  effect(() => {
    if (!active && current.current) cancel()
  }, [active])
  effect(() => () => cancel(), [])
  function run(task) {
    cancel()
    setBusy(true)
    const w = (current.current = new engines[key]())
    w.timer = setTimeout(
      () => {
        cancel()
        fail('计算超时，请缩小输入范围。')
      },
      key === 'data' ? 15000 : 5000,
    )
    w.onerror = () => {
      if (current.current !== w) return
      cancel()
      fail('计算未完成，请检查浏览器是否允许本地 Worker。')
    }
    w.onmessage = ({ data }) => {
      if (current.current !== w) return
      if (data.kind === 'progress') return setProgress(data.progress)
      cancel()
      if (data.kind === 'error') fail(data.message)
      else done(data.result ?? data.metadata)
    }
    w.postMessage(task)
  }
  return { progress, run, busy, cancel, error }
}
