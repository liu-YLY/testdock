import { useRef, useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'

// Keep at most one file read per tool. A replaced or cancelled read must not
// update an editor, including when image decoding finishes after navigation.
export function useFile(active: boolean) {
  const current = useRef<FileReader | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  function cancel() {
    current.current?.abort()
    current.current = null
    setProgress(null)
  }
  useEffect(() => () => cancel(), [active])
  function read(
    file: File,
    kind: 'image' | 'buffer',
    accept: (data: string | ArrayBuffer, image?: HTMLImageElement) => void,
  ) {
    cancel()
    setError('')
    const limit = kind === 'image' ? 10 : 16
    if (file.size > limit * 1024 * 1024) {
      setError('文件超过 ' + limit + ' MiB，请先缩小文件。')
      return
    }
    if (kind === 'image' && !file.type.startsWith('image/')) {
      setError('请选择图片文件。')
      return
    }
    const job = (current.current = new FileReader())
    const fail = (message: string) => {
      if (job !== current.current) return
      setError(message)
      cancel()
    }
    const finish = (img?: HTMLImageElement) => {
      if (job !== current.current) return
      accept(job.result!, img)
      cancel()
    }
    job.onprogress = (e) => {
      if (e.lengthComputable && e.total) setProgress(Math.round((e.loaded * 100) / e.total))
    }
    job.onerror = () => fail('读取失败，请重新选择文件。')
    job.onload = () => {
      if (kind === 'buffer') return finish()
      const image = new Image()
      image.onerror = () => fail('无法识别图片，请检查文件格式。')
      image.onload = () => {
        if (image.naturalWidth * image.naturalHeight > 24000000)
          return fail('图片超过 2400 万像素，请先降低分辨率。')
        finish(image)
      }
      image.src = String(job.result)
    }
    setProgress(0)
    if (kind === 'buffer') job.readAsArrayBuffer(file)
    else job.readAsDataURL(file)
  }
  const status = error ? (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : progress !== null ? (
    <div role="status" className="flex items-center gap-2">
      读取中 <progress value={progress} max={100} />
      <Button variant="ghost" onClick={cancel}>
        取消
      </Button>
    </div>
  ) : null
  return { read, cancel, status }
}
