import { STEPS, useStore } from '@/store/useStore'
import { cn } from '@/lib/utils'

export function Stepper() {
  const step = useStore((s) => s.step)
  const setStep = useStore((s) => s.setStep)

  return (
    <ol className="flex flex-wrap items-center gap-2">
      {STEPS.map((label, i) => {
        const active = i === step
        const done = i < step
        return (
          <li key={label} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep(i)}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors',
                active
                  ? 'bg-slate-900 text-white'
                  : done
                    ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    : 'text-slate-500 hover:bg-slate-100',
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold',
                  active ? 'bg-white text-slate-900' : 'bg-slate-300 text-slate-700',
                )}
              >
                {i + 1}
              </span>
              {label}
            </button>
            {i < STEPS.length - 1 && <span className="text-slate-300">→</span>}
          </li>
        )
      })}
    </ol>
  )
}
