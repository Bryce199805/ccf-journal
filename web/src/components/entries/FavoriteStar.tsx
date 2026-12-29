import { useState } from 'react'
import { Star, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToggleFavorite } from '@/hooks/use-favorites'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import type { EntryListItem } from '@/api/types'

interface FavoriteStarProps {
  entry: EntryListItem
  deviceId: string
  className?: string
}

export function FavoriteStar({ entry, deviceId, className }: FavoriteStarProps) {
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
          'disabled:opacity-50 disabled:cursor-wait cursor-pointer transition-colors hover:scale-110 inline-flex items-center justify-center p-2 -m-2 rounded-md hover:bg-muted/60 active:scale-95',
          isFavorite ? 'text-amber-600 dark:text-amber-300' : 'text-muted-foreground hover:text-foreground',
          className
        )}
        aria-label={isFavorite ? '取消收藏' : '收藏'}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Star className="h-5 w-5" fill={isFavorite ? 'currentColor' : 'none'} />}
      </button>
      {isError && <span role="alert" className="absolute right-0 top-full z-10 mt-2 w-40 whitespace-normal rounded-md border bg-popover p-2 text-xs text-destructive shadow-md">
        {conflict ? '标签或登录状态有变化，请检查后重试。' : '收藏操作失败，请点击星标重试。'}
      </span>}
      {confirmTags && <Dialog open onOpenChange={open => { if (!open) setConfirmTags(null) }}>
        <DialogContent className="whitespace-normal text-left text-foreground [overflow-wrap:anywhere]">
          <DialogTitle>取消收藏并移除标签？</DialogTitle>
          <DialogDescription>
            将从「{entry.ccf_full || entry.name || entry.ccf_abbr}」移除标签「{confirmTags.join('、')}」。投稿状态和备注会保留。
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmTags(null)}>保留收藏</Button>
            <Button variant="destructive" onClick={() => {
              toggle(entry.id, true, confirmTags)
              setConfirmTags(null)
            }}>确认取消收藏</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
    </span>
  )
}
