import { useMemo, useState } from 'react'
import { useStore } from '@/store/useStore'
import type { Criteria } from '@/store/types'
import {
  autoMapColumns,
  buildFromMapping,
  readFileToRows,
  type ColumnMapping,
  type ParsedFile,
} from '@/lib/import'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

function isInvalid(v: number | undefined): boolean {
  return v === undefined || Number.isNaN(v) || v <= 0
}

/** Sel nilai: Select berlabel bila kriteria punya scale, selain itu Input number. */
function ValueCell({
  crit,
  value,
  onChange,
}: {
  crit: Criteria
  value: number | undefined
  onChange: (n: number) => void
}) {
  const bad = isInvalid(value)
  const cls = bad ? 'border-red-400 bg-red-50' : undefined

  if (crit.scale) {
    const known = Object.values(crit.scale).includes(value as number)
    return (
      <Select
        className={cls}
        value={known ? String(value) : ''}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {!known && <option value="">— pilih —</option>}
        {Object.entries(crit.scale)
          .sort((a, b) => b[1] - a[1])
          .map(([label, num]) => (
            <option key={label} value={num}>
              {label} ({num})
            </option>
          ))}
      </Select>
    )
  }

  return (
    <Input
      type="number"
      className={cls}
      value={value === undefined || Number.isNaN(value) ? '' : value}
      onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
    />
  )
}

export function StepData() {
  const criteria = useStore((s) => s.criteria)
  const alternatives = useStore((s) => s.alternatives)
  const scores = useStore((s) => s.scores)
  const setScore = useStore((s) => s.setScore)
  const addAlternative = useStore((s) => s.addAlternative)
  const updateAlternative = useStore((s) => s.updateAlternative)
  const removeAlternative = useStore((s) => s.removeAlternative)
  const setStep = useStore((s) => s.setStep)

  const [search, setSearch] = useState('')
  const [showImport, setShowImport] = useState(false)

  // Peta nilai [altId][critId] untuk lookup cepat.
  const scoreMap = useMemo(() => {
    const m: Record<string, Record<string, number>> = {}
    for (const sc of scores) {
      ;(m[sc.alternativeId] ??= {})[sc.criteriaId] = sc.nilai
    }
    return m
  }, [scores])

  // Validasi global (atas SEMUA alternatif, bukan hanya yang terfilter).
  const valueInvalid = useMemo(() => {
    let n = 0
    for (const a of alternatives) for (const c of criteria) if (isInvalid(scoreMap[a.id]?.[c.id])) n++
    return n
  }, [alternatives, criteria, scoreMap])
  const namaKosong = alternatives.filter((a) => a.nama.trim() === '').length
  const bisaLanjut =
    alternatives.length >= 1 && criteria.length >= 2 && valueInvalid === 0 && namaKosong === 0

  const filtered = alternatives.filter((a) =>
    a.nama.toLowerCase().includes(search.trim().toLowerCase()),
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Langkah 3 — Data</h2>
          <p className="text-sm text-slate-500">
            Isi nilai tiap PT per kriteria. Dua pilihan setara: edit manual di tabel, atau
            Import CSV/Excel. Semua nilai harus &gt; 0.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowImport((v) => !v)}>
            {showImport ? 'Tutup Import' : 'Import CSV/Excel'}
          </Button>
          <Button variant="outline" onClick={addAlternative}>
            + Tambah PT
          </Button>
        </div>
      </div>

      {showImport && <ImportPanel onDone={() => setShowImport(false)} />}

      <div className="flex items-center gap-3">
        <Input
          placeholder="Cari nama PT…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <span className="text-sm text-slate-500">
          {filtered.length} / {alternatives.length} PT
        </span>
      </div>

      <div className="max-h-[60vh] overflow-auto rounded-md border border-slate-200">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-slate-100 shadow-sm">
            <tr>
              <th className="px-2 py-2 text-left font-semibold text-slate-600">#</th>
              <th className="min-w-56 px-2 py-2 text-left font-semibold text-slate-600">Nama PT</th>
              <th className="px-2 py-2 text-left font-semibold text-slate-600">Jenis</th>
              {criteria.map((c) => (
                <th key={c.id} className="min-w-32 px-2 py-2 text-left font-semibold text-slate-600">
                  {c.nama}
                  <span className="ml-1 text-xs font-normal text-slate-400">({c.tipe})</span>
                </th>
              ))}
              <th className="px-2 py-2 text-right font-semibold text-slate-600">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((a, idx) => (
              <tr key={a.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-2 py-1 text-slate-400">{idx + 1}</td>
                <td className="px-2 py-1">
                  <Input
                    value={a.nama}
                    placeholder="Nama PT (wajib)"
                    className={a.nama.trim() === '' ? 'border-red-400 bg-red-50' : undefined}
                    onChange={(e) => updateAlternative(a.id, { nama: e.target.value })}
                  />
                </td>
                <td className="px-2 py-1">
                  <Select
                    value={a.jenis ?? 'PTN'}
                    onChange={(e) => updateAlternative(a.id, { jenis: e.target.value })}
                  >
                    <option value="PTN">PTN</option>
                    <option value="PTKIN">PTKIN</option>
                  </Select>
                </td>
                {criteria.map((c) => (
                  <td key={c.id} className="px-2 py-1">
                    <ValueCell
                      crit={c}
                      value={scoreMap[a.id]?.[c.id]}
                      onChange={(n) => setScore(a.id, c.id, n)}
                    />
                  </td>
                ))}
                <td className="px-2 py-1 text-right">
                  <Button variant="destructive" size="sm" onClick={() => removeAlternative(a.id)}>
                    Hapus
                  </Button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4 + criteria.length} className="px-2 py-6 text-center text-slate-400">
                  Tidak ada PT yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <p className="text-sm">
          {valueInvalid > 0 && (
            <span className="text-red-600">{valueInvalid} nilai tidak valid (harus &gt; 0). </span>
          )}
          {namaKosong > 0 && <span className="text-red-600">{namaKosong} nama PT kosong. </span>}
          {bisaLanjut && <span className="text-emerald-600">Semua data valid. </span>}
          Total {alternatives.length} PT × {criteria.length} kriteria.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setStep(1)}>
            ← Bobot ROC
          </Button>
          <Button onClick={() => setStep(3)} disabled={!bisaLanjut}>
            Lanjut ke Proses →
          </Button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel Import
// ---------------------------------------------------------------------------

function ImportPanel({ onDone }: { onDone: () => void }) {
  const criteria = useStore((s) => s.criteria)
  const alternatives = useStore((s) => s.alternatives)
  const replaceData = useStore((s) => s.replaceData)
  const appendData = useStore((s) => s.appendData)

  const [parsed, setParsed] = useState<ParsedFile | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [mode, setMode] = useState<'replace' | 'append'>('replace')
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const p = await readFileToRows(file)
      setParsed(p)
      setMapping(autoMapColumns(p.headers, criteria))
    } catch (e) {
      setParsed(null)
      setMapping(null)
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  function setCol(key: 'namaCol' | 'jenisCol', value: number | null) {
    setMapping((m) => (m ? { ...m, [key]: value } : m))
  }
  function setCritCol(critId: string, value: number | null) {
    setMapping((m) => (m ? { ...m, critCol: { ...m.critCol, [critId]: value } } : m))
  }

  const preview = useMemo(() => {
    if (!parsed || !mapping) return null
    return buildFromMapping({ headers: parsed.headers, rows: parsed.rows.slice(0, 5) }, mapping, criteria, 0)
  }, [parsed, mapping, criteria])

  function apply() {
    if (!parsed || !mapping) return
    const start = mode === 'append' ? alternatives.length : 0
    const built = buildFromMapping(parsed, mapping, criteria, start)
    if (mode === 'replace') replaceData(built.alternatives, built.scores)
    else appendData(built.alternatives, built.scores)
    onDone()
  }

  const colOptions = (current: number | null, onPick: (v: number | null) => void) => (
    <Select
      value={current === null ? '' : String(current)}
      onChange={(e) => onPick(e.target.value === '' ? null : Number(e.target.value))}
    >
      <option value="">— tidak dipetakan —</option>
      {parsed?.headers.map((h, i) => (
        <option key={i} value={i}>
          {h || `(kolom ${i + 1})`}
        </option>
      ))}
    </Select>
  )

  return (
    <div className="space-y-4 rounded-md border border-slate-300 bg-slate-50 p-4">
      <div className="flex items-center gap-3">
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="text-sm"
        />
        <span className="text-xs text-slate-500">CSV atau Excel (.xlsx) — dibaca sheet pertama.</span>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {parsed && mapping && (
        <>
          <p className="text-sm text-slate-600">
            Terbaca {parsed.rows.length} baris, {parsed.headers.length} kolom. Cocokkan kolom:
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-slate-600">Nama PT</span>
              {colOptions(mapping.namaCol, (v) => setCol('namaCol', v))}
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-slate-600">Jenis (opsional)</span>
              {colOptions(mapping.jenisCol, (v) => setCol('jenisCol', v))}
            </label>
            {criteria.map((c) => (
              <label key={c.id} className="text-sm">
                <span className="mb-1 block font-medium text-slate-600">
                  {c.nama} {c.scale && <span className="text-xs text-slate-400">(berlabel)</span>}
                </span>
                {colOptions(mapping.critCol[c.id] ?? null, (v) => setCritCol(c.id, v))}
              </label>
            ))}
          </div>

          {preview && (
            <div className="overflow-x-auto rounded border border-slate-200 bg-white">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Nama</th>
                    <th className="px-2 py-1 text-left">Jenis</th>
                    {criteria.map((c) => (
                      <th key={c.id} className="px-2 py-1 text-left">
                        {c.nama}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.alternatives.map((a) => (
                    <tr key={a.id} className="border-t border-slate-100">
                      <td className="px-2 py-1">{a.nama || <em className="text-red-500">kosong</em>}</td>
                      <td className="px-2 py-1">{a.jenis}</td>
                      {criteria.map((c) => {
                        const v = preview.scores.find(
                          (s) => s.alternativeId === a.id && s.criteriaId === c.id,
                        )?.nilai
                        const bad = isInvalid(v)
                        return (
                          <td key={c.id} className={`px-2 py-1 ${bad ? 'text-red-600' : ''}`}>
                            {v === undefined || Number.isNaN(v) ? '—' : v}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="px-2 py-1 text-xs text-slate-400">Pratinjau 5 baris pertama.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-1">
                <input
                  type="radio"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                />
                Ganti semua
              </label>
              <label className="flex items-center gap-1">
                <input type="radio" checked={mode === 'append'} onChange={() => setMode('append')} />
                Tambah ke data
              </label>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={onDone}>
                Batal
              </Button>
              <Button onClick={apply} disabled={mapping.namaCol === null}>
                Terapkan
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
