import type { SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/** Select native, dibungkus gaya shadcn agar ringan & andal. */
export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}
