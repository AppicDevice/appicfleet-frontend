import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export function Table({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
      <table
        className={cn(
          'w-full min-w-[48rem] border-collapse text-start text-xs sm:text-sm',
          className,
        )}
      >
        {children}
      </table>
    </div>
  )
}

export function THead({
  children,
  variant = 'default',
}: {
  children: ReactNode
  variant?: 'default' | 'fleet'
}) {
  return (
    <thead
      className={cn(
        'text-xs tracking-wide uppercase',
        variant === 'fleet'
          ? 'bg-brand text-white'
          : 'border-line text-muted border-b',
      )}
    >
      {children}
    </thead>
  )
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-line divide-y">{children}</tbody>
}

export function TR({ children }: { children: ReactNode }) {
  return <tr>{children}</tr>
}

export function TH({
  children,
  className,
  variant = 'default',
}: {
  children: ReactNode
  className?: string
  variant?: 'default' | 'fleet'
}) {
  return (
    <th
      className={cn(
        'px-4 py-3 text-start align-middle font-medium whitespace-nowrap',
        variant === 'fleet' ? 'text-white' : undefined,
        className,
      )}
    >
      {children}
    </th>
  )
}

export function TD({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <td className={cn('text-ink px-4 py-3 text-start align-middle break-words', className)}>
      {children}
    </td>
  )
}
