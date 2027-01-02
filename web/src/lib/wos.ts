import type { EntryListItem } from '@/api/types'
import type { Locale } from './i18n'

export function wosStatusLabel(status: EntryListItem['wos_status'], locale: Locale = 'zh'): string {
  switch (status) {
    case 'not_indexed': return locale === 'en' ? 'Not in latest JCR' : '未被最新 JCR 收录'
    case 'partition_unavailable': return locale === 'en' ? 'No quartile' : '暂无分区'
    case 'auth_required': return locale === 'en' ? 'Status pending' : '状态待更新'
    case 'source_missing': return locale === 'en' ? 'Unverified' : '状态待确认'
    case 'detail_not_found': return locale === 'en' ? 'Details pending' : '详情待核对'
    default: return ''
  }
}

export function wosExplanation(entry: Pick<EntryListItem, 'wos_reason' | 'wos_zone'>, locale: Locale = 'zh') {
  const reason = entry.wos_reason?.trim()
  if (!reason || reason === 'partition_present') return undefined
  if (!/^[a-z_]+$/i.test(reason)) return reason
  if (entry.wos_zone) return undefined
  switch (reason) {
    case 'not_in_latest_jcr': return locale === 'en' ? 'Not indexed in the latest JCR release' : '未被最新 JCR 收录'
    case 'login_gate': return locale === 'en' ? 'Source requires sign-in to verify quartile' : '来源需要登录后确认分区'
    case 'letpub_detail_not_found': return locale === 'en' ? 'No verifiable journal details available yet' : '暂无可核对的期刊详情'
    case 'wos_section_absent': return locale === 'en' ? 'Source does not list a JCR quartile section' : '来源未提供 JCR 分区栏目'
    case 'no_partition_data': return locale === 'en' ? 'Source provides no valid quartile data' : '来源未提供有效分区'
  }
}
