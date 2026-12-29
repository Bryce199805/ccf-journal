import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiPut } from '@/api/client'
import { journalLabel } from '@/lib/journal'
import type { EntryListItem } from '@/api/types'
import { SUBMISSION_STATUSES } from '@/lib/constants'
import { useLocale } from '@/lib/locale-context'
import { formatSubmissionStatus } from '@/lib/i18n-data'

export function SubmissionStatus({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const { locale, t } = useLocale()
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (status: string) => apiPut('/favorites/status', { device_id: deviceId, entry_id: entry.id, status }),
    onSettled: () => client.invalidateQueries({ queryKey: ['entries'] }),
  })
  return <span className="inline-flex flex-wrap items-center gap-1 text-xs" onClick={event => event.stopPropagation()}>
    <select className="min-h-11 rounded-md border bg-background px-2 text-foreground sm:min-h-8"
      aria-label={t('status.labelAria', { name: journalLabel(entry, entry.ambiguous_abbr, locale) })}
      title={t('status.title')}
      value={save.isPending ? save.variables : entry.submission_status || ''} disabled={save.isPending}
      onChange={event => save.mutate(event.target.value)}>
      <option value="">{t('status.placeholder')}</option>
      {SUBMISSION_STATUSES.map(status => <option key={status} value={status}>{formatSubmissionStatus(status, locale)}</option>)}
    </select>
    {save.isError && <span role="alert" className="whitespace-normal text-destructive">{t('status.saveFailed')}</span>}
  </span>
}
