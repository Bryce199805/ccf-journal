import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useState, useContext } from 'react'
import { useUpdateFavoriteTags } from '@/hooks/use-favorites'
import { Button } from '@/components/ui/button'
import { RequestError } from '@/components/shared/RequestError'
import { Check, Tag as TagIcon } from 'lucide-react'
import { TagBadge } from '@/components/tags/TagBadge'
import { useTags, OpenTagManager } from '@/hooks/use-tags'
import type { Tag, EntryListItem } from '@/api/types'

export function TagPicker({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const [open, setOpen] = useState(false)
  const manageTags = useContext(OpenTagManager)
  const { data: tags, isLoading, isError, refetch } = useTags(deviceId, open && entry.is_favorite)
  const { mutate, isPending: pending, isError: error } = useUpdateFavoriteTags(deviceId)
  const selectedTags = entry.tags ?? []

  const toggleTag = (name: string) => {
    const tags = selectedTags.includes(name)
      ? selectedTags.filter(t => t !== name)
      : [...selectedTags, name]
    mutate({ entryId: entry.id, tags })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button onClick={e => e.stopPropagation()} className="inline-flex size-11 sm:size-9 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground" aria-label="标签" title={selectedTags.join('、') || '管理标签'}>
          <TagIcon className={selectedTags.length ? 'size-4 text-primary' : 'size-4'} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 max-w-[calc(100vw-2rem)] p-3" align="end" onClick={e => e.stopPropagation()}>
        <div className="text-xs font-medium text-muted-foreground mb-1.5">选择标签</div>
        {!entry.is_favorite ? <p className="py-2 text-sm text-muted-foreground">请先收藏此期刊，再添加标签。</p> : isError ? <RequestError onRetry={() => void refetch()} /> : isLoading ? <p role="status" className="py-2 text-sm">正在加载标签…</p> : tags && tags.length > 0 ? (
          <div className="max-h-60 space-y-0.5 overflow-y-auto">
            {tags.map((tag: Tag) => (
              <button
                key={tag.name}
                disabled={pending}
                aria-pressed={selectedTags.includes(tag.name)}
                className="flex items-center gap-2 min-h-10 w-full px-2 py-1.5 disabled:opacity-50 rounded text-xs hover:bg-muted transition-colors"
                onClick={() => toggleTag(tag.name)}
              >
                <span className="w-4 h-4 flex items-center justify-center">
                  {selectedTags.includes(tag.name) && <Check className="h-3 w-3" />}
                </span>
                <TagBadge name={tag.name} color={tag.color} />
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs text-muted-foreground py-2 text-center">暂无标签</div>
        )}
        {pending && <p role="status" className="py-2 text-xs text-muted-foreground">正在保存…</p>}
        {error && <p role="alert" className="py-2 text-xs text-destructive">标签保存失败，请重新选择。</p>}
        <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => { setOpen(false); manageTags() }}>新建 / 管理标签</Button>
      </PopoverContent>
    </Popover>
  )
}
