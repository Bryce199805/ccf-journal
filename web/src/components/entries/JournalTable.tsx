import { entryRef, type EntryRef } from '@/lib/entry-ref'
import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, PencilLine } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { NoteEditor } from './NoteEditor'
import { TagPicker } from './TagPicker'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { ZoneBadge, TopBadge } from '@/components/shared/ZoneBadge'
import { Badge } from '@/components/ui/badge'
import { CompareButton } from './Comparison'
import { useIsComparing } from './comparison-context'
import { SubmissionStatus } from './SubmissionStatus'
import { FavoriteStar } from './FavoriteStar'
import { fmt } from '@/lib/utils'
import { wosExplanation, wosStatusLabel } from '@/lib/wos'
import { AbbreviationNotes, CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { catalogLabel } from '@/lib/ccf'
import { impactEditionLabel, journalLabel, latestCAS, parseCAS } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import { formatFormerName, formatZoneNumber } from '@/lib/i18n-data'
import type { EntryListItem } from '@/api/types'

function TableActions({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const { locale, t } = useLocale()
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex items-center justify-center text-muted-foreground" onClick={e => e.stopPropagation()}>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <button
            className="inline-flex size-11 sm:size-9 items-center justify-center rounded-md hover:bg-muted hover:text-foreground"
            aria-label={t('card.note')}
            title={entry.note || t('card.addNote')}
          >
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
  onSelect: (id: EntryRef) => void
  sort?: string
  order?: 'asc' | 'desc'
  onSort?: (sort: string, order: 'asc' | 'desc') => void
}

function SortableHead({
  label,
  field,
  activeSort,
  activeOrder,
  onSort,
}: {
  label: string
  field: string
  activeSort?: string
  activeOrder?: 'asc' | 'desc'
  onSort?: (sort: string, order: 'asc' | 'desc') => void
}) {
  const { t } = useLocale()
  const active = activeSort === field
  const nextOrder: 'asc' | 'desc' = active && activeOrder === 'desc' ? 'asc' : 'desc'
  if (!onSort) return <TableHead className="text-right tabular-nums">{label}</TableHead>
  return (
    <TableHead className="text-right tabular-nums" aria-sort={active ? (activeOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(field, nextOrder)}
        aria-label={t('table.sortBy', { label })}
        className={`inline-flex items-center justify-end gap-1 rounded px-1 py-0.5 transition-colors hover:text-foreground ${active ? 'text-primary font-semibold' : 'text-muted-foreground'}`}
      >
        <span>{label}</span>
        {active ? (activeOrder === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-50" />}
      </button>
    </TableHead>
  )
}

function JournalTableRow({ entry: e, deviceId, onSelect }: { entry: EntryListItem; deviceId: string; onSelect: (id: EntryRef) => void }) {
  const { locale, t } = useLocale()
  const comparing = useIsComparing(e)
  const partition = latestCAS(e)
  const cas = partition?.bigZone
  const xin = parseCAS(e.xinrui)?.bigZone
  const top = partition?.isTop
  const edition = impactEditionLabel(e, locale)
  const sep = locale === 'en' ? ', ' : '、'
  const rawDisplayName = e.journal_abbr || e.ccf_abbr || e.name || ''
  const displayName = rawDisplayName ? formatFormerName(rawDisplayName, locale) : t('common.unnamedJournal')
  const displayFullName = formatFormerName(e.ccf_full || e.name || '', locale)
  const labelName = journalLabel(e, e.ambiguous_abbr, locale)

  return (
    <TableRow
      data-comparing={comparing || undefined}
      className={`cursor-pointer transition-colors hover:bg-primary/5 ${comparing ? 'bg-primary/[0.04]' : ''}`}
      onClick={() => onSelect(entryRef(e))}
    >
      <TableCell className="text-center">
        {e.is_ccf ? <CCFGrade entry={e} /> : <Badge variant="outline" className="text-[9px] px-1">{catalogLabel(e, locale)}</Badge>}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1 min-w-0">
          <button
            className="block min-w-0 max-w-full text-left leading-snug font-medium whitespace-normal [overflow-wrap:anywhere] hover:text-primary"
            title={labelName}
            aria-label={t('card.viewDetailAria', { name: labelName })}
            onClick={event => { event.stopPropagation(); onSelect(entryRef(e)) }}
          >
            {displayName}
          </button>
        </div>
        <AbbreviationNotes entry={e} />
        {e.ambiguous_abbr && (e.issn || e.eissn) && <div className="text-xs text-muted-foreground">{e.issn || e.eissn}</div>}
        <CompareButton entry={e} compact />
      </TableCell>
      <TableCell className="text-muted-foreground whitespace-normal [overflow-wrap:anywhere]" title={displayFullName}>{displayFullName}</TableCell>
      <TableCell className="text-muted-foreground text-xs whitespace-normal"><CCFRelations entry={e} /></TableCell>
      <TableCell className="text-center">
        {cas ? (
          <ZoneBadge
            zone={cas}
            label={e.cas_subject_zone ? t('table.casMajor', { zone: formatZoneNumber(cas, locale) }) : undefined}
            variant="cas"
            className={e.cas_subject_zone ? 'px-1 tracking-normal' : ''}
          />
        ) : <span className="text-muted-foreground/50">—</span>}
        {e.cas_subject_zone && (
          <div className="mt-1 text-xs font-medium whitespace-normal">
            {t('table.casSub', { zones: e.cas_subject_zone.split(',').map(z => formatZoneNumber(z, locale)).join(sep) })}
          </div>
        )}
      </TableCell>
      <TableCell className="text-center">{xin ? <ZoneBadge zone={xin} variant="xinrui" /> : <span className="text-muted-foreground/50">—</span>}</TableCell>
      <TableCell className="text-center">{top ? <TopBadge /> : <span className="text-muted-foreground/50">—</span>}</TableCell>
      <TableCell className="text-center text-xs text-muted-foreground whitespace-normal [overflow-wrap:anywhere]" title={wosExplanation(e, locale)}>
        {e.subject_quartile && (
          <div className="mb-1 text-xs font-medium text-foreground">
            {locale === 'en' ? `Subj ${e.subject_quartile}` : `所选学科 ${e.subject_quartile}`}
          </div>
        )}
        {e.wos_zone
          ? <ZoneBadge zone={`JCR${e.wos_zone}`} label={`Q${e.wos_zone.replace(/^[Qq]/, '').replace('区', '')}`} variant="jcr" />
          : wosStatusLabel(e.wos_status, locale) || <span className="text-muted-foreground/50">—</span>}
      </TableCell>
      <TableCell data-tone="blue" className="metric-value text-right font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">
        {e.impact_factor != null ? fmt(e.impact_factor) : '-'}
        {edition && <span className="block text-[11px] font-normal text-muted-foreground" title={t('table.ifEditionTitle', { edition })}>{edition}</span>}
      </TableCell>
      <TableCell data-tone="emerald" className="metric-value text-right font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">
        {e.cite_score != null ? fmt(e.cite_score) : <span className="text-muted-foreground/50">—</span>}
      </TableCell>
      <TableCell data-tone="violet" className="metric-value text-right font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">
        {e.h_index ?? <span className="text-muted-foreground/50">—</span>}
      </TableCell>
      <TableCell className="text-center">
        <TableActions entry={e} deviceId={deviceId} />
        {(e.is_favorite || e.submission_status) && <SubmissionStatus entry={e} deviceId={deviceId} />}
      </TableCell>
    </TableRow>
  )
}

export function JournalTable({ entries, deviceId, onSelect, sort, order, onSort }: JournalTableProps) {
  const { t } = useLocale()
  const hasCasSub = entries.some(entry => entry.cas_subject_zone)
  return (
    <div className="min-w-0 rounded-xl border bg-card">
      <p className="border-b px-3 py-2 text-xs leading-relaxed text-muted-foreground lg:hidden">{t('table.scrollHint')}</p>
      <Table className="data-table min-w-[70rem] table-fixed">
        <colgroup>
          <col className="w-24" />
          <col className="w-36" />
          <col />
          <col className="w-40" />
          <col className={hasCasSub ? 'w-24' : 'w-20'} />
          <col className="w-20" />
          <col className="w-14" />
          <col className="w-24" />
          <col className="w-18" />
          <col className="w-16" />
          <col className="w-16" />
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
            <SortableHead label="IF" field="impact_factor" activeSort={sort} activeOrder={order} onSort={onSort} />
            <SortableHead label="CS" field="cite_score" activeSort={sort} activeOrder={order} onSort={onSort} />
            <SortableHead label="H" field="h_index" activeSort={sort} activeOrder={order} onSort={onSort} />
            <TableHead className="text-center">{t('table.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map(e => (
            <JournalTableRow key={e.id} entry={e} deviceId={deviceId} onSelect={onSelect} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
