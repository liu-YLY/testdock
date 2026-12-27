'use client'

import { writeClipboard } from '@/lib/clipboard'
import { Chunk } from '@codemirror/merge'
import { Text } from '@codemirror/state'
import { useEffect, useState, useMemo, memo } from 'react'
import { DiffEditor } from '@/components/ui/diff-editor'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Copy, RotateCcw, ArrowLeftRight, FileText, Check, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const languages = [
  { value: 'plaintext', label: '纯文本' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'json', label: 'JSON' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'sql', label: 'SQL' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'xml', label: 'XML' },
  { value: 'yaml', label: 'YAML' },
  { value: 'shell', label: 'Shell' },
]

const examples = {
  original: `function greet(name) {
  console.log("Hello, " + name);
  return true;
}

const users = ["Alice", "Bob"];
users.forEach(user => greet(user));`,
  modified: `function greet(name: string): boolean {
  console.log(\`Hello, \${name}!\`);
  return true;
}

const users: string[] = ["Alice", "Bob", "Charlie"];
users.forEach(user => greet(user));

// Added new function
function farewell(name: string) {
  console.log(\`Goodbye, \${name}!\`);
}`,
}

function FileDiffInner({ incoming, mark }: { incoming?: { side: number; a: string }; mark: () => void }) {
  const [mounted, setMounted] = useState(false)
  const [original, setOriginal] = useState(incoming ? '' : examples.original)
  const [modified, setModified] = useState(incoming ? '' : examples.modified)
  const [language, setLanguage] = useState(incoming ? 'plaintext' : 'javascript')
  const [renderSideBySide, setRenderSideBySide] = useState(true)
  const [copied, setCopied] = useState<'original' | 'modified' | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (incoming) (incoming.side ? setModified : setOriginal)(incoming.a)
  }, [incoming])
  const handleSwap = () => {
    mark()
    const temp = original
    setOriginal(modified)
    setModified(temp)
  }

  const handleCopy = async (type: 'original' | 'modified') => {
    const text = type === 'original' ? original : modified
    if (!(await writeClipboard(text))) return
    setCopied(type)
    setTimeout(() => setCopied(null), 2000)
  }

  const handleClear = (type: 'original' | 'modified') => {
    if (type === 'original') {
      setOriginal('')
    } else {
      setModified('')
    }
  }

  const handleReset = () => {
    mark()
    setOriginal(examples.original)
    setModified(examples.modified)
  }

  const stats = useMemo(() => {
    const lines = (s: string) => (s ? s.split(/\r\n?|\n/) : [])
    const a = lines(original),
      b = lines(modified)
    // A final empty line gives the last row the same delimiter as the others.
    const before = Text.of([...a, '']),
      after = Text.of([...b, ''])
    let added = 0,
      removed = 0
    for (const c of Chunk.build(before, after)) {
      if (c.toA > c.fromA) removed += before.lineAt(c.endA).number - before.lineAt(c.fromA).number + 1
      if (c.toB > c.fromB) added += after.lineAt(c.endB).number - after.lineAt(c.fromB).number + 1
    }
    return { added, removed, total: b.length }
  }, [original, modified])

  if (!mounted) {
    return (
      <div className="space-y-4">
        <div className="h-10 bg-secondary rounded-lg animate-pulse" />
        <div className="h-[500px] bg-secondary rounded-lg animate-pulse" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground">语言:</Label>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger className="w-32 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languages.map((lang) => (
                <SelectItem key={lang.value} value={lang.value}>
                  {lang.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Label>视图:</Label>
          <SegmentedControl<'side' | 'inline'>
            ariaLabel="视图模式"
            value={renderSideBySide ? 'side' : 'inline'}
            onValueChange={(v) => setRenderSideBySide(v === 'side')}
            items={[
              { value: 'side', label: '并排' },
              { value: 'inline', label: '内联' },
            ]}
          />
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleSwap}>
            <ArrowLeftRight />
            交换
          </Button>
          <Button variant="ghost" size="sm" onClick={handleReset}>
            <RotateCcw />
            重置
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm">
        <div className="flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">共 {stats.total} 行</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm bg-green-500/20 border border-green-500" />
          <span className="text-signal-ok">+{stats.added} 新增</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm bg-red-500/20 border border-red-500" />
          <span className="text-red-600 dark:text-red-400">-{stats.removed} 删除</span>
        </div>
      </div>

      {renderSideBySide && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">原始文件</span>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => handleClear('original')}>
                  <Trash2 />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleCopy('original')}>
                  {copied === 'original' ? <Check className="text-signal-ok" /> : <Copy />}
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">修改后文件</span>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => handleClear('modified')}>
                  <Trash2 />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleCopy('modified')}>
                  {copied === 'modified' ? <Check className="text-signal-ok" /> : <Copy />}
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
      <DiffEditor
        height="500px"
        language={language as 'json' | 'javascript' | 'typescript' | 'yaml' | 'text'}
        original={original}
        modified={modified}
        onOriginalChange={(v) => {
          mark()
          setOriginal(v)
        }}
        onModifiedChange={(v) => {
          mark()
          setModified(v)
        }}
        renderSideBySide={renderSideBySide}
      />

      {/* Tips */}
      <div className="text-xs text-muted-foreground space-y-1">
        <p>
          {renderSideBySide ? '左侧为原始文件，右侧为修改后文件。' : '内联为只读预览，请切回并排编辑两份文本。'}
        </p>
        <p>* 绿色背景表示新增内容，红色背景表示删除内容</p>
      </div>
    </div>
  )
}

export const FileDiff = memo(FileDiffInner)
