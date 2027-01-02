import { LevelBadge } from '@/components/shared/ZoneBadge'
import { useRef, useState } from 'react'
import { NoteEditor } from './NoteEditor'
import { FavoriteStar } from './FavoriteStar'
import { ArrowUpRight, PencilLine, Star } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useLocale } from '@/lib/locale-context'
import { formatDomain, formatPublisher } from '@/lib/i18n-data'
import type { EntryListItem } from '@/api/types'

interface ConferenceListProps {
  entries: EntryListItem[]
  deviceId: string
}

function ConferenceNoteMobile({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const { t } = useLocale()
  const [editing, setEditing] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return <div>
    {entry.note && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.note}</p>}
    <button ref={trigger} type="button" hidden={editing} className="min-h-11 text-xs text-primary"
      onClick={() => setEditing(true)}>{entry.note ? t('card.editNoteTitle') : t('card.addNote')}</button>
    {editing && <NoteEditor entry={entry} deviceId={deviceId}
      onDone={() => { setEditing(false); requestAnimationFrame(() => trigger.current?.focus()) }} />}
  </div>
}

function ConferenceNoteCell({ entry, deviceId }: { entry: EntryListItem; deviceId: string }) {
  const { t } = useLocale()
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      {entry.note && <span className="line-clamp-1 min-w-0 flex-1 text-xs text-muted-foreground" title={entry.note}>{entry.note}</span>}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={t('card.note')}
            title={entry.note || t('card.addNote')}
          >
            <PencilLine className={entry.note ? 'size-4 text-primary' : 'size-4'} />
          </button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="whitespace-normal text-foreground">
          <DialogTitle className="pr-8">{t('table.noteTitle', { name: entry.ccf_abbr || entry.ccf_full })}</DialogTitle>
          <NoteEditor entry={entry} deviceId={deviceId} onDone={() => setEditing(false)} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function ConferenceList({ entries, deviceId }: ConferenceListProps) {
  const { locale, t } = useLocale()
  return (
    <>
      <div className="grid gap-3 md:hidden">
        {entries.map(e => (
          <Card key={e.id} className="journal-card min-w-0 gap-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <LevelBadge level={e.ccf_level} />
              <FavoriteStar entry={e} deviceId={deviceId} className="h-10 w-10 p-2" />
            </div>
            <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              <h2 className="text-base font-semibold leading-snug">{e.ccf_abbr || e.ccf_full}</h2>
              {e.ccf_full !== e.ccf_abbr && <p className="text-sm leading-relaxed text-muted-foreground">{e.ccf_full}</p>}
            </div>
            <dl className="space-y-2 border-t pt-3 text-sm leading-relaxed">
              {([[t('table.domain'), formatDomain(e.ccf_domain, locale)], [t('table.publisher'), formatPublisher(e.ccf_publisher, locale)]] as const).map(([label, value]) => value && (
                <div key={label} className="flex gap-3">
                  <dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
            <ConferenceNoteMobile entry={e} deviceId={deviceId} />
            {e.ccf_url && <a href={e.ccf_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline">DBLP <ArrowUpRight className="h-3.5 w-3.5" /></a>}
          </Card>
        ))}
      </div>
      <div className="hidden min-w-0 rounded-xl border bg-card md:block">
        <Table className="data-table w-full text-sm">
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-20 text-center">{t('table.level')}</TableHead>
              <TableHead className="whitespace-nowrap">{t('table.abbr')}</TableHead>
              <TableHead>{t('table.fullTitle')}</TableHead>
              <TableHead className="whitespace-nowrap">{t('table.domain')}</TableHead>
              <TableHead className="whitespace-nowrap hidden lg:table-cell">{t('table.publisher')}</TableHead>
              <TableHead className="w-20">{t('table.link')}</TableHead>
              <TableHead className="w-40">{t('card.note')}</TableHead>
              <TableHead className="w-14 text-center">
                <Star className="mx-auto size-3.5" aria-hidden="true" />
                <span className="sr-only">{t('common.favorite')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map(e => (
              <TableRow key={e.id} className="transition-colors hover:bg-primary/5">
                <TableCell className="text-center"><LevelBadge level={e.ccf_level} label={`CCF ${e.ccf_level}`} /></TableCell>
                <TableCell className="font-semibold text-xs whitespace-nowrap">{e.ccf_abbr}</TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-normal [overflow-wrap:anywhere]">{e.ccf_full}</TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{formatDomain(e.ccf_domain, locale, locale === 'en')}</TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap hidden lg:table-cell">{formatPublisher(e.ccf_publisher, locale) || '-'}</TableCell>
                <TableCell>
                  {e.ccf_url && (
                    <a href={e.ccf_url} target="_blank" rel="noopener noreferrer"
                       onClick={(ev) => ev.stopPropagation()}
                       className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      DBLP <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </TableCell>
                <TableCell className="max-w-[200px]"><ConferenceNoteCell entry={e} deviceId={deviceId} /></TableCell>
                <TableCell className="text-center" onClick={(ev) => ev.stopPropagation()}>
                  <FavoriteStar entry={e} deviceId={deviceId} className="m-0 size-8 p-0 [&_svg]:size-4" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
