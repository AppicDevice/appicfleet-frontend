import { Link } from 'react-router'
import { ArrowLeftIcon } from '@/components/ui/icons'
import { cn } from '@/utils/cn'

type BackLinkProps = {
  to: string
  label: string
  className?: string
}

/** Arrow back control used on detail/sub pages (same pattern as vehicle view). */
export function BackLink({ to, label, className }: BackLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        'text-brand hover:text-brand-strong inline-flex items-center gap-1.5 text-sm font-medium',
        className,
      )}
    >
      <ArrowLeftIcon className="size-4 rtl:rotate-180" />
      {label}
    </Link>
  )
}
