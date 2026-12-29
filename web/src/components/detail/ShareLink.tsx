import { useEffect, useState } from 'react'
import { Check, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale-context'

export function ShareLink({ entryId }: { entryId: number }) {
  const { t } = useLocale()
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('entry', String(entryId))

  useEffect(() => {
    if (status !== 'copied') return
    const timer = window.setTimeout(() => setStatus('idle'), 2200)
    return () => window.clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url.href)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return <div className="flex min-w-0 items-center justify-end gap-1">
    {status === 'manual' && <input aria-label={t('detail.manualCopyAria')} readOnly value={url.href}
      autoFocus onFocus={event => event.target.select()} className="w-28 max-w-full rounded border bg-background px-2 py-1 text-sm sm:w-36" />}
    <Button variant="ghost" size="sm" className="h-11 px-2.5 text-xs sm:h-9 sm:px-3" onClick={copy}>
      {status === 'copied' ? <Check className="text-emerald-600 dark:text-emerald-400" /> : <Link2 />}
      <span className="sr-only min-[380px]:not-sr-only" aria-live="polite">{status === 'copied' ? t('detail.copied') : t('detail.copyLink')}</span>
    </Button>
  </div>
}
