import { Stepper } from '@/components/Stepper'
import { StepKriteria } from '@/pages/StepKriteria'
import { StepBobotRoc } from '@/pages/StepBobotRoc'
import { Button } from '@/components/ui/button'
import { useStore } from '@/store/useStore'

function Placeholder({ judul }: { judul: string }) {
  return (
    <div className="rounded-md border border-dashed border-slate-300 p-8 text-center text-slate-500">
      <p className="font-medium text-slate-700">{judul}</p>
      <p className="text-sm">Langkah ini dibuat pada commit berikutnya.</p>
    </div>
  )
}

export default function App() {
  const step = useStore((s) => s.step)
  const reset = useStore((s) => s.reset)
  const nAlt = useStore((s) => s.alternatives.length)

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-8">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">SPK WASPAS-ROC</h1>
          <p className="text-sm text-slate-500">
            Perangkingan Perguruan Tinggi (PTN &amp; PTKIN) — metode WASPAS, pembobotan ROC.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (confirm('Reset semua data ke dataset awal (76 PT)? Perubahanmu akan hilang.')) {
              reset()
            }
          }}
        >
          Reset
        </Button>
      </header>

      <div className="mb-6">
        <Stepper />
      </div>

      <main className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {step === 0 && <StepKriteria />}
        {step === 1 && <StepBobotRoc />}
        {step === 2 && <Placeholder judul={`Langkah 3 — Data (${nAlt} alternatif tersimpan)`} />}
        {step === 3 && <Placeholder judul="Langkah 4 — Proses" />}
        {step === 4 && <Placeholder judul="Langkah 5 — Hasil" />}
      </main>

      <footer className="mt-6 text-center text-xs text-slate-400">
        Data tersimpan otomatis di browser (localStorage).
      </footer>
    </div>
  )
}
