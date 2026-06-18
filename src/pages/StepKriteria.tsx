import { useState } from 'react'
import { useStore } from '@/store/useStore'
import type { CriterionType } from '@/store/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export function StepKriteria() {
  const criteria = useStore((s) => s.criteria)
  const addCriteria = useStore((s) => s.addCriteria)
  const updateCriteria = useStore((s) => s.updateCriteria)
  const removeCriteria = useStore((s) => s.removeCriteria)
  const moveCriteria = useStore((s) => s.moveCriteria)
  const setStep = useStore((s) => s.setStep)

  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [newNama, setNewNama] = useState('')
  const [newTipe, setNewTipe] = useState<CriterionType>('benefit')

  const adaNamaKosong = criteria.some((c) => c.nama.trim() === '')
  const bisaLanjut = criteria.length >= 2 && !adaNamaKosong

  function handleAdd() {
    const nama = newNama.trim()
    if (!nama) return
    addCriteria(nama, newTipe)
    setNewNama('')
    setNewTipe('benefit')
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Langkah 1 — Kriteria</h2>
        <p className="text-sm text-slate-500">
          Atur kriteria, tipe (benefit/cost), dan prioritas. Seret baris (atau pakai tombol ↑ ↓)
          untuk mengubah urutan prioritas. <strong>1 = paling penting.</strong>
        </p>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10"></TableHead>
            <TableHead className="w-20">Prioritas</TableHead>
            <TableHead>Nama Kriteria</TableHead>
            <TableHead className="w-40">Tipe</TableHead>
            <TableHead className="w-28">Urutkan</TableHead>
            <TableHead className="w-20 text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {criteria.map((c, i) => (
            <TableRow
              key={c.id}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) moveCriteria(dragIndex, i)
                setDragIndex(null)
              }}
              className={dragIndex === i ? 'opacity-50' : undefined}
            >
              <TableCell className="cursor-grab text-center text-slate-400 select-none" title="Seret">
                ⠿
              </TableCell>
              <TableCell className="text-center font-semibold">{c.prioritas}</TableCell>
              <TableCell>
                <Input
                  value={c.nama}
                  onChange={(e) => updateCriteria(c.id, { nama: e.target.value })}
                  placeholder="Nama kriteria (wajib)"
                  aria-invalid={c.nama.trim() === ''}
                  className={c.nama.trim() === '' ? 'border-red-400' : undefined}
                />
              </TableCell>
              <TableCell>
                <Select
                  value={c.tipe}
                  onChange={(e) => updateCriteria(c.id, { tipe: e.target.value as CriterionType })}
                >
                  <option value="benefit">benefit</option>
                  <option value="cost">cost</option>
                </Select>
              </TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={i === 0}
                    onClick={() => moveCriteria(i, i - 1)}
                    aria-label="Naikkan prioritas"
                  >
                    ↑
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={i === criteria.length - 1}
                    onClick={() => moveCriteria(i, i + 1)}
                    aria-label="Turunkan prioritas"
                  >
                    ↓
                  </Button>
                </div>
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={criteria.length <= 2}
                  onClick={() => removeCriteria(c.id)}
                >
                  Hapus
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {/* Tambah kriteria baru */}
      <div className="flex flex-wrap items-end gap-2 rounded-md border border-dashed border-slate-300 p-3">
        <div className="flex-1 min-w-48">
          <label className="mb-1 block text-xs font-medium text-slate-500">Nama kriteria baru</label>
          <Input
            value={newNama}
            onChange={(e) => setNewNama(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="mis. Reputasi"
          />
        </div>
        <div className="w-40">
          <label className="mb-1 block text-xs font-medium text-slate-500">Tipe</label>
          <Select value={newTipe} onChange={(e) => setNewTipe(e.target.value as CriterionType)}>
            <option value="benefit">benefit</option>
            <option value="cost">cost</option>
          </Select>
        </div>
        <Button variant="outline" onClick={handleAdd} disabled={newNama.trim() === ''}>
          + Tambah
        </Button>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <p className="text-sm text-slate-500">
          {adaNamaKosong && <span className="text-red-600">Nama kriteria tidak boleh kosong. </span>}
          {criteria.length < 2 && <span className="text-red-600">Minimal 2 kriteria. </span>}
          Total {criteria.length} kriteria.
        </p>
        <Button onClick={() => setStep(1)} disabled={!bisaLanjut}>
          Hitung Bobot ROC →
        </Button>
      </div>
    </div>
  )
}
