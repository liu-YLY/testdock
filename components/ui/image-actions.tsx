import { SendMenu } from './send-menu'

type ImageTool = 'image-base64' | 'image-convert' | 'exif'
export type ImageProps = {
  active: boolean
  initial?: File
  mark: () => void
  transfer: (target: ImageTool, value: File, options: { sa: string }) => void
}
const titles: Record<ImageTool, string> = {
  'image-convert': '图片格式转换',
  'image-base64': '图片转 Base64',
  exif: '图片元数据',
}
export function ImageActions({
  source,
  file,
  converted,
  transfer,
}: {
  source: ImageTool
  file: File
  converted?: File | null
  transfer: ImageProps['transfer']
}) {
  const targets = (Object.keys(titles) as ImageTool[]).filter((id) => id !== source)
  const actions = (image: File, label: string) =>
    targets.map((id): [string, () => void] => [
      titles[id],
      () => transfer(id, image, { sa: titles[source] + ' · ' + label + ' · ' + image.name }),
    ])
  return (
    <div className="handoff-row">
      <small>{converted ? '转换结果 · ' + converted.name : '原图 · ' + file.name}</small>
      {converted && <SendMenu items={actions(file, '原图')} label="发送原图" />}
      <SendMenu items={actions(converted || file, converted ? '转换结果' : '原图')} />
    </div>
  )
}
