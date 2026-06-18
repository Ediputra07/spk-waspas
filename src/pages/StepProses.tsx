import { useMemo } from 'react'
import { useStore } from '@/store/useStore'
import { Button } from '@/components/ui/button'

export function StepProses() {
  const criteria = useStore((s) => s.criteria)
  const alternatives = useStore((s) => s.alternatives)
  const scores = useStore((s) => s.scores)
  const result = useStore((s) => s.result)
  const error = useStore((s) => s.error)
  const runProses = useStore((s) => s.runProses)
  const setStep = useStore((s) => s.setStep)

  // Validasi nilai > 0 sebelum proses (sama aturan dengan langkah Data).
  const invalidCount = useMemo(() => {
    const map: Record<string, Record<string, number>> = {}
    for (const sc of scores) (map[sc.alternativeId] ??= {})[sc.criteriaId] = sc.nilai
    let n = 0
    for (const a of alternatives)
      for (const c of criteria) {
        const v = map[a.id]?.[c.id]
        if (v === undefined || Number.isNaN(v) || v <= 0) n++
      }
    return n
  }, [alternatives, criteria, scores])

  const bisaHitung = alternatives.length >= 1 && criteria.length >= 2 && invalidCount === 0
  const namaById = useMemo(
    () => Object.fromEntries(alternatives.map((a) => [a.id, a.nama])),
    [alternatives],
  )

  function handleHitung() {
    runProses()
    // Pindah ke Hasil hanya bila sukses (store mengisi result, mengosongkan error).
    if (useStore.getState().result) setStep(4)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Langkah 4 — Proses</h2>
        <p className="text-sm text-slate-500">
          Jalankan perhitungan WASPAS (λ = 0.5) atas {alternatives.length} alternatif dan{' '}
          {criteria.length} kriteria. Bobot memakai ROC dari prioritas.
        </p>
      </div>

      <div className="rounded-md bg-slate-50 p-4 text-sm text-slate-600">
        <p className="font-mono">Q1 (WSM) = Σ (w·r)</p>
        <p className="font-mono">Q2 (WPM) = Π (r^w)</p>
        <p className="font-mono">Q = 0.5·Q1 + 0.5·Q2 → Q tertinggi = rank 1</p>
      </div>

      {!bisaHitung && (
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {invalidCount > 0
            ? `Ada ${invalidCount} nilai tidak valid (harus > 0). Perbaiki di langkah Data dulu.`
            : 'Butuh minimal 2 kriteria dan 1 alternatif.'}
        </p>
      )}

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Gagal menghitung: {error}
        </p>
      )}

      {result && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          Hasil tersedia. Peringkat 1:{' '}
          <strong>{namaById[result.results[0]?.alternativeId] ?? result.results[0]?.alternativeId}</strong>{' '}
          (Q = {result.results[0]?.q.toFixed(4)}).
        </p>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <Button variant="outline" onClick={() => setStep(2)}>
          ← Data
        </Button>
        <div className="flex gap-2">
          <Button onClick={handleHitung} disabled={!bisaHitung}>
            Hitung WASPAS
          </Button>
          {result && (
            <Button variant="outline" onClick={() => setStep(4)}>
              Lihat Hasil →
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
