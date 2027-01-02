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
import { AbbreviationNotes, CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { catalogLabel } from '@/lib/ccf'
import { PencilLine, ArrowUpRight } from 'lucide-react'
import { impactEditionLabel, journalIndexes, journalLabel, latestCAS, parseCAS } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import { formatFormerName, formatPublisher, formatZoneBadgeLabel, formatZoneNumber } from '@/lib/i18n-data'
import type { EntryListItem } from '@/api/types'

interface JournalCardProps {
  entry: EntryListItem
  deviceId: string
  onClick: () => void
}

export function JournalCard({ entry, deviceId, onClick }: JournalCardProps) {
  const { locale, t } = useLocale()
  const partition = latestCAS(entry)
  const cas = partition?.bigZone
  const xin = parseCAS(entry.xinrui)?.bigZone
  const isTopJournal = partition?.isTop
  const edition = impactEditionLabel(entry, locale)
  const sep = locale === 'en' ? ', ' : '、'
  const rawDisplayName = entry.journal_abbr || entry.ccf_abbr || entry.ccf_full || entry.name || ''
  const displayName = rawDisplayName ? formatFormerName(rawDisplayName, locale) : t('common.unnamedJournal')
  const displayFullName = formatFormerName(entry.ccf_full || entry.name || '', locale)
  const displayPublisher = formatPublisher(entry.ccf_publisher || entry.publisher || '', locale)

  const [noteEditing, setNoteEditing] = useState(false)
  const entryTags = entry.tags || []
  const comparing = useIsComparing(entry)
  const indexes = journalIndexes(entry)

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
              <button
                className="rounded-sm text-left hover:text-primary"
                onClick={e => { e.stopPropagation(); onClick() }}
                aria-label={t('card.viewDetailAria', { name: journalLabel(entry, entry.ambiguous_abbr, locale) })}
              >
                {displayName}
              </button>
            </h2>
            <AbbreviationNotes entry={entry} />
            {entry.ambiguous_abbr && (entry.issn || entry.eissn) && (
              <span className="text-xs text-muted-foreground">ISSN {entry.issn || entry.eissn}</span>
            )}
            {cas && (
              <ZoneBadge
                zone={cas}
                label={entry.cas_subject_zone
                  ? t('card.casMajor', { zone: formatZoneNumber(cas, locale) })
                  : formatZoneBadgeLabel(cas, 'cas', locale)}
                variant="cas"
              />
            )}
            {entry.cas_subject_zone && (
              <ZoneBadge
                zone={entry.cas_subject_zone}
                label={t('card.casSelectedSub', {
                  zones: entry.cas_subject_zone.split(',').map(z => formatZoneNumber(z, locale)).join(sep),
                })}
                variant="cas"
              />
            )}
            {xin && <ZoneBadge zone={xin} label={formatZoneBadgeLabel(xin, 'xinrui', locale)} variant="xinrui" />}
            {entry.subject_quartile && (
              <ZoneBadge zone={entry.subject_quartile} label={formatZoneBadgeLabel(entry.subject_quartile, 'subject_jcr', locale)} variant="jcr" />
            )}
            {entry.wos_zone && <ZoneBadge zone={entry.wos_zone} variant="jcr" />}
            {!entry.wos_zone && wosStatusLabel(entry.wos_status, locale) && (
              <Badge variant="outline" className="max-w-full rounded-md whitespace-normal text-xs" title={wosExplanation(entry, locale)}>
                JCR {wosStatusLabel(entry.wos_status, locale)}
              </Badge>
            )}
            {isTopJournal && <TopBadge />}
            {indexes && <Badge variant="secondary" className="rounded-md px-1.5 text-xs font-medium">{indexes}</Badge>}
          </div>
          {displayFullName !== displayName && (
            <p className="text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{displayFullName}</p>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <div data-card-classification className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
              {entry.is_ccf ? <><CCFGrade entry={entry} /><CCFRelations entry={entry} compact /></> : (
                <Badge variant="outline" className="rounded-md px-2 text-xs">{catalogLabel(entry, locale)}</Badge>
              )}
            </div>
            {(entry.is_favorite || entry.submission_status) && <SubmissionStatus entry={entry} deviceId={deviceId} />}
            <div className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground">
              <CompareButton entry={entry} className="card-action-idle" />
              <button
                data-active={Boolean(entry.note) || undefined}
                onClick={e => { e.stopPropagation(); setNoteEditing(true) }}
                className="card-action-idle inline-flex size-11 sm:size-9 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground"
                aria-label={t('card.note')}
                title={t('card.editNoteTitle')}
              >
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
                  <button
                    onClick={e => { e.stopPropagation(); setNoteEditing(true) }}
                    className="inline-flex min-h-8 min-w-0 max-w-full flex-1 basis-40 items-center gap-1.5 rounded text-left text-xs text-muted-foreground hover:text-foreground"
                    aria-label={t('card.editNoteContentAria')}
                    title={entry.note}
                  >
                    <PencilLine className="size-3 shrink-0" />
                    <span className="line-clamp-1 min-w-0 [overflow-wrap:anywhere]">{entry.note}</span>
                  </button>
                )}
              </div>
              {noteEditing && <NoteEditor entry={entry} deviceId={deviceId} onDone={() => setNoteEditing(false)} />}
            </div>
          )}
        </div>
        <dl className="metric-strip grid grid-cols-[1.05fr_1.12fr_.97fr_.86fr] gap-px border-y sm:grid-cols-4">
          {[
            [edition ? `IF ${edition}` : 'IF', entry.impact_factor != null ? fmt(entry.impact_factor) : '—', 'blue', entry.impact_factor == null],
            ['CiteScore', entry.cite_score != null ? fmt(entry.cite_score) : '—', 'emerald', entry.cite_score == null],
            ['H-index', entry.h_index ?? '—', 'violet', entry.h_index == null],
            [t('card.articles'), entry.article_count ?? '—', 'orange', entry.article_count == null],
          ].map(([label, value, tone, empty]) => (
            <div key={String(label)} data-tone={String(tone)} data-empty={empty ? 'true' : undefined} className="metric-cell flex min-w-0 flex-col justify-between px-0.5 py-2.5 text-center">
              <dt className="mb-1 text-xs break-keep text-muted-foreground [overflow-wrap:anywhere]">
                {label === 'CiteScore' ? <>Cite<wbr />Score</> : String(label)}
              </dt>
              <dd className="text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">{String(value)}</dd>
            </div>
          ))}
        </dl>
        <div data-card-footer className="flex min-w-0 items-center justify-between gap-3 px-4 py-2.5">
          <span className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{displayPublisher || t('card.publisherPending')}</span>
          {entry.letpub_url && (
            <a
              href={entry.letpub_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="inline-flex min-h-8 shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              LetPub <ArrowUpRight className="size-3" />
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
