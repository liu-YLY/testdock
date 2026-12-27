'use client'

import { writeClipboard } from '@/lib/clipboard'
import { readJson } from '@/lib/strict-json'
import { parse as parseYAML, stringify as jsonToYAML } from 'yaml'
import { useState, memo } from 'react'
import { Button } from '@/components/ui/button'
import { CodeEditor } from '@/components/ui/code-editor'
import { Copy, Check, ArrowLeftRight, Trash2, AlertCircle } from 'lucide-react'

function YamlJsonConverterInner({ initial, transfer }: any) {
  const [yamlInput, setYamlInput] = useState('')
  const [jsonInput, setJsonInput] = useState(initial)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<'yaml' | 'json' | ''>('')

  const convertYamlToJson = () => {
    if (!yamlInput.trim()) {
      setError('请输入 YAML 内容')
      return
    }

    try {
      const parsed = parseYAML(yamlInput, { intAsBigInt: true })
      const text = JSON.stringify(
        parsed,
        (_, value) => {
          if (typeof value === 'bigint') {
            if (!Number.isSafeInteger(Number(value)))
              throw new Error('整数超出安全范围，请在 YAML 中用引号保留标识符。')
            return Number(value)
          }
          if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('JSON 不支持无穷大或 NaN。')
          return value
        },
        2,
      )
      readJson(text)
      setJsonInput(text)
      setError('')
    } catch (e) {
      setError('YAML 解析失败：' + (e as Error).message)
    }
  }

  const convertJsonToYaml = () => {
    if (!jsonInput.trim()) {
      setError('请输入 JSON 内容')
      return
    }

    try {
      const parsed = readJson(jsonInput)
      setYamlInput(jsonToYAML(parsed))
      setError('')
    } catch (e) {
      setError('JSON 解析失败：' + (e as Error).message)
    }
  }

  const copyYaml = async () => {
    if (!(await writeClipboard(yamlInput))) return
    setCopied('yaml')
    setTimeout(() => setCopied(''), 2000)
  }

  const copyJson = async () => {
    if (!(await writeClipboard(jsonInput))) return
    setCopied('json')
    setTimeout(() => setCopied(''), 2000)
  }

  const clear = () => {
    setYamlInput('')
    setJsonInput('')
    setError('')
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {/* YAML */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">YAML</label>
            <Button variant="ghost" size="sm" onClick={copyYaml} disabled={!yamlInput}>
              {copied === 'yaml' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <CodeEditor
            value={yamlInput}
            onChange={setYamlInput}
            language="yaml"
            height="400px"
            placeholder="在此输入 YAML..."
          />
        </div>

        {/* JSON */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">JSON</label>
            <Button variant="ghost" size="sm" onClick={copyJson} disabled={!jsonInput}>
              {copied === 'json' ? <Check className="text-signal-ok" /> : <Copy />}
            </Button>
          </div>
          <CodeEditor
            value={jsonInput}
            onChange={setJsonInput}
            language="json"
            height="400px"
            placeholder="在此输入 JSON..."
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        <Button variant="accent" onClick={convertYamlToJson}>
          YAML → JSON
          <ArrowLeftRight />
        </Button>
        <Button variant="accent" onClick={convertJsonToYaml}>
          JSON → YAML
          <ArrowLeftRight />
        </Button>
        <Button variant="outline" disabled={!jsonInput.trim()} onClick={() => transfer('format', jsonInput)}>
          格式化 JSON
        </Button>
        <Button variant="ghost" size="sm" onClick={clear}>
          <Trash2 />
          清空
        </Button>
      </div>

      <div className="flex items-start gap-2 p-3 rounded-lg bg-accent/10 text-sm">
        <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-accent" />
        <span className="text-muted-foreground">转换会覆盖另一栏的内容。JSON 不保留 YAML 注释。</span>
      </div>
    </div>
  )
}

export const YamlJsonConverter = memo(YamlJsonConverterInner)
