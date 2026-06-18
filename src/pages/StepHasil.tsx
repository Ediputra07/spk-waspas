import { useMemo, useState } from 'react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStore } from '@/store/useStore'
import { exportExcel } from '@/lib/export'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'

/** 4 desimal gaya Indonesia (koma). */
function f4(n: number): string {
  return n.toFixed(4).replace('.', ',')
}

type JenisFilter = 'all' | 'PTN' | 'PTKIN'

export function StepHasil() {
  const criteria = useStore((s) => s.criteria)
  const alternatives = useStore((s) => s.alternatives)
  const scores = useStore((s) => s.scores)
  const result = useStore((s) => s.result)
  const setStep = useStore((s) => s.setStep)

  const [filter, setFilter] = useState<JenisFilter>('all')

  const namaById = useMemo(
    () => Object.fromEntries(alternatives.map((a) => [a.id, a.nama])),
    [alternatives],
  )
  const jenisById = useMemo(
    () => Object.fromEntries(alternatives.map((a) => [a.id, a.jenis ?? '-'])),
    [alternatives],
  )
  const critOrder = useMemo(
    () => [...criteria].sort((a, b) => a.prioritas - b.prioritas),
    [criteria],
  )

  // Pembagi normalisasi per kriteria: benefit = max kolom, cost = min kolom.
  const divisor = useMemo(() => {
    const byCrit: Record<string, number[]> = {}
    for (const s of scores) (byCrit[s.criteriaId] ??= []).push(s.nilai)
    const out: Record<string, { val: number; label: string }> = {}
    for (const c of criteria) {
      const vals = byCrit[c.id] ?? []
      out[c.id] =
        c.tipe === 'benefit'
          ? { val: Math.max(...vals), label: 'max' }
          : { val: Math.min(...vals), label: 'min' }
    }
    return out
  }, [criteria, scores])

  const weightById = useMemo(
    () => Object.fromEntries((result?.weights ?? []).map((w) => [w.id, w.weight])),
    [result],
  )

  const [selectedAlt, setSelectedAlt] = useState<string | null>(null)

  if (!result) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Langkah 5 — Hasil</h2>
        <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
          Belum ada hasil. Jalankan perhitungan di langkah Proses dulu.
        </p>
        <Button onClick={() => setStep(3)}>← Ke Proses</Button>
      </div>
    )
  }

  const ranked = result.results
  const best = ranked[0]
  const bestPtkin = ranked.find((r) => jenisById[r.alternativeId] === 'PTKIN')
  const filtered = ranked.filter((r) =>
    filter === 'all' ? true : jenisById[r.alternativeId] === filter,
  )

  const breakdownId = selectedAlt ?? best.alternativeId
  const breakdown = ranked.find((r) => r.alternativeId === breakdownId) ?? best

  const chartData = ranked.slice(0, 15).map((r) => ({
    nama: namaById[r.alternativeId] ?? r.alternativeId,
    q: Number(r.q.toFixed(4)),
    rank: r.rank,
  }))

  return (
    <div className="print-area space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Langkah 5 — Hasil</h2>
          <p className="text-sm text-slate-500">
            Peringkat WASPAS (λ = {result.lambda}). Q tertinggi = terbaik.
          </p>
        </div>
        <div className="no-print flex gap-2">
          <Button
            variant="outline"
            onClick={() => exportExcel({ criteria, alternatives, scores, result })}
          >
            Export Excel
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            Export PDF
          </Button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Jumlah Alternatif" value={String(ranked.length)} sub={`${criteria.length} kriteria`} />
        <StatCard
          label="Peringkat 1"
          value={namaById[best.alternativeId] ?? best.alternativeId}
          sub={`Q = ${f4(best.q)}`}
        />
        <StatCard
          label="PTKIN Terbaik"
          value={bestPtkin ? namaById[bestPtkin.alternativeId] ?? bestPtkin.alternativeId : '—'}
          sub={bestPtkin ? `Rank #${bestPtkin.rank} · Q = ${f4(bestPtkin.q)}` : 'tidak ada PTKIN'}
        />
      </div>

      {/* Bobot ROC ringkas (ikut tercetak) */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">Bobot Kriteria (ROC)</h3>
        <table className="w-full border-collapse text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="border-b border-slate-200 px-3 py-2">Prioritas</th>
              <th className="border-b border-slate-200 px-3 py-2">Kriteria</th>
              <th className="border-b border-slate-200 px-3 py-2">Tipe</th>
              <th className="border-b border-slate-200 px-3 py-2 text-right">Bobot</th>
            </tr>
          </thead>
          <tbody>
            {[...result.weights]
              .sort((a, b) => a.prioritas - b.prioritas)
              .map((w) => (
                <tr key={w.id}>
                  <td className="border-b border-slate-100 px-3 py-1.5 text-center">{w.prioritas}</td>
                  <td className="border-b border-slate-100 px-3 py-1.5">
                    {criteria.find((c) => c.id === w.id)?.nama ?? w.id}
                  </td>
                  <td className="border-b border-slate-100 px-3 py-1.5">{w.tipe}</td>
                  <td className="border-b border-slate-100 px-3 py-1.5 text-right font-mono">
                    {f4(w.weight)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      {/* Filter + Ranking */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Tabel Ranking</h3>
          <div className="no-print flex gap-1">
            {(['all', 'PTN', 'PTKIN'] as const).map((opt) => (
              <Button
                key={opt}
                size="sm"
                variant={filter === opt ? 'default' : 'outline'}
                onClick={() => setFilter(opt)}
              >
                {opt === 'all' ? 'Semua' : opt}
              </Button>
            ))}
          </div>
        </div>
        <div className="max-h-[55vh] overflow-auto rounded-md border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-slate-100 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Rank</th>
                <th className="px-3 py-2">Alternatif</th>
                <th className="px-3 py-2">Jenis</th>
                <th className="px-3 py-2 text-right">Q1 (WSM)</th>
                <th className="px-3 py-2 text-right">Q2 (WPM)</th>
                <th className="px-3 py-2 text-right">Q</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr
                  key={r.alternativeId}
                  className={
                    r.rank <= 3
                      ? 'border-t border-slate-100 bg-amber-50 font-medium'
                      : 'border-t border-slate-100'
                  }
                >
                  <td className="px-3 py-1.5 text-center">{r.rank}</td>
                  <td className="px-3 py-1.5">{namaById[r.alternativeId] ?? r.alternativeId}</td>
                  <td className="px-3 py-1.5">{jenisById[r.alternativeId]}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{f4(r.q1)}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{f4(r.q2)}</td>
                  <td className="px-3 py-1.5 text-right font-mono font-semibold">{f4(r.q)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Chart Top 15 */}
      <section className="no-print space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">Nilai Q — 15 Teratas</h3>
        <div style={{ height: chartData.length * 30 + 20 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ left: 16, right: 24 }}>
              <XAxis type="number" domain={[0, 'dataMax']} tickFormatter={(v) => v.toFixed(2)} />
              <YAxis type="category" dataKey="nama" width={210} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => f4(Number(v))} />
              <Bar dataKey="q" radius={[0, 3, 3, 0]}>
                {chartData.map((d) => (
                  <Cell key={d.nama} fill={d.rank <= 3 ? '#d97706' : '#0f172a'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Matriks Normalisasi */}
      <section className="no-print space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">Matriks Normalisasi (r_ij)</h3>
        <p className="text-xs text-slate-500">
          benefit: r = x / max kolom &nbsp;·&nbsp; cost: r = min kolom / x
        </p>
        <div className="max-h-[55vh] overflow-auto rounded-md border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-slate-100 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Alternatif</th>
                {critOrder.map((c) => (
                  <th key={c.id} className="px-3 py-2 text-right">
                    <div>{c.nama}</div>
                    <div className="text-xs font-normal text-slate-400">
                      {c.tipe} · {divisor[c.id].label} = {divisor[c.id].val.toLocaleString('id-ID')}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ranked.map((r) => (
                <tr key={r.alternativeId} className="border-t border-slate-100">
                  <td className="px-3 py-1.5">{namaById[r.alternativeId] ?? r.alternativeId}</td>
                  {critOrder.map((c) => (
                    <td key={c.id} className="px-3 py-1.5 text-right font-mono">
                      {f4(r.normalized[c.id])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Breakdown per alternatif */}
      <section className="no-print space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-700">Detail Perhitungan</h3>
          <Select
            className="max-w-md"
            value={breakdownId}
            onChange={(e) => setSelectedAlt(e.target.value)}
          >
            {ranked.map((r) => (
              <option key={r.alternativeId} value={r.alternativeId}>
                #{r.rank} — {namaById[r.alternativeId] ?? r.alternativeId}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Q1 */}
          <div className="rounded-md border border-slate-200 p-3">
            <p className="mb-2 text-sm font-semibold text-slate-700">Q1 — WSM (Σ w·r)</p>
            <table className="w-full border-collapse text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="border-b border-slate-200 px-2 py-1">Kriteria</th>
                  <th className="border-b border-slate-200 px-2 py-1 text-right">w</th>
                  <th className="border-b border-slate-200 px-2 py-1 text-right">r</th>
                  <th className="border-b border-slate-200 px-2 py-1 text-right">w·r</th>
                </tr>
              </thead>
              <tbody>
                {critOrder.map((c) => (
                  <tr key={c.id}>
                    <td className="border-b border-slate-100 px-2 py-1">{c.nama}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-mono">
                      {f4(weightById[c.id])}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-mono">
                      {f4(breakdown.normalized[c.id])}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-mono">
                      {f4(breakdown.wsmTerms[c.id])}
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="px-2 py-1" colSpan={3}>
                    Jumlah = Q1
                  </td>
                  <td className="px-2 py-1 text-right font-mono">{f4(breakdown.q1)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Q2 */}
          <div className="rounded-md border border-slate-200 p-3">
            <p className="mb-2 text-sm font-semibold text-slate-700">Q2 — WPM (Π r^w)</p>
            <table className="w-full border-collapse text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="border-b border-slate-200 px-2 py-1">Kriteria</th>
                  <th className="border-b border-slate-200 px-2 py-1 text-right">r</th>
                  <th className="border-b border-slate-200 px-2 py-1 text-right">w</th>
                  <th className="border-b border-slate-200 px-2 py-1 text-right">r^w</th>
                </tr>
              </thead>
              <tbody>
                {critOrder.map((c) => (
                  <tr key={c.id}>
                    <td className="border-b border-slate-100 px-2 py-1">{c.nama}</td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-mono">
                      {f4(breakdown.normalized[c.id])}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-mono">
                      {f4(weightById[c.id])}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-1 text-right font-mono">
                      {f4(breakdown.wpmTerms[c.id])}
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="px-2 py-1" colSpan={3}>
                    Hasil kali = Q2
                  </td>
                  <td className="px-2 py-1 text-right font-mono">{f4(breakdown.q2)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <p className="rounded-md bg-slate-50 p-3 text-sm">
          <span className="font-mono">
            Q = 0,5 × {f4(breakdown.q1)} + 0,5 × {f4(breakdown.q2)} ={' '}
            <strong>{f4(breakdown.q)}</strong>
          </span>
        </p>
      </section>

      <div className="no-print flex items-center justify-between border-t border-slate-200 pt-4">
        <Button variant="outline" onClick={() => setStep(3)}>
          ← Proses
        </Button>
      </div>
    </div>
  )
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 truncate text-lg font-bold text-slate-900" title={value}>
        {value}
      </p>
      <p className="text-sm text-slate-500">{sub}</p>
    </div>
  )
}
