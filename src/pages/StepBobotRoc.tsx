import { computeWeights } from '@/engine/waspas'
import { useStore } from '@/store/useStore'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

/** Format angka 4 desimal gaya Indonesia (koma desimal). */
function fmt(n: number): string {
  return n.toFixed(4).replace('.', ',')
}

export function StepBobotRoc() {
  const criteria = useStore((s) => s.criteria)
  const setStep = useStore((s) => s.setStep)

  const n = criteria.length
  const weights = computeWeights(
    criteria.map((c) => ({ id: c.id, tipe: c.tipe, prioritas: c.prioritas })),
  )
  const byId = Object.fromEntries(criteria.map((c) => [c.id, c]))
  const rows = [...weights].sort((a, b) => a.prioritas - b.prioritas)
  const total = weights.reduce((acc, w) => acc + w.weight, 0)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Langkah 2 — Bobot ROC</h2>
        <p className="text-sm text-slate-500">
          Bobot dihitung otomatis dari urutan prioritas memakai metode{' '}
          <strong>Rank Order Centroid (ROC)</strong>.
        </p>
      </div>

      <div className="rounded-md bg-slate-50 p-4 text-sm">
        <p className="font-medium text-slate-700">Formula ROC (n = {n} kriteria):</p>
        <p className="mt-1 font-mono text-slate-800">
          w(k) = (1/n) × Σ (1/i), untuk i = k..n
        </p>
        <p className="mt-1 text-slate-500">
          k = posisi prioritas (1 = paling penting). Total seluruh bobot = 1.
        </p>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">Prioritas</TableHead>
            <TableHead>Kriteria</TableHead>
            <TableHead className="w-28">Tipe</TableHead>
            <TableHead>Perhitungan</TableHead>
            <TableHead className="w-24 text-right">Bobot</TableHead>
            <TableHead className="w-48">Proporsi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((w) => {
            const k = w.prioritas
            const terms = Array.from({ length: n - k + 1 }, (_, idx) => `1/${k + idx}`)
            return (
              <TableRow key={w.id}>
                <TableCell className="text-center font-semibold">{k}</TableCell>
                <TableCell>{byId[w.id]?.nama ?? w.id}</TableCell>
                <TableCell>
                  <span
                    className={
                      w.tipe === 'benefit'
                        ? 'rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700'
                        : 'rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-700'
                    }
                  >
                    {w.tipe}
                  </span>
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-500">
                  (1/{n}) × ({terms.join(' + ')})
                </TableCell>
                <TableCell className="text-right font-mono font-semibold">{fmt(w.weight)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 rounded-full bg-slate-200">
                      <div
                        className="h-2 rounded-full bg-slate-900"
                        style={{ width: `${(w.weight * 100).toFixed(2)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right text-xs text-slate-500">
                      {(w.weight * 100).toFixed(1)}%
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
          <TableRow className="border-t-2 border-slate-300 font-semibold hover:bg-transparent">
            <TableCell colSpan={4} className="text-right">
              Total bobot
            </TableCell>
            <TableCell className="text-right font-mono">{fmt(total)}</TableCell>
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <Button variant="outline" onClick={() => setStep(0)}>
          ← Kembali ke Kriteria
        </Button>
        <Button onClick={() => setStep(2)}>Lanjut ke Data →</Button>
      </div>
    </div>
  )
}
