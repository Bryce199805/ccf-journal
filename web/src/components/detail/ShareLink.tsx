import { type EntryRef } from '@/lib/entry-ref'
import { useEffect, useState } from 'react'
import { Check, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale-context'

export function ShareLink({ entryId }: { entryId: EntryRef }) {
  const { t } = useLocale()
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('entry', String(entryId))

  useEffect(() => {
    if (status !== 'copied') return
    const timer = setTimeout(() => setStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url.href)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
      {status === 'manual' && (
        <input
          aria-label={t('detail.manualCopyAria')}
          readOnly
          value={url.href}
          autoFocus
          onFocus={event => event.target.select()}
          className="w-32 max-w-full rounded border bg-background px-2 py-1 text-sm"
        />
      )}
      <Button variant="ghost" size="sm" className="h-11 sm:h-9 gap-1.5 text-xs" onClick={copy}>
        {status === 'copied' ? <Check className="size-3.5 text-primary" /> : <Link2 className="size-3.5" />}
        <span aria-live="polite">{status === 'copied' ? t('detail.copied') : t('detail.copyLink')}</span>
      </Button>
    </div>
  )
}
