import { Search, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface EmptyStateProps {
  favorites?: boolean
  filtered?: boolean
  onReset: () => void
  onBrowse: () => void
  onBroadenSearch?: () => void
}

export function EmptyState({ favorites, filtered, onReset, onBrowse, onBroadenSearch }: EmptyStateProps) {
  const noFavorites = favorites && !filtered
  const Icon = noFavorites ? Star : Search
  const hint = noFavorites ? '点击条目上的星标，将感兴趣的期刊或会议保存在这里。' : '试试更短的关键词，或减少筛选条件。'
  const action = filtered ? '清除搜索和筛选' : '浏览全部目录'
  return (
    <div className="rounded-xl border border-dashed bg-card px-5 py-12 text-center" role="status">
      <Icon className="mx-auto mb-4 h-8 w-8 text-muted-foreground" />
      <h2 className="text-base font-semibold">{noFavorites ? '还没有收藏' : '没有匹配结果'}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {onBroadenSearch ? '没有完全匹配的简称。可保留关键词和其他筛选条件，再搜索名称、刊号和出版社。' : hint}
      </p>
      <Button className="mt-5" variant="outline" onClick={onBroadenSearch ?? (filtered ? onReset : onBrowse)}>
        {onBroadenSearch ? '恢复普通搜索' : action}
      </Button>
    </div>
  )
}
