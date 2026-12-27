import type { EntryListItem } from '@/api/types'

export function wosStatusLabel(status: EntryListItem['wos_status']): string {
  switch (status) {
    case 'not_indexed': return '未被最新 JCR 收录'
    case 'partition_unavailable': return '暂无分区'
    case 'auth_required': return '状态待更新'
    case 'source_missing': return '状态待确认'
    case 'detail_not_found': return '详情待核对'
    default: return ''
  }
}

export function wosExplanation(entry: Pick<EntryListItem, 'wos_reason' | 'wos_zone'>) {
  const reason = entry.wos_reason?.trim()
  if (!reason || reason === 'partition_present') return undefined
  if (!/^[a-z_]+$/i.test(reason)) return reason
  if (entry.wos_zone) return undefined
  switch (reason) {
    case 'login_gate': return '来源需要登录后确认分区'
    case 'letpub_detail_not_found': return '暂无可核对的期刊详情'
    case 'wos_section_absent': return '来源未提供 JCR 分区栏目'
    case 'no_partition_data': return '来源未提供有效分区'
  }
}
