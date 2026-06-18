import datasetRaw from '@/data/DATA_SPK_V4_2026.csv?raw'
import { AKREDITASI, parseDataset } from '@/lib/csv'
import type { Alternative, Criteria, Score } from './types'

/**
 * Konfigurasi kriteria awal (urutan prioritas FINAL).
 * id = kode kolom CSV agar pemetaan nilai konsisten.
 * Prioritas: C1 > C2 > C4 > C3 > C5.
 */
export const SEED_CRITERIA: Criteria[] = [
  { id: 'C1', nama: 'Akreditasi PT', tipe: 'benefit', prioritas: 1, scale: AKREDITASI },
  { id: 'C2', nama: 'Prodi Unggul', tipe: 'benefit', prioritas: 2 },
  { id: 'C4', nama: 'Biaya Hidup', tipe: 'cost', prioritas: 3 },
  { id: 'C3', nama: 'UKT Tertinggi', tipe: 'cost', prioritas: 4 },
  { id: 'C5', nama: 'Jenis Beasiswa', tipe: 'benefit', prioritas: 5 },
]

export interface SeedData {
  criteria: Criteria[]
  alternatives: Alternative[]
  scores: Score[]
}

/** Bangun state awal dari dataset CSV bundled. Semua hasilnya tetap editable. */
export function buildSeed(): SeedData {
  const rows = parseDataset(datasetRaw)
  const criteria = SEED_CRITERIA.map((c) => ({ ...c }))

  const alternatives: Alternative[] = []
  const scores: Score[] = []

  rows.forEach((row, i) => {
    const id = `alt-${i + 1}`
    alternatives.push({ id, nama: row.nama, jenis: row.jenis })
    for (const c of criteria) {
      scores.push({ alternativeId: id, criteriaId: c.id, nilai: row.values[c.id] })
    }
  })

  return { criteria, alternatives, scores }
}
