import { Search, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale-context'

interface EmptyStateProps {
  favorites?: boolean
  filtered?: boolean
  onReset: () => void
  onBrowse: () => void
  onBroadenSearch?: () => void
}

export function EmptyState({ favorites, filtered, onReset, onBrowse, onBroadenSearch }: EmptyStateProps) {
  const { t } = useLocale()
  const noFavorites = favorites && !filtered
  const Icon = noFavorites ? Star : Search
  const hint = noFavorites ? t('list.emptyFavDesc') : t('list.emptyDesc')
  const action = filtered ? t('list.emptyReset') : t('list.emptyBrowse')
  return (
    <div className="rounded-xl border border-dashed bg-card px-5 py-12 text-center" role="status">
      <Icon className="mx-auto mb-4 h-8 w-8 text-muted-foreground" />
      <h2 className="text-base font-semibold">{noFavorites ? t('list.emptyFavTitle') : t('list.emptyTitle')}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {onBroadenSearch ? t('list.emptyAbbrDesc') : hint}
      </p>
      <Button className="mt-5" variant="outline" onClick={onBroadenSearch ?? (filtered ? onReset : onBrowse)}>
        {onBroadenSearch ? t('list.emptyBroaden') : action}
      </Button>
    </div>
  )
}
