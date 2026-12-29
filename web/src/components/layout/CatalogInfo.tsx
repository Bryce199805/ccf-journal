import type { StatsResponse } from '@/api/types'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDataDate } from '@/lib/journal'
import { ExternalLink } from 'lucide-react'
import { useRef } from 'react'

export default function CatalogInfo({ stats, onClose }: { stats: StatsResponse; onClose: () => void }) {
  const previousFocus = useRef<HTMLElement | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const { coverage, journal_catalog: catalog, total_journals: total } = stats
  if (!coverage) return null
  const dates = [formatDataDate(coverage.first_scraped_at), formatDataDate(stats.data_updated_at)]
  const period = [...new Set(dates.filter(Boolean))].join(' 至 ')
  const checkedIF = formatDataDate(coverage.last_if_check)
  const checkedCAS = formatDataDate(coverage.last_cas_check)
  const rows = [
    { label: '影响因子', count: coverage.impact_factors, detail: [
      `${coverage.if_reviewed} 本核对了发布版，${coverage.previous_if} 本可对照上版 IF`,
      `${coverage.impact_factors - coverage.if_reviewed} 本发布版待核对，${total - coverage.impact_factors} 本暂无 IF。可在高级筛选中按核对状态查看。`,
      checkedIF && `最近核对 ${checkedIF}`,
    ] },
    { label: '中科院分区', count: coverage.cas_zones, detail: [
      `按各刊最近收录年份统计，${coverage.cas_reviewed} 本核对了小类`,
      checkedCAS && `最近核对 ${checkedCAS}`,
    ] },
    { label: 'JCR 分区', count: coverage.jcr_zones, detail: ['按各刊最高有效分区统计，指定学科后按该学科筛选'] },
  ]
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent className="min-w-0 grid-cols-1 gap-4 p-4 sm:p-6"
      onOpenAutoFocus={event => {
        previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        event.preventDefault()
        title.current?.focus({ preventScroll: true })
      }}
      onCloseAutoFocus={event => {
        if (!previousFocus.current?.isConnected) return
        event.preventDefault()
        previousFocus.current.focus({ preventScroll: true })
      }}>
      <DialogHeader>
        <DialogTitle ref={title} tabIndex={-1} className="outline-none">期刊数据说明</DialogTitle>
        <DialogDescription>当前目录共 {total} 本期刊，含 {stats.ccf_journals} 本 CCF 和 {stats.non_ccf_journals} 本非 CCF 期刊。</DialogDescription>
      </DialogHeader>
      {catalog && /^https?:\/\//i.test(catalog.officialAnnouncement) &&
        <a className="inline-flex min-h-7 w-fit flex-wrap items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
          href={catalog.officialAnnouncement} target="_blank" rel="noopener noreferrer">
          CCF {catalog.edition}目录公告 · {catalog.publishedAt}<ExternalLink aria-hidden="true" className="size-3.5" />
        </a>}
      <dl className="divide-y border-y">
        {rows.map(({ label, count, detail }) =>
          <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 py-3">
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-sm tabular-nums"><strong className="text-primary">{count}</strong> / {total} 本</dd>
            <dd className="col-span-full space-y-0.5 text-xs leading-relaxed text-muted-foreground">
              {detail.map(text => text && <p key={text}>{text}</p>)}
            </dd>
          </div>)}
      </dl>
      <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
        <p className="flex flex-wrap gap-x-2 text-sm font-medium text-foreground">
          指标采集日期{period && <span className="whitespace-nowrap tabular-nums">{period}</span>}
        </p>
        <p>{coverage.older_than_90_days} 本采集已超过 90 天，{total - coverage.scraped} 本暂无采集日期。单独核对 IF 和小类分区时，其他指标沿用原采集日期。</p>
        <p>日期均为北京时间。覆盖数不含历史条目，会议仅展示本地已收录的 {stats.total_conferences} 条记录。</p>
      </div>
    </DialogContent>
  </Dialog>
}
