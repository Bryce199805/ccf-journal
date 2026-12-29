import { useContext, useState, useRef, useEffect } from 'react'
import { NoteScope, noteKey, readDraft, writeDraft } from '@/lib/note-drafts'
import type { EntryListItem } from '@/api/types'
import { useUpsertNote } from '@/hooks/use-notes'
import { Check, X, Loader2 } from 'lucide-react'

interface NoteEditorProps {
  entry: EntryListItem
  deviceId: string
  onDone?: () => void
}

export function NoteEditor({ entry, deviceId, onDone }: NoteEditorProps) {
  const key = noteKey(useContext(NoteScope), entry)
  const latest = entry.note || ''
  const [restored] = useState(() => readDraft(key))
  const [base, setBase] = useState(restored?.base ?? latest)
  const [content, setContent] = useState(restored?.content ?? latest)
  const [temporary, setTemporary] = useState(false)
  const conflict = base !== latest && content.trim() !== latest
  const edit = (text: string, original = base) => {
    setContent(text)
    setBase(original)
    setTemporary(!writeDraft(key, text === latest ? null : { base: original, content: text }))
  }
  const discard = () => {
    writeDraft(key, null)
    onDone?.()
  }
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const saving = useRef(false)
  const upsert = useUpsertNote(deviceId)

  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => {
    const input = inputRef.current
    if (input) {
      input.style.height = 'auto'
      input.style.height = `${Math.min(input.scrollHeight, 240)}px`
    }
  }, [content])

  const handleSave = () => {
    if (saving.current || conflict) return
    saving.current = true
    upsert.mutate({ entryId: entry.id, key, draft: { base, content } }, {
      onSuccess: () => onDone?.(),
      onSettled: () => { saving.current = false },
    })
  }

  return (
    <div className="mt-1.5 space-y-2" onClick={e => e.stopPropagation()}>
      <textarea
        ref={inputRef}
        aria-label="备注内容"
        value={content}
        disabled={upsert.isPending}
        onChange={e => edit(e.target.value)}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); handleSave() }
          if (e.key === 'Escape') { e.stopPropagation(); if (!saving.current) onDone?.() }
        }}
        placeholder="记录研究方向、投稿计划等…"
        className="min-h-20 w-full resize-y rounded-md border bg-muted/30 px-3 py-2 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary sm:text-sm"
        maxLength={200}
      />
      {conflict ? <div role="alert" className="space-y-1 text-left text-sm text-foreground">
        <p>这条备注已有更新。上方是你的草稿，当前已保存的内容如下。</p>
        <p className="whitespace-pre-wrap rounded bg-muted p-2 [overflow-wrap:anywhere]">{latest || '（已清空）'}</p>
        <button className="min-h-10 text-primary underline" onClick={() => { edit(content, latest); upsert.reset() }}>继续编辑草稿</button>
        <button className="ml-3 min-h-10 underline" onClick={discard}>采用已保存内容</button>
      </div> : temporary ? <p className="text-xs text-muted-foreground">浏览器无法暂存，刷新前请保存。</p>
        : restored && content !== latest && <p className="text-xs text-muted-foreground">已恢复本标签页的草稿，尚未保存。</p>}
      {!conflict && upsert.isError && <p role="alert" className="text-sm text-destructive">保存失败，内容已保留，请重试。</p>}
      <div className="flex items-center gap-2">
        <span className="mr-auto text-xs tabular-nums text-muted-foreground">{content.length}/200</span>
        <button aria-label="取消编辑备注" onClick={discard} disabled={upsert.isPending} className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-md px-3 text-sm hover:bg-muted disabled:opacity-50"><X className="h-4 w-4" />取消</button>
        <button aria-label="保存备注" onClick={handleSave} disabled={upsert.isPending || conflict} className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50">
          {upsert.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{upsert.isPending ? '保存中' : '保存'}
        </button>
      </div>
    </div>
  )
}
