import { useState } from 'react'
import { PencilLine } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { NoteEditor } from './NoteEditor'
import { TagPicker } from './TagPicker'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { ZoneBadge, TopBadge } from '@/components/shared/ZoneBadge'
import { Badge } from '@/components/ui/badge'
import { CompareButton } from './Comparison'
import { SubmissionStatus } from './SubmissionStatus'
import { FavoriteStar } from './FavoriteStar'
import { fmt } from '@/lib/utils'
import { wosExplanation, wosStatusLabel } from '@/lib/wos'
import { CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { journalLabel } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import { formatZoneBadgeLabel } from '@/lib/i18n-data'
import type { EntryListItem } from '@/api/types'

function extractZone(json: string | null): string {
  if (!json) return ''
  try { return JSON.parse(json).bigZone || '' } catch { return '' }
}

function isTop(json: string | null): boolean {
  if (!json) return false
  try { return !!JSON.parse(json).isTop } catch { return false }
}

function TableActions({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const { locale, t } = useLocale()
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex items-center justify-center text-muted-foreground" onClick={e => e.stopPropagation()}>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <button className="inline-flex size-11 sm:size-9 items-center justify-center rounded-md hover:bg-muted hover:text-foreground" aria-label={t('card.note')} title={entry.note || t('card.addNote')}>
            <PencilLine className={entry.note ? 'size-4 text-primary' : 'size-4'} />
          </button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="whitespace-normal text-foreground">
          <DialogTitle className="pr-8">{t('table.noteTitle', { name: journalLabel(entry, entry.ambiguous_abbr, locale) })}</DialogTitle>
          <NoteEditor entry={entry} deviceId={deviceId} onDone={() => setEditing(false)} />
        </DialogContent>
      </Dialog>
      <TagPicker entry={entry} deviceId={deviceId} />
      <FavoriteStar entry={entry} deviceId={deviceId} className="m-0 size-11 sm:size-9 p-0 [&_svg]:size-4" />
    </div>
  )
}

interface JournalTableProps {
  entries: EntryListItem[]
  deviceId: string
  onSelect: (id: number) => void
}

export function JournalTable({ entries, deviceId, onSelect }: JournalTableProps) {
  const { locale, t } = useLocale()
  return (
    <div className="min-w-0 rounded-xl border bg-card">
      <p className="border-b px-3 py-2 text-xs leading-relaxed text-muted-foreground lg:hidden">{t('table.scrollHint')}</p>
      <Table className="data-table min-w-[68rem] table-fixed">
        <colgroup>
          <col className="w-24" />
          <col className="w-28" />
          <col />
          <col className="w-32" />
          <col className="w-16" />
          <col className="w-16" />
          <col className="w-14" />
          <col className="w-28" />
          <col className="w-14" />
          <col className="w-14" />
          <col className="w-14" />
          <col className="w-40 sm:w-32" />
        </colgroup>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="text-center">{t('table.catalogTier')}</TableHead>
            <TableHead>{t('table.abbr')}</TableHead>
            <TableHead>{t('table.fullTitle')}</TableHead>
            <TableHead>{t('table.domain')}</TableHead>
            <TableHead className="text-center">{t('table.cas')}</TableHead>
            <TableHead className="text-center">{t('table.xinrui')}</TableHead>
            <TableHead className="text-center">{t('table.top')}</TableHead>
            <TableHead className="text-center">{t('table.jcr')}</TableHead>
            <TableHead className="text-center">IF</TableHead>
            <TableHead className="text-center">CS</TableHead>
            <TableHead className="text-center">H</TableHead>
            <TableHead className="text-center">{t('table.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map(e => {
            const cas = extractZone(e.cas2025)
            const xin = extractZone(e.xinrui)
            const top = isTop(e.cas2025)
            const displayName = e.journal_abbr || e.ccf_abbr || e.name || t('common.unnamedJournal')
            const displayFullName = e.ccf_full || e.name || ''
            return (
              <TableRow
                key={e.id}
                className="cursor-pointer transition-colors hover:bg-primary/5"
                onClick={() => onSelect(e.id)}
              >
                <TableCell className="text-center">
                  {e.is_ccf ? <CCFGrade entry={e} /> : <Badge variant="outline" className="rounded-md px-1.5 text-xs">{e.catalog_source === 'historical_ccf' ? t('common.historicalCCF') : t('common.nonCCF')}</Badge>}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1 min-w-0">
                    <button className="font-medium block max-w-full truncate text-left hover:text-primary" title={journalLabel(e, e.ambiguous_abbr, locale)} aria-label={t('card.viewDetailAria', { name: journalLabel(e, e.ambiguous_abbr, locale) })} onClick={event => { event.stopPropagation(); onSelect(e.id) }}>{displayName}</button>
                  </div>
                  {e.ambiguous_abbr && (e.issn || e.eissn) && <div className="text-xs text-muted-foreground">{e.issn || e.eissn}</div>}
                  <CompareButton entry={e} />
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-normal [overflow-wrap:anywhere]" title={displayFullName}>{displayFullName}</TableCell>
                <TableCell className="text-muted-foreground text-xs whitespace-normal"><CCFRelations entry={e} /></TableCell>
                <TableCell className="text-center">{cas ? <ZoneBadge zone={cas} variant="cas" /> : '-'}</TableCell>
                <TableCell className="text-center">{xin ? <ZoneBadge zone={xin} variant="xinrui" /> : '-'}</TableCell>
                <TableCell className="text-center">{top ? <TopBadge /> : '-'}</TableCell>
                <TableCell className="text-center text-xs text-muted-foreground whitespace-normal [overflow-wrap:anywhere]" title={wosExplanation(e, locale)}>
                  {e.subject_quartile && <div className="mb-1 text-xs font-medium text-foreground">{formatZoneBadgeLabel(e.subject_quartile, 'subject_jcr', locale)}</div>}
                  {e.wos_zone ? <ZoneBadge zone={`JCR${e.wos_zone}`} variant="jcr" /> : wosStatusLabel(e.wos_status, locale) || '-'}
                </TableCell>
                <TableCell data-tone="blue" className="metric-value text-center font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">{e.impact_factor != null ? fmt(e.impact_factor) : '-'}</TableCell>
                <TableCell data-tone="emerald" className="metric-value text-center font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">{e.cite_score != null ? fmt(e.cite_score) : '-'}</TableCell>
                <TableCell data-tone="violet" className="metric-value text-center font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">{e.h_index ?? '-'}</TableCell>
                <TableCell className="text-center">
                  <TableActions entry={e} deviceId={deviceId} />
                  {(e.is_favorite || e.submission_status) && <SubmissionStatus entry={e} deviceId={deviceId} />}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
