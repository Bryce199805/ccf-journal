import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useState, useContext } from 'react'
import { useUpdateFavoriteTags } from '@/hooks/use-favorites'
import { Button } from '@/components/ui/button'
import { RequestError } from '@/components/shared/RequestError'
import { Check, Tag as TagIcon } from 'lucide-react'
import { TagBadge } from '@/components/tags/TagBadge'
import { useTags, OpenTagManager } from '@/hooks/use-tags'
import { useLocale } from '@/lib/locale-context'
import type { Tag, EntryListItem } from '@/api/types'

export function TagPicker({ entry, deviceId, className = '' }: { entry: EntryListItem; deviceId: string; className?: string }) {
  const { locale, t } = useLocale()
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
        <button data-active={selectedTags.length > 0 || undefined} onClick={e => e.stopPropagation()} className={`inline-flex size-11 sm:size-9 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground ${className}`} aria-label={t('tag.aria')} title={selectedTags.join(locale === 'en' ? ', ' : '、') || t('tag.manageTitle')}>
          <TagIcon className={selectedTags.length ? 'size-4 text-primary' : 'size-4'} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 max-w-[calc(100vw-2rem)] p-3" align="end" onClick={e => e.stopPropagation()}>
        <div className="text-xs font-medium text-muted-foreground mb-1.5">{t('tag.selectTitle')}</div>
        {!entry.is_favorite ? <p className="py-2 text-sm text-muted-foreground">{t('tag.favoriteFirst')}</p> : isError ? <RequestError onRetry={() => void refetch()} /> : isLoading ? <p role="status" className="py-2 text-sm">{t('tag.loading')}</p> : tags && tags.length > 0 ? (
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
          <div className="text-xs text-muted-foreground py-2 text-center">{t('tag.empty')}</div>
        )}
        {pending && <p role="status" className="py-2 text-xs text-muted-foreground">{t('tag.saving')}</p>}
        {error && <p role="alert" className="py-2 text-xs text-destructive">{t('tag.saveFailed')}</p>}
        <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => { setOpen(false); manageTags() }}>{t('tag.manageAction')}</Button>
      </PopoverContent>
    </Popover>
  )
}
