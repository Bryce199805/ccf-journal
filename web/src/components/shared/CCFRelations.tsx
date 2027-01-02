import type { EntryListItem } from '@/api/types'
import { LevelBadge } from './ZoneBadge'
import { cn } from '@/lib/utils'
import { ccfRelations } from '@/lib/ccf'
import { useLocale } from '@/lib/locale-context'
import { formatDomain } from '@/lib/i18n-data'

export function AbbreviationNotes({ entry }: { entry: EntryListItem }) {
  const { t } = useLocale()
  if (entry.type !== 'journal' || !entry.journal_abbr) return null
  const catalog = entry.ccf_abbr?.trim()
  const noteClass = 'block min-w-0 text-xs font-normal whitespace-normal text-muted-foreground [overflow-wrap:anywhere]'
  return (
    <>
      {entry.is_ccf && catalog && catalog !== entry.journal_abbr.trim() && (
        <span className={noteClass}>{t('card.ccfListed', { abbr: catalog })}</span>
      )}
      {entry.matched_abbr_alias && (
        <span className={noteClass}>{t('card.matchedAlias', { alias: entry.matched_abbr_alias })}</span>
      )}
    </>
  )
}

export function CCFGrade({ entry }: { entry: EntryListItem }) {
  const { t } = useLocale()
  if (!entry.is_ccf) return null
  const levels = [...new Set(ccfRelations(entry).map(r => r.level).filter(level => ['A', 'B', 'C'].includes(level)))]
  const level = levels.length === 1 ? levels[0] : ''
  return (
    <span data-ccf-grade={level || 'mixed'} className="inline-flex shrink-0">
      {level ? <LevelBadge level={level} label={`CCF ${level}`} /> : (
        <span className="rounded-md border bg-muted/50 px-2 py-0.5 text-xs font-medium">{levels.length > 1 ? t('common.multiLevelCCF') : 'CCF'}</span>
      )}
    </span>
  )
}

export function CCFRelations({ entry, compact = false }: { entry: EntryListItem; compact?: boolean }) {
  const { locale, t } = useLocale()
  if (!entry.is_ccf) return null
  const relations = ccfRelations(entry).filter(r => r.domain)
  const hasDifferentLevels = new Set(relations.map(r => r.level)).size > 1
  if (!relations.length) return null
  return (
    <div className={cn('flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs leading-relaxed text-muted-foreground', compact && 'flex-1')} aria-label={t('card.ccfDomainsAria')}>
      {relations.map((relation, index) => (
        <span key={`${relation.domain}-${index}`} className="inline-flex min-w-0 max-w-full items-center gap-1.5 [overflow-wrap:anywhere]">
          {!compact && <span className="h-1 w-1 shrink-0 rounded-full bg-muted-foreground/40" aria-hidden="true" />}
          <span className="min-w-0 whitespace-normal">{formatDomain(relation.domain, locale, compact && locale === 'en')}</span>
          {hasDifferentLevels && <LevelBadge level={relation.level} />}
        </span>
      ))}
    </div>
  )
}
