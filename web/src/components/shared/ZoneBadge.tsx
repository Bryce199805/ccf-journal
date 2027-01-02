import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/locale-context'
import { formatZoneBadgeLabel, formatZoneNumber } from '@/lib/i18n-data'

interface ZoneBadgeProps {
  zone: string
  label?: string
  variant?: 'cas' | 'xinrui' | 'jcr' | 'default'
  className?: string
}

/**
 * Extract zone number from strings like "1区", "2区", "Q1", "JCR1区", "中科院2区", "新锐3区", or just "1"
 */
function extractZoneNum(zone: string): string {
  // Try to find a single digit 1-4 in the string
  const match = zone.match(/([1-4])/)
  return match ? match[1] : ''
}

export function ZoneBadge({ zone, label, variant = 'default', className }: ZoneBadgeProps) {
  const { locale } = useLocale()
  const n = extractZoneNum(zone)

  let colorClass: string
  if (variant === 'xinrui') {
    colorClass = ['1', '2', '3', '4'].includes(n) ? `xinrui-${n}` : 'zone-n'
  } else if (variant === 'jcr') {
    colorClass = 'zone-jcr'
  } else {
    // CAS: solid/tinted zone colors
    colorClass = ['1', '2', '3', '4'].includes(n) ? `zone-${n}` : 'zone-n'
  }

  // Display text: show the zone label cleanly
  const displayText = variant === 'jcr' && n
    ? formatZoneBadgeLabel(zone, 'jcr', locale)
    : formatZoneNumber(zone.replace('中科院', '').replace('新锐', ''), locale)

  return (
    <span className={cn(
      'inline-flex items-center justify-center min-h-6 shrink-0 px-2 py-0.5 rounded-md text-xs font-semibold tracking-normal',
      colorClass,
      className
    )}>
      {label ?? displayText}
    </span>
  )
}

interface LevelBadgeProps {
  level: string
  className?: string
  label?: string
}

export function LevelBadge({ level, className, label }: LevelBadgeProps) {
  const colorClass = level === 'A' ? 'level-a' : level === 'B' ? 'level-b' : level === 'C' ? 'level-c' : ''
  return (
    <span className={cn(
      'inline-flex items-center justify-center min-h-6 shrink-0 min-w-[1.75rem] px-2 py-0.5 rounded-md text-xs font-bold tracking-wide',
      colorClass,
      className
    )}>
      {label ?? level}
    </span>
  )
}

interface TopBadgeProps {
  className?: string
}

export function TopBadge({ className }: TopBadgeProps) {
  return (
    <span className={cn(
      'inline-flex items-center justify-center badge-top min-h-6 shrink-0 px-1.5 rounded-md text-[10px] font-bold tracking-wide',
      className
    )}>
      TOP
    </span>
  )
}
