import { useMemo } from 'react'
import { parseStrictJson } from '@/qa/packages/json-engine/parse'
import { SendMenu } from './send-menu'

type Transfer = (target: string, value: string, options?: { side: number }) => void
export function DecodedActions({ text, transfer }: { text: string; transfer: Transfer }) {
  const valid = useMemo(() => parseStrictJson(text).ok, [text])
  const items: [string, () => void][] = [
    ['文本对比 · 原始文件', () => transfer('textdiff', text, { side: 0 })],
    ['文本对比 · 修改后文件', () => transfer('textdiff', text, { side: 1 })],
  ]
  if (valid) items.unshift(['用 JSON 格式化打开', () => transfer('format', text)])
  return <SendMenu items={items} />
}
