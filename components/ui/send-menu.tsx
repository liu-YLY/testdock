import { useId, useRef } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'

type Action = [label: string, run: () => void]
export function SendMenu({ items, label = '发送到' }: { items: Action[]; label?: string }) {
  const id = useId()
  const popup = useRef<HTMLDivElement>(null)
  if (!items.length) return null
  return (
    <>
      <button
        type="button"
        className="send-trigger dest"
        aria-controls={id}
        popoverTarget={id}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const panel = popup.current!
          const below = innerHeight - rect.bottom
          const above = rect.top > below && below < items.length * 40 + 20
          Object.assign(panel.style, {
            left: Math.max(8, Math.min(innerWidth - 232, rect.right - 224)) + 'px',
            top: above ? 'auto' : rect.bottom + 5 + 'px',
            bottom: above ? innerHeight - rect.top + 5 + 'px' : 'auto',
            maxHeight: Math.max(80, (above ? rect.top : below) - 16) + 'px',
          })
        }}
      >
        {label}
        <ChevronDown size={14} />
      </button>
      <div id={id} className="send-options" ref={popup} popover="auto">
        {items.map(([name, run]) => (
          <button
            type="button"
            key={name}
            onClick={() => {
              popup.current!.hidePopover()
              run()
            }}
          >
            {name}
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
    </>
  )
}
