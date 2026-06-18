/**
 * Engine WASPAS-ROC — LOGIKA MURNI.
 *
 * File ini TIDAK boleh meng-import React / UI apa pun. Semua fungsi di sini
 * deterministik dan bisa di-unit-test berdiri sendiri.
 *
 * Acuan formula ada di CLAUDE.md:
 *   ROC          : w(k) = (1/n) * Σ (1/i) untuk i = k..n   (k = posisi prioritas)
 *   Normalisasi  : benefit r = x/max(kolom) ; cost r = min(kolom)/x
 *   WASPAS       : Q1 (WSM) = Σ w·r ; Q2 (WPM) = Π r^w ; Q = λ·Q1 + (1-λ)·Q2
 *
 * Engine HANYA menerima angka. Konversi kualitatif → angka terjadi di luar.
 */

export type CriterionType = 'benefit' | 'cost';

/** Kriteria seperti yang dibutuhkan engine (subset dari model data global). */
export interface EngineCriterion {
  id: string;
  tipe: CriterionType;
  /** 1 = paling penting. Harus 1..n, unik. Dasar perhitungan bobot ROC. */
  prioritas: number;
}

/** Satu nilai (alternatif × kriteria). Nilai SELALU numerik dan harus > 0. */
export interface EngineScore {
  alternativeId: string;
  criteriaId: string;
  nilai: number;
}

export interface WaspasInput {
  criteria: EngineCriterion[];
  alternativeIds: string[];
  scores: EngineScore[];
  /** Faktor gabungan WSM/WPM. Default 0.5 sesuai acuan. */
  lambda?: number;
}

export interface CriterionWeight {
  id: string;
  tipe: CriterionType;
  prioritas: number;
  weight: number;
}

/** Hasil per-alternatif, termasuk rincian untuk transparansi perhitungan. */
export interface AlternativeResult {
  alternativeId: string;
  /** r_ij hasil normalisasi, per kriteria. */
  normalized: Record<string, number>;
  /** Suku WSM (w_j · r_ij) per kriteria — penjumlahannya = q1. */
  wsmTerms: Record<string, number>;
  /** Suku WPM (r_ij ^ w_j) per kriteria — perkaliannya = q2. */
  wpmTerms: Record<string, number>;
  q1: number;
  q2: number;
  q: number;
  rank: number;
}

export interface WaspasResult {
  lambda: number;
  weights: CriterionWeight[];
  /** matriks[alternativeId][criteriaId] = r_ij */
  normalizationMatrix: Record<string, Record<string, number>>;
  /** Diurutkan dari rank 1 (Q tertinggi) ke bawah. */
  results: AlternativeResult[];
}

/** Toleransi floating point untuk assert Σ bobot ≈ 1. */
const WEIGHT_SUM_TOLERANCE = 1e-9;

/**
 * Bobot ROC murni berdasarkan jumlah kriteria.
 * Mengembalikan array index ke-(k-1) = bobot untuk prioritas k (1-indexed).
 *   w(k) = (1/n) * Σ_{i=k..n} (1/i)
 */
export function rocWeights(n: number): number[] {
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`rocWeights: jumlah kriteria harus integer >= 1, diterima ${n}`);
  }
  const weights: number[] = [];
  for (let k = 1; k <= n; k++) {
    let sum = 0;
    for (let i = k; i <= n; i++) sum += 1 / i;
    weights.push(sum / n);
  }
  return weights;
}

/**
 * Hitung bobot ROC untuk tiap kriteria berdasarkan prioritasnya.
 * Memvalidasi bahwa prioritas membentuk himpunan 1..n yang unik.
 */
export function computeWeights(criteria: EngineCriterion[]): CriterionWeight[] {
  const n = criteria.length;
  if (n === 0) throw new Error('computeWeights: tidak ada kriteria.');

  const prioritas = criteria.map((c) => c.prioritas);
  const unique = new Set(prioritas);
  if (unique.size !== n) {
    throw new Error('computeWeights: prioritas kriteria harus unik.');
  }
  for (const p of prioritas) {
    if (!Number.isInteger(p) || p < 1 || p > n) {
      throw new Error(`computeWeights: prioritas harus 1..${n}, ditemukan ${p}.`);
    }
  }

  const base = rocWeights(n);
  const weights = criteria.map((c) => ({
    id: c.id,
    tipe: c.tipe,
    prioritas: c.prioritas,
    weight: base[c.prioritas - 1],
  }));

  assertWeightsSumToOne(weights.map((w) => w.weight));
  return weights;
}

/** Assert Σ bobot ≈ 1 (toleransi floating point kecil). */
export function assertWeightsSumToOne(weights: number[]): void {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > WEIGHT_SUM_TOLERANCE) {
    throw new Error(`Σ bobot harus = 1, tetapi = ${sum}`);
  }
}

/**
 * Normalisasi satu nilai.
 *   benefit: r = x / max(kolom)
 *   cost   : r = min(kolom) / x
 */
export function normalizeValue(
  value: number,
  columnMin: number,
  columnMax: number,
  tipe: CriterionType,
): number {
  return tipe === 'benefit' ? value / columnMax : columnMin / value;
}

/**
 * Jalankan WASPAS lengkap. Mengembalikan bobot, matriks normalisasi,
 * serta Q1/Q2/Q dan ranking per alternatif.
 */
export function runWaspas(input: WaspasInput): WaspasResult {
  const lambda = input.lambda ?? 0.5;
  if (lambda < 0 || lambda > 1) {
    throw new Error(`runWaspas: lambda harus di rentang [0,1], diterima ${lambda}`);
  }
  if (input.alternativeIds.length === 0) {
    throw new Error('runWaspas: tidak ada alternatif.');
  }

  const weights = computeWeights(input.criteria);

  // Bangun matriks nilai [alternatif][kriteria] dari scores (format long).
  const matrix = buildValueMatrix(input);

  // Min & max tiap kolom kriteria (untuk normalisasi).
  const colMin: Record<string, number> = {};
  const colMax: Record<string, number> = {};
  for (const c of input.criteria) {
    const column = input.alternativeIds.map((a) => matrix[a][c.id]);
    colMin[c.id] = Math.min(...column);
    colMax[c.id] = Math.max(...column);
  }

  const normalizationMatrix: Record<string, Record<string, number>> = {};
  const partial: Omit<AlternativeResult, 'rank'>[] = [];

  for (const a of input.alternativeIds) {
    const normalized: Record<string, number> = {};
    const wsmTerms: Record<string, number> = {};
    const wpmTerms: Record<string, number> = {};
    let q1 = 0;
    let q2 = 1;

    for (const w of weights) {
      const r = normalizeValue(matrix[a][w.id], colMin[w.id], colMax[w.id], w.tipe);
      normalized[w.id] = r;

      const wsm = w.weight * r;
      const wpm = Math.pow(r, w.weight);
      wsmTerms[w.id] = wsm;
      wpmTerms[w.id] = wpm;

      q1 += wsm;
      q2 *= wpm;
    }

    normalizationMatrix[a] = normalized;
    partial.push({
      alternativeId: a,
      normalized,
      wsmTerms,
      wpmTerms,
      q1,
      q2,
      q: lambda * q1 + (1 - lambda) * q2,
    });
  }

  // Ranking: Q tertinggi = rank 1.
  const sorted = [...partial].sort((x, y) => y.q - x.q);
  const results: AlternativeResult[] = sorted.map((r, i) => ({ ...r, rank: i + 1 }));

  return { lambda, weights, normalizationMatrix, results };
}

/**
 * Susun matriks nilai dari scores (format long), sekaligus memvalidasi
 * kelengkapan dan edge case nilai (harus > 0).
 */
function buildValueMatrix(input: WaspasInput): Record<string, Record<string, number>> {
  const altSet = new Set(input.alternativeIds);
  const critSet = new Set(input.criteria.map((c) => c.id));

  const matrix: Record<string, Record<string, number>> = {};
  for (const a of input.alternativeIds) matrix[a] = {};

  for (const s of input.scores) {
    if (!altSet.has(s.alternativeId)) continue;
    if (!critSet.has(s.criteriaId)) continue;

    if (!Number.isFinite(s.nilai)) {
      throw new Error(
        `Nilai tidak valid (bukan angka) untuk alternatif "${s.alternativeId}", kriteria "${s.criteriaId}".`,
      );
    }
    // Edge case wajib: nilai 0 merusak WPM (benefit → 0) & cost (min/0 → ∞).
    if (s.nilai <= 0) {
      throw new Error(
        `Nilai harus > 0. Ditemukan ${s.nilai} pada alternatif "${s.alternativeId}", kriteria "${s.criteriaId}".`,
      );
    }
    matrix[s.alternativeId][s.criteriaId] = s.nilai;
  }

  // Pastikan tidak ada sel kosong.
  for (const a of input.alternativeIds) {
    for (const c of input.criteria) {
      if (matrix[a][c.id] === undefined) {
        throw new Error(`Nilai hilang untuk alternatif "${a}", kriteria "${c.id}".`);
      }
    }
  }

  return matrix;
}
