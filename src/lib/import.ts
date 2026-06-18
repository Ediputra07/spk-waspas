import * as XLSX from 'xlsx'
import { normalizeHeader, parseNumber, splitCsv } from '@/lib/csv'
import type { Alternative, Criteria, Score } from '@/store/types'

/** Hasil baca file mentah: baris 0 = header. */
export interface ParsedFile {
  headers: string[]
  rows: string[][]
}

/** Baca .csv (papaparse) atau .xlsx/.xls (SheetJS, sheet pertama) → baris teks. */
export async function readFileToRows(file: File): Promise<ParsedFile> {
  const isExcel = /\.(xlsx|xls)$/i.test(file.name)
  let matrix: string[][]

  if (isExcel) {
    const buf = await file.arrayBuffer()
    const wb = XLSX.read(buf, { type: 'array' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    matrix = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' })
  } else {
    const text = await file.text()
    matrix = splitCsv(text)
  }

  const nonEmpty = matrix.filter((r) => r.some((c) => String(c ?? '').trim() !== ''))
  if (nonEmpty.length < 2) throw new Error('File tidak punya header + minimal 1 baris data.')

  const headers = nonEmpty[0].map((h) => String(h ?? '').trim())
  const rows = nonEmpty.slice(1).map((r) => headers.map((_, i) => String(r[i] ?? '').trim()))
  return { headers, rows }
}

export interface ColumnMapping {
  namaCol: number | null
  jenisCol: number | null
  /** criteriaId → index kolom sumber (null = belum dipetakan). */
  critCol: Record<string, number | null>
}

/** Cocokkan kolom file ke kriteria store secara otomatis, berdasarkan nama. */
export function autoMapColumns(headers: string[], criteria: Criteria[]): ColumnMapping {
  const norm = headers.map((h) => normalizeHeader(h).toLowerCase())

  const findBy = (pred: (h: string) => boolean) => {
    const i = norm.findIndex(pred)
    return i === -1 ? null : i
  }

  const namaCol = findBy((h) => h.includes('nama'))
  const jenisCol = findBy((h) => h.startsWith('jenis') || h.includes('jenis pt'))

  const critCol: Record<string, number | null> = {}
  for (const c of criteria) {
    const id = c.id.toLowerCase()
    const nama = c.nama.toLowerCase()
    critCol[c.id] =
      findBy((h) => h === id || h.startsWith(id + ' ') || h.startsWith(id + ' -') || h.startsWith(id + '-')) ??
      findBy((h) => h.includes(nama) || nama.includes(h))
  }
  return { namaCol, jenisCol, critCol }
}

export interface BuiltData {
  alternatives: Alternative[]
  scores: Score[]
}

/**
 * Bangun alternatif + nilai dari baris terpetakan.
 * Kriteria dengan `scale` mengubah label teks → angka; lainnya parse angka.
 * Nilai tak terbaca → NaN (akan ditandai invalid oleh validasi langkah Data).
 */
export function buildFromMapping(
  parsed: ParsedFile,
  mapping: ColumnMapping,
  criteria: Criteria[],
  startIndex: number,
): BuiltData {
  const alternatives: Alternative[] = []
  const scores: Score[] = []

  parsed.rows.forEach((row, r) => {
    const id = `imp-${startIndex + r + 1}-${Date.now().toString(36)}`
    const nama = mapping.namaCol !== null ? row[mapping.namaCol] : ''
    const jenis = mapping.jenisCol !== null ? row[mapping.jenisCol] : 'PTN'
    alternatives.push({ id, nama, jenis: jenis || 'PTN' })

    for (const c of criteria) {
      const col = mapping.critCol[c.id]
      let nilai = NaN
      if (col !== null && col !== undefined) {
        const raw = (row[col] ?? '').trim()
        if (c.scale) {
          nilai = c.scale[raw] ?? parseNumber(raw)
        } else {
          nilai = parseNumber(raw)
        }
      }
      scores.push({ alternativeId: id, criteriaId: c.id, nilai })
    }
  })

  return { alternatives, scores }
}
