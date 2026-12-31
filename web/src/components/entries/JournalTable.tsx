import { entryRef, type EntryRef } from '@/lib/entry-ref'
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
import { CCFAbbreviation, CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { impactEditionLabel, journalLabel, latestCAS, parseCAS } from '@/lib/journal'
import type { EntryListItem } from '@/api/types'

function TableActions({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex items-center justify-center text-muted-foreground" onClick={e => e.stopPropagation()}>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <button className="inline-flex size-11 sm:size-9 items-center justify-center rounded-md hover:bg-muted hover:text-foreground" aria-label="备注" title={entry.note || '添加备注'}>
            <PencilLine className={entry.note ? 'size-4 text-primary' : 'size-4'} />
          </button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="whitespace-normal text-foreground">
          <DialogTitle className="pr-8">{journalLabel(entry)} 备注</DialogTitle>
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
}

export function JournalTable({ entries, deviceId, onSelect }: JournalTableProps) {
  return (
    <div className="min-w-0 rounded-xl border bg-card">
      <p className="border-b px-3 py-2 text-xs leading-relaxed text-muted-foreground lg:hidden">左右滑动查看完整表格，点击条目查看详情。</p>
      <Table className="data-table min-w-[68rem] table-fixed">
        <colgroup>
          <col className="w-24" />
          <col className="w-28" />
          <col />
          <col className="w-32" />
          <col className={entries.some(entry => entry.cas_subject_zone) ? 'w-20' : 'w-16'} />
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
            <TableHead className="text-center">目录等级</TableHead>
            <TableHead>简称</TableHead>
            <TableHead>全称</TableHead>
            <TableHead>领域</TableHead>
            <TableHead className="text-center">中科院</TableHead>
            <TableHead className="text-center">新锐</TableHead>
            <TableHead className="text-center">TOP</TableHead>
            <TableHead className="text-center">JCR</TableHead>
            <TableHead className="text-center">IF</TableHead>
            <TableHead className="text-center">CS</TableHead>
            <TableHead className="text-center">H</TableHead>
            <TableHead className="text-center">个人操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map(e => {
            const partition = latestCAS(e)
            const cas = partition?.bigZone
            const xin = parseCAS(e.xinrui)?.bigZone
            const top = partition?.isTop
            const edition = impactEditionLabel(e)
            const displayName = e.journal_abbr || e.ccf_abbr || e.name || '未命名期刊'
            const displayFullName = e.ccf_full || e.name || ''
            return (
              <TableRow
                key={e.id}
                className="cursor-pointer transition-colors hover:bg-primary/5"
                onClick={() => onSelect(entryRef(e))}
              >
                <TableCell className="text-center">
                  {e.is_ccf ? <CCFGrade entry={e} /> : <Badge variant="outline" className="text-[9px] px-1">{e.catalog_source?.startsWith('historical_') ? '历史条目' : 'Non-CCF'}</Badge>}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1 min-w-0">
                    <button className="block min-w-0 max-w-full text-left leading-snug font-medium whitespace-normal [overflow-wrap:anywhere] hover:text-primary" title={journalLabel(e)} aria-label={`查看 ${journalLabel(e)} 详情`} onClick={event => { event.stopPropagation(); onSelect(entryRef(e)) }}>{displayName}</button>
                  </div>
                  <CCFAbbreviation entry={e} />
                  {e.ambiguous_abbr && (e.issn || e.eissn) && <div className="text-xs text-muted-foreground">{e.issn || e.eissn}</div>}
                  <CompareButton entry={e} />
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-normal [overflow-wrap:anywhere]" title={displayFullName}>{displayFullName}</TableCell>
                <TableCell className="text-muted-foreground text-xs whitespace-normal"><CCFRelations entry={e} /></TableCell>
                <TableCell className="text-center">
                  {cas ? <ZoneBadge zone={cas} label={e.cas_subject_zone ? `大类 ${cas}` : undefined} variant="cas" className={e.cas_subject_zone ? 'px-1 tracking-normal' : ''} /> : '-'}
                  {e.cas_subject_zone && <div className="mt-1 text-xs font-medium whitespace-normal">小类 {e.cas_subject_zone.replaceAll(',', '、')}</div>}
                </TableCell>
                <TableCell className="text-center">{xin ? <ZoneBadge zone={xin} variant="xinrui" /> : '-'}</TableCell>
                <TableCell className="text-center">{top ? <TopBadge /> : '-'}</TableCell>
                <TableCell className="text-center text-xs text-muted-foreground whitespace-normal [overflow-wrap:anywhere]" title={wosExplanation(e)}>
                  {e.subject_quartile && <div className="mb-1 text-xs font-medium text-foreground">所选学科 {e.subject_quartile}</div>}
                  {e.wos_zone ? <ZoneBadge zone={`JCR${e.wos_zone}`} variant="jcr" /> : wosStatusLabel(e.wos_status) || '-'}
                </TableCell>
                <TableCell data-tone="blue" className="metric-value text-center font-semibold tabular-nums whitespace-normal [overflow-wrap:anywhere]">
                  {e.impact_factor != null ? fmt(e.impact_factor) : '-'}
                  {edition && <span className="block text-xs font-normal text-muted-foreground" title={`IF 发布版 ${edition}`}>{edition}</span>}
                </TableCell>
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
