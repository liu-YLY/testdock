'use client'

import { writeClipboard } from '@/lib/clipboard'
import { useEffect, useState, memo } from 'react'
import { readJson } from '@/lib/strict-json'
import { xmlLanguage } from '@codemirror/lang-xml'
import { XMLParser, XMLBuilder, XMLValidator } from 'fast-xml-parser'
import { Button } from '@/components/ui/button'
import { CodeEditor } from '@/components/ui/code-editor'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Copy, Check, Wand2, Minimize2, Trash2, ArrowLeftRight } from 'lucide-react'

type Mode = 'format' | 'xml2json' | 'json2xml'

const modes: { id: Mode; name: string }[] = [
  { id: 'format', name: '格式化' },
  { id: 'xml2json', name: 'XML → JSON' },
  { id: 'json2xml', name: 'JSON → XML' },
]

function validateXml(text: string) {
  const check = XMLValidator.validate(text)
  if (check !== true) throw Error('第 ' + check.err.line + ' 行 · ' + check.err.msg)
}

function formatXml(xml: string) {
  const tree = xmlLanguage.parser.parse(xml)
  type Node = typeof tree.topNode
  const source = (node: Node) => xml.slice(node.from, node.to)
  // Only indent structural elements. Avoid inserting whitespace inside
  // mixed content, CDATA, or explicitly preserved text.
  function render(node: Node, depth: number): string {
    if (node.name !== 'Element' && node.name !== 'Document') return source(node)
    const children: Node[] = []
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.name === 'Text' && !source(child).trim()) continue
      if (child.name === 'OpenTag' && /xml:space\s*=\s*['"]preserve['"]/.test(source(child)))
        return source(node)
      if (['Text', 'Cdata', 'EntityReference', 'CharacterReference'].includes(child.name)) return source(node)
      children.push(child)
    }
    if (!children.some((x) => x.name === 'Element')) return source(node)
    const indent = '  '.repeat(depth)
    return children
      .map((child) => {
        if (node.name === 'Document') return render(child, 0)
        if (child.name === 'OpenTag') return source(child)
        if (child.name === 'CloseTag') return indent + source(child)
        return indent + '  ' + render(child, depth + 1)
      })
      .join('\n')
  }
  return render(tree.topNode, 0)
}

function XmlFormatterInner() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [mode, setMode] = useState<Mode>('format')

  const inputLang = mode === 'json2xml' ? 'json' : 'xml'
  const outputLang = mode === 'xml2json' ? 'json' : 'xml'

  useEffect(() => {
    setOutput('')
    setError('')
    setCopied(false)
  }, [input, mode])

  const process = () => {
    if (!input.trim()) {
      setError('请输入内容')
      return
    }
    try {
      if (mode !== 'json2xml') validateXml(input)
      if (mode === 'format') {
        setOutput(formatXml(input.trim()))
      } else if (mode === 'xml2json') {
        const parser = new XMLParser({
          ignoreAttributes: false,
          attributeNamePrefix: '@_',
          parseAttributeValue: false,
          parseTagValue: false,
          trimValues: false,
        })
        const obj = parser.parse(input)
        setOutput(JSON.stringify(obj, null, 2))
      } else {
        const obj = readJson(input)
        const builder = new XMLBuilder({
          ignoreAttributes: false,
          attributeNamePrefix: '@_',
          format: true,
          indentBy: '  ',
        })
        const xml = builder.build(obj)
        validateXml(xml)
        setOutput(xml)
      }
      setError('')
    } catch (e) {
      setError('处理失败：' + (e as Error).message)
      setOutput('')
    }
  }

  const copyOutput = async () => {
    if (!output) return
    if (!(await writeClipboard(output))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const swap = () => {
    if (mode === 'xml2json') setMode('json2xml')
    else if (mode === 'json2xml') setMode('xml2json')
    setInput(output)
    setOutput('')
    setError('')
  }

  const clearAll = () => {
    setInput('')
    setOutput('')
    setError('')
  }

  return (
    <div className="space-y-6">
      <SegmentedControl<Mode>
        ariaLabel="处理模式"
        value={mode}
        onValueChange={(v) => {
          setMode(v)
          setOutput('')
          setError('')
        }}
        items={modes.map((m) => ({ value: m.id, label: m.name }))}
      />

      {mode === 'xml2json' && (
        <p className="text-xs text-muted-foreground">属性与文本保留为字符串，避免丢失前导零和长编号。</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">
              输入{mode === 'json2xml' ? ' JSON' : ' XML'}
            </label>
            <span className="text-xs font-medium text-muted-foreground/80 bg-muted/50 px-2 py-0.5 rounded-md">
              {input.length} 字符
            </span>
          </div>
          <CodeEditor
            value={input}
            onChange={setInput}
            language={inputLang}
            height="480px"
            placeholder={mode === 'json2xml' ? '请输入 JSON...' : '请输入 XML...'}
          />
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <label className="text-xs font-medium tracking-wide text-muted-foreground">输出结果</label>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground/80 bg-muted/50 px-2 py-0.5 rounded-md">
                {output.length} 字符
              </span>
              {output && (
                <Button variant="ghost" size="sm" onClick={copyOutput}>
                  {copied ? (
                    <>
                      <Check className="text-signal-ok" />
                      <span className="text-xs font-medium text-signal-ok">已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy />
                      <span className="text-xs font-medium">复制</span>
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
          <CodeEditor value={output} readOnly language={outputLang} height="480px" />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/30">
          <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
          <span className="text-sm font-medium text-destructive">{error}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-3 pt-2">
        <Button variant="accent" onClick={process}>
          <Wand2 />
          {mode === 'format' ? '格式化' : '转换'}
        </Button>
        {mode !== 'format' && output && (
          <Button variant="outline" onClick={swap}>
            <ArrowLeftRight />
            反向转换
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={clearAll}>
          <Trash2 />
          清空
        </Button>
      </div>
    </div>
  )
}

export const XmlFormatter = memo(XmlFormatterInner)
