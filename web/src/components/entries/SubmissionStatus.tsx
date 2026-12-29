import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiPut } from '@/api/client'
import { journalLabel } from '@/lib/journal'
import type { EntryListItem } from '@/api/types'
import { SUBMISSION_STATUSES } from '@/lib/constants'

export function SubmissionStatus({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (status: string) => apiPut('/favorites/status', { device_id: deviceId, entry_id: entry.id, status }),
    onSettled: () => client.invalidateQueries({ queryKey: ['entries'] }),
  })
  return <span className="inline-flex flex-wrap items-center gap-1 text-xs" onClick={event => event.stopPropagation()}>
    <select className="min-h-11 rounded-md border bg-background px-2 text-foreground sm:min-h-8"
      aria-label={`${journalLabel(entry)} 投稿状态`}
      title="取消收藏后仍保留投稿状态，选择「投稿状态」可清空"
      value={save.isPending ? save.variables : entry.submission_status || ''} disabled={save.isPending}
      onChange={event => save.mutate(event.target.value)}>
      <option value="">投稿状态</option>
      {SUBMISSION_STATUSES.map(status => <option key={status}>{status}</option>)}
    </select>
    {save.isError && <span role="alert" className="whitespace-normal text-destructive">保存失败，请重试</span>}
  </span>
}
