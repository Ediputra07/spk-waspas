/** Tipe domain UI (struktur "long" sesuai CLAUDE.md). Terpisah dari tipe engine. */

export type CriterionType = 'benefit' | 'cost'

export interface Criteria {
  id: string
  nama: string
  tipe: CriterionType
  /** 1 = paling penting (dasar ROC). Harus unik 1..n. */
  prioritas: number
}

export interface Alternative {
  id: string
  nama: string
  jenis?: string // 'PTN' | 'PTKIN'
}

export interface Score {
  alternativeId: string
  criteriaId: string
  nilai: number // SELALU numerik
}
