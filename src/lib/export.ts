import * as XLSX from 'xlsx'
import type { WaspasResult } from '@/engine/waspas'
import type { Alternative, Criteria, Score } from '@/store/types'

interface ExportArgs {
  criteria: Criteria[]
  alternatives: Alternative[]
  scores: Score[]
  result: WaspasResult
}

/**
 * Ekspor hasil ke Excel multi-sheet: Data, Bobot ROC, Matriks Normalisasi,
 * Ranking. Memakai output engine apa adanya (tidak menghitung ulang).
 */
export function exportExcel({ criteria, alternatives, scores, result }: ExportArgs): void {
  const critOrder = [...criteria].sort((a, b) => a.prioritas - b.prioritas)
  const critById = Object.fromEntries(criteria.map((c) => [c.id, c]))
  const namaById = Object.fromEntries(alternatives.map((a) => [a.id, a.nama]))
  const jenisById = Object.fromEntries(alternatives.map((a) => [a.id, a.jenis ?? '']))

  const scoreMap: Record<string, Record<string, number>> = {}
  for (const s of scores) (scoreMap[s.alternativeId] ??= {})[s.criteriaId] = s.nilai

  const wb = XLSX.utils.book_new()

  // Sheet 1: Data (nilai mentah numerik).
  const dataAoa: (string | number)[][] = [
    ['Nama', 'Jenis', ...critOrder.map((c) => c.nama)],
    ...alternatives.map((a) => [
      a.nama,
      a.jenis ?? '',
      ...critOrder.map((c) => scoreMap[a.id]?.[c.id] ?? ''),
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dataAoa), 'Data')

  // Sheet 2: Bobot ROC.
  const bobotAoa: (string | number)[][] = [
    ['Prioritas', 'Kriteria', 'Tipe', 'Bobot'],
    ...[...result.weights]
      .sort((a, b) => a.prioritas - b.prioritas)
      .map((w) => [w.prioritas, critById[w.id]?.nama ?? w.id, w.tipe, w.weight]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bobotAoa), 'Bobot ROC')

  // Sheet 3: Matriks Normalisasi (r_ij), urut rank.
  const normAoa: (string | number)[][] = [
    ['Rank', 'Nama', ...critOrder.map((c) => c.nama)],
    ...result.results.map((r) => [
      r.rank,
      namaById[r.alternativeId] ?? r.alternativeId,
      ...critOrder.map((c) => r.normalized[c.id]),
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(normAoa), 'Matriks Normalisasi')

  // Sheet 4: Ranking (Q1/Q2/Q).
  const rankAoa: (string | number)[][] = [
    ['Rank', 'Nama', 'Jenis', 'Q1 (WSM)', 'Q2 (WPM)', 'Q'],
    ...result.results.map((r) => [
      r.rank,
      namaById[r.alternativeId] ?? r.alternativeId,
      jenisById[r.alternativeId] ?? '',
      r.q1,
      r.q2,
      r.q,
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rankAoa), 'Ranking')

  XLSX.writeFile(wb, 'hasil-waspas.xlsx')
}
