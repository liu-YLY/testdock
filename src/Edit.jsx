import { useRef, useState } from 'react'
import { openSearchPanel } from '@codemirror/search'
import { Undo2 } from 'lucide-react'
import { CodeEditor } from '@/components/ui/code-editor'
import { B, FileBtn, Copy, download } from './shared'

export default function Edit({
  footer,
  label,
  v,
  on,
  types,
  children,
  ph = '粘贴 JSON 或导入文件',
  extra,
  source,
  editorRef,
}) {
  const local = useRef()
  const view = editorRef || local
  const [previous, save] = useState(null)
  const [wrap, setWrap] = useState(!types)
  const replace = (text, origin) => {
    if (v) save({ v, source })
    on(text, origin)
  }
  return (
    <div className="editor box">
      <div className="bar">
        <b>{label}</b>
        <div className="row">
          {children}
          <FileBtn
            on={(text) => replace(text, '本地文件')}
            types={types}
            maxBytes={label === 'JSON Schema' ? 262144 : 2097152}
          />
          <B title={'清空' + label} c="icon" i="trash" disabled={!v} on={() => replace('')} />
        </div>
      </div>
      {source && (
        <div className="source" title={source}>
          {source}
        </div>
      )}
      <div className="editarea">
        <CodeEditor
          label={label}
          viewRef={view}
          language={types ? 'text' : 'json'}
          height="100%"
          wrap={wrap}
          value={v}
          placeholder={ph}
          onChange={(text) => {
            save(null)
            on(text)
          }}
        />
      </div>
      <div className="editfoot between">
        <div className="row">
          <B c="icon" i="search" title={'查找' + label} on={() => openSearchPanel(view.current)} />
          <Copy label={'复制' + label} v={v} />
          <B
            c="icon"
            i="download"
            title={'下载' + label}
            disabled={!v}
            on={() => download(v, label + (types ? (v.includes('\t') ? '.tsv' : '.csv') : '.json'))}
          />
          {previous && (
            <B
              c="flat"
              title={'撤销替换' + label}
              on={() => {
                on(previous.v, previous.source)
                save(null)
              }}
            >
              <Undo2 />
              撤销
            </B>
          )}
        </div>
        {!previous && extra}
        <label className="row">
          <input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} />
          自动换行
        </label>
      </div>
      {footer}
    </div>
  )
}
