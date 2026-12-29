import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale-context'

export function RequestError({ message, onRetry, pending = false }: { message?: string; onRetry: () => void; pending?: boolean }) {
  const { t } = useLocale()
  return (
    <div role="alert" className="my-3 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm">
      <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
      <span className="min-w-0 flex-1">{message ?? t('common.loadFailed')}</span>
      <Button variant="outline" size="sm" onClick={onRetry} disabled={pending}>{pending ? t('common.retrying') : t('common.retry')}</Button>
    </div>
  )
}
