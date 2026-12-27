import { useState } from 'react'
import { ArrowUpDown, Download, Trash2, Undo2 } from 'lucide-react'
import { Button } from './button'
type Mode = 'encode' | 'decode'
type Props = { input: string; output: string; mode: Mode; replace: (value: string, mode: Mode) => void }
export function EncodingActions({ input, output, mode, replace }: Props) {
  const [undo, save] = useState<{ input: string; mode: Mode } | null>(null)
  const change = (value: string, next: Mode) => {
    save({ input, mode })
    replace(value, next)
  }
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => change(output, mode === 'encode' ? 'decode' : 'encode')}
        disabled={!output}
      >
        <ArrowUpDown />
        交换
      </Button>
      {output && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const link = document.createElement('a')
            link.href = URL.createObjectURL(new Blob([output], { type: 'text/plain;charset=utf-8' }))
            link.download = 'result.txt'
            link.click()
            setTimeout(() => URL.revokeObjectURL(link.href), 1000)
          }}
        >
          <Download />
          下载
        </Button>
      )}
      {undo && !input ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            replace(undo.input, undo.mode)
            save(null)
          }}
        >
          <Undo2 />
          撤销清空
        </Button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => change('', mode)} disabled={!input && !output}>
          <Trash2 />
          清空
        </Button>
      )}
    </>
  )
}
