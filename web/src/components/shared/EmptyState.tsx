import { Search, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale-context'

export function EmptyState({ favorites = false, filtered = false, onReset, onBrowse }: { favorites?: boolean; filtered?: boolean; onReset: () => void; onBrowse: () => void }) {
  const { t } = useLocale()
  const Icon = favorites && !filtered ? Star : Search
  return (
    <div className="rounded-xl border border-dashed bg-card px-5 py-12 text-center" role="status">
      <Icon className="mx-auto mb-4 h-8 w-8 text-muted-foreground" />
      <h2 className="text-base font-semibold">{favorites && !filtered ? t('list.emptyFavTitle') : t('list.emptyTitle')}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {favorites && !filtered ? t('list.emptyFavDesc') : t('list.emptyDesc')}
      </p>
      <Button className="mt-5" variant="outline" onClick={filtered ? onReset : onBrowse}>
        {filtered ? t('list.emptyReset') : t('list.emptyBrowse')}
      </Button>
    </div>
  )
}
