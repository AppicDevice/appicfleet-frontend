import type { SVGProps } from 'react'
import {
  AccountingIcon,
  BuildingIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ChevronIcon,
  InvoiceIcon,
  InvestorsIcon,
  PurchaseOrderIcon,
  ReportsIcon,
  SettingsIcon,
} from '@/components/ui/icons'
import { cn } from '@/utils/cn'

type Tone = 'blue' | 'green' | 'teal' | 'slate'

const TONE_CLASS: Record<Tone, string> = {
  blue: 'bg-[#2F80ED] text-white',
  green: 'bg-[#27AE60] text-white',
  teal: 'bg-[#1ABC9C] text-white',
  slate: 'bg-[#5B6C8F] text-white',
}

function LockGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

function ScalesGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M12 3v18" />
      <path d="M5 7h14" />
      <path d="M7 7 4 13h6L7 7Z" />
      <path d="M17 7l-3 6h6l-3-6Z" />
    </svg>
  )
}

function ClockGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5l3 2" />
    </svg>
  )
}

const ICONS = {
  architecture: BuildingIcon,
  chart: PurchaseOrderIcon,
  journals: InvoiceIcon,
  approvals: CheckCircleIcon,
  accruals: ClockGlyph,
  depreciation: ReportsIcon,
  financing: InvestorsIcon,
  ledger: AccountingIcon,
  trialBalance: ScalesGlyph,
  periods: CalendarDaysIcon,
  close: LockGlyph,
  settings: SettingsIcon,
} as const

export type AccountingModuleIconName = keyof typeof ICONS

export function AccountingModuleIcon({
  name,
  tone,
  className,
}: {
  name: AccountingModuleIconName
  tone: Tone
  className?: string
}) {
  const Glyph = ICONS[name]
  return (
    <span
      className={cn(
        'inline-flex size-12 shrink-0 items-center justify-center rounded-full shadow-sm [&_svg]:size-[45%]',
        TONE_CLASS[tone],
        className,
      )}
      aria-hidden
    >
      <Glyph />
    </span>
  )
}

export function OpenPillArrow({ className }: { className?: string }) {
  return <ChevronIcon className={cn('size-3.5 rtl:rotate-180', className)} aria-hidden />
}
