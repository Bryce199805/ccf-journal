import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ZoneBadge, TopBadge } from '@/components/shared/ZoneBadge'
import { CompareButton } from './Comparison'
import { useIsComparing } from './comparison-context'
import { SubmissionStatus } from './SubmissionStatus'
import { FavoriteStar } from './FavoriteStar'
import { NoteEditor } from './NoteEditor'
import { TagPicker } from './TagPicker'
import { TagBadge } from '@/components/tags/TagBadge'
import { fmt } from '@/lib/utils'
import { wosExplanation, wosStatusLabel } from '@/lib/wos'
import { CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { PencilLine, ArrowUpRight } from 'lucide-react'
import { journalLabel } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import { formatFormerName, formatPublisher, formatZoneBadgeLabel } from '@/lib/i18n-data'
import type { EntryListItem } from '@/api/types'

function extractZone(json: string | null): string {
  if (!json) return ''
  try { return JSON.parse(json)?.bigZone || '' } catch { return '' }
}

function isTop(json: string | null): boolean {
  if (!json) return false
  try { return !!JSON.parse(json)?.isTop } catch { return false }
}

interface JournalCardProps {
  entry: EntryListItem
  deviceId: string
  onClick: () => void
}

export function JournalCard({ entry, deviceId, onClick }: JournalCardProps) {
  const { locale, t } = useLocale()
  const cas = extractZone(entry.cas2025)
  const xin = extractZone(entry.xinrui)
  const isTopJournal = isTop(entry.cas2025)
  const displayName = formatFormerName(entry.journal_abbr || entry.ccf_abbr || entry.ccf_full || entry.name || t('common.unnamedJournal'), locale)
  const displayFullName = formatFormerName(entry.ccf_full || entry.name || '', locale)
  const displayPublisher = formatPublisher(entry.ccf_publisher || entry.publisher || '', locale)

  const [noteEditing, setNoteEditing] = useState(false)
  const entryTags = entry.tags || []
  const comparing = useIsComparing(entry.id)

  return (
    <Card
      data-entry-id={entry.id}
      data-comparing={comparing || undefined}
      className="journal-card grid row-span-3 grid-rows-subgrid group min-w-0 cursor-pointer gap-0 overflow-hidden py-0"
      onClick={event => { if (event.currentTarget.contains(event.target as Node)) onClick() }}
    >
      <CardContent className="contents">
        <div className="min-w-0 space-y-2.5 p-4">
          <div data-card-heading className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
            <h2 className="min-w-0 max-w-full text-base font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]">
              <button className="rounded-sm text-left hover:text-primary" onClick={e => { e.stopPropagation(); onClick() }} aria-label={t('card.viewDetailAria', { name: journalLabel(entry, entry.ambiguous_abbr, locale) })}>{displayName}</button>
            </h2>
            {entry.ambiguous_abbr && (entry.issn || entry.eissn) && <span className="text-xs text-muted-foreground">ISSN {entry.issn || entry.eissn}</span>}
            {cas && <ZoneBadge zone={cas} label={formatZoneBadgeLabel(cas, 'cas', locale)} variant="cas" />}
            {xin && <ZoneBadge zone={xin} label={formatZoneBadgeLabel(xin, 'xinrui', locale)} variant="xinrui" />}
            {entry.subject_quartile && <ZoneBadge zone={entry.subject_quartile} label={formatZoneBadgeLabel(entry.subject_quartile, 'subject_jcr', locale)} variant="jcr" />}
            {entry.wos_zone && <ZoneBadge zone={entry.wos_zone} variant="jcr" />}
            {!entry.wos_zone && wosStatusLabel(entry.wos_status, locale) && (
              <Badge variant="outline" className="max-w-full rounded-md whitespace-normal text-xs" title={wosExplanation(entry, locale)}>JCR {wosStatusLabel(entry.wos_status, locale)}</Badge>
            )}
            {isTopJournal && <TopBadge />}
            {entry.sci_type && <Badge variant="secondary" className="rounded-md px-1.5 text-xs font-medium">{entry.sci_type}</Badge>}
          </div>
          {displayFullName !== displayName && (
            <p className="text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{displayFullName}</p>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <div data-card-classification className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
              {entry.is_ccf ? <><CCFGrade entry={entry} /><CCFRelations entry={entry} compact /></> : (
                <Badge variant="outline" className="rounded-md px-2 text-xs">{entry.catalog_source === 'historical_ccf' ? t('common.historicalCCF') : t('common.nonCCF')}</Badge>
              )}
            </div>
            {(entry.is_favorite || entry.submission_status) && <SubmissionStatus entry={entry} deviceId={deviceId} />}
            <div className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground">
              <CompareButton entry={entry} className="card-action-idle" />
              <button data-active={Boolean(entry.note) || undefined} onClick={e => { e.stopPropagation(); setNoteEditing(true) }} className="card-action-idle inline-flex size-11 sm:size-9 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground" aria-label={t('card.note')} title={t('card.editNoteTitle')}>
                <PencilLine className={entry.note ? 'size-4 text-primary' : 'size-4'} />
              </button>
              <TagPicker entry={entry} deviceId={deviceId} className="card-action-idle" />
              <FavoriteStar entry={entry} deviceId={deviceId} className="card-action-idle m-0 size-11 sm:size-9 p-0 [&_svg]:size-4" />
            </div>
          </div>
          {entry.is_ccf && !entry.journalid && <p className="text-xs leading-relaxed text-muted-foreground">{t('card.metricsPending')}</p>}
          {(entryTags.length > 0 || entry.note || noteEditing) && (
            <div data-card-personal className="min-w-0 border-t border-dashed pt-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {entryTags.map(tag => <TagBadge key={tag} name={tag} />)}
                {entry.note && !noteEditing && (
                  <button onClick={e => { e.stopPropagation(); setNoteEditing(true) }} className="inline-flex min-h-8 min-w-0 max-w-full flex-1 basis-40 items-center gap-1.5 rounded text-left text-xs text-muted-foreground hover:text-foreground" aria-label={t('card.editNoteContentAria')} title={entry.note}>
                    <PencilLine className="size-3 shrink-0" /><span className="line-clamp-1 min-w-0 [overflow-wrap:anywhere]">{entry.note}</span>
                  </button>
                )}
              </div>
              {noteEditing && <NoteEditor entry={entry} deviceId={deviceId} onDone={() => setNoteEditing(false)} />}
            </div>
          )}
        </div>
        <dl className="metric-strip grid grid-cols-4 gap-px border-y">
          {([
            ['IF', entry.impact_factor != null ? fmt(entry.impact_factor) : '—', 'blue', entry.impact_factor == null],
            ['CiteScore', entry.cite_score != null ? fmt(entry.cite_score) : '—', 'emerald', entry.cite_score == null],
            ['H-index', entry.h_index ?? '—', 'violet', entry.h_index == null],
            [t('card.articles'), entry.article_count ?? '—', 'orange', entry.article_count == null],
          ] as const).map(([label, value, tone, empty]) => (
            <div key={label} data-tone={tone} data-empty={empty} className="metric-cell min-w-0 px-2 py-2.5 text-center">
              <dt className="mb-1 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <span className="detail-metric-dot" aria-hidden="true" />{label}
              </dt>
              <dd className="text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        <div data-card-footer className="flex min-w-0 items-center justify-between gap-3 px-4 py-2.5">
          <span className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{displayPublisher || t('card.publisherPending')}</span>
          {entry.letpub_url && <a href={entry.letpub_url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="inline-flex min-h-8 shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline">LetPub <ArrowUpRight className="size-3" /></a>}
        </div>
      </CardContent>
    </Card>
  )
}
