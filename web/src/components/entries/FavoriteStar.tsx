import { useState } from 'react'
import { Star, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToggleFavorite } from '@/hooks/use-favorites'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { useLocale } from '@/lib/locale-context'
import type { EntryListItem } from '@/api/types'

interface FavoriteStarProps {
  entry: EntryListItem
  deviceId: string
  className?: string
}

export function FavoriteStar({ entry, deviceId, className }: FavoriteStarProps) {
  const { locale, t } = useLocale()
  const { toggle, isPending: pending, isError, conflict } = useToggleFavorite(deviceId)
  const [confirmTags, setConfirmTags] = useState<string[] | null>(null)
  const isFavorite = entry.is_favorite
  const tags = entry.tags ?? []
  return (
    <span className="relative inline-flex shrink-0" onClick={event => event.stopPropagation()}>
      <button
        disabled={pending}
        aria-busy={pending}
        aria-pressed={isFavorite}
        onClick={() => {
          if (isFavorite && tags.length) setConfirmTags(tags)
          else toggle(entry.id, isFavorite, [])
        }}
        className={cn(
          'disabled:opacity-50 disabled:cursor-wait cursor-pointer transition-[color,background-color,transform] duration-150 ease-out hover:scale-110 inline-flex items-center justify-center p-2 -m-2 rounded-md hover:bg-muted/60 active:scale-95',
          isFavorite ? 'text-amber-600 dark:text-amber-300' : 'text-muted-foreground hover:text-foreground',
          className
        )}
        aria-label={isFavorite ? t('common.unfavorite') : t('common.favorite')}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Star className="h-5 w-5" fill={isFavorite ? 'currentColor' : 'none'} />}
      </button>
      {isError && <span role="alert" className="absolute right-0 top-full z-10 mt-2 w-40 whitespace-normal rounded-md border bg-popover p-2 text-xs text-destructive shadow-md">
        {conflict ? t('favorite.conflictError') : t('favorite.error')}
      </span>}
      {confirmTags && <Dialog open onOpenChange={open => { if (!open) setConfirmTags(null) }}>
        <DialogContent className="whitespace-normal text-left text-foreground [overflow-wrap:anywhere]">
          <DialogTitle>{t('favorite.confirmTitle')}</DialogTitle>
          <DialogDescription>
            {t('favorite.confirmDesc', {
              title: entry.ccf_full || entry.name || entry.ccf_abbr,
              tags: confirmTags.join(locale === 'en' ? ', ' : '、'),
            })}
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmTags(null)}>{t('favorite.keep')}</Button>
            <Button variant="destructive" onClick={() => {
              toggle(entry.id, true, confirmTags)
              setConfirmTags(null)
            }}>{t('favorite.confirmRemove')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
    </span>
  )
}
