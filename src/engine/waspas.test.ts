import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import {
  assertWeightsSumToOne,
  computeWeights,
  normalizeValue,
  rocWeights,
  runWaspas,
  type EngineCriterion,
  type EngineScore,
  type WaspasInput,
} from './waspas';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Helper: muat dataset ground-truth dari CSV "wide" lalu ubah ke format engine.
// ---------------------------------------------------------------------------

/** Konversi kualitatif Akreditasi BAN-PT → angka (terjadi DI LUAR engine). */
const AKREDITASI: Record<string, number> = {
  Unggul: 3,
  'Baik Sekali': 2,
  Baik: 1,
};

/** "20,000,000" → 20000000 */
function parseNumber(raw: string): number {
  return Number(raw.replace(/[,\s]/g, ''));
}

/** Ratakan newline/spasi ganda agar nama kolom multi-baris bisa dicocokkan. */
function normalizeHeader(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

// Urutan prioritas FINAL (1 = paling penting): C1, C2, C4, C3, C5.
const GROUND_TRUTH_CRITERIA: EngineCriterion[] = [
  { id: 'C1', tipe: 'benefit', prioritas: 1 }, // Akreditasi
  { id: 'C2', tipe: 'benefit', prioritas: 2 }, // Prodi Unggul
  { id: 'C4', tipe: 'cost', prioritas: 3 }, // Biaya Hidup
  { id: 'C3', tipe: 'cost', prioritas: 4 }, // UKT Tertinggi
  { id: 'C5', tipe: 'benefit', prioritas: 5 }, // Jenis Beasiswa
];

interface GroundTruth {
  input: WaspasInput;
  /** 'PTN' | 'PTKIN' per nama alternatif — untuk pelaporan, bukan dipakai engine. */
  jenisById: Record<string, string>;
}

function loadGroundTruth(): GroundTruth {
  const csvPath = resolve(__dirname, '../data/DATA_SPK_V4_2026.csv');
  // Buang BOM (U+FEFF) di awal file sebelum parsing.
  const file = readFileSync(csvPath, 'utf-8');
  const raw = file.charCodeAt(0) === 0xfeff ? file.slice(1) : file;
  const parsed = Papa.parse<string[]>(raw, { skipEmptyLines: true });
  const rows = parsed.data;

  // Baris 0 = header (multi-baris dalam kutip → sudah digabung jadi 1 baris oleh papaparse).
  // Cocokkan kolom berdasarkan NAMA yang sudah dinormalkan, bukan asumsi posisi.
  const header = rows[0].map(normalizeHeader);
  const findCol = (predicate: (h: string) => boolean, label: string): number => {
    const idx = header.findIndex(predicate);
    if (idx === -1) throw new Error(`Kolom "${label}" tidak ditemukan di header: ${header.join(' | ')}`);
    return idx;
  };
  const iNama = findCol((h) => /^Nama Perguruan Tinggi/i.test(h), 'Nama');
  const iJenis = findCol((h) => /^Jenis/i.test(h), 'Jenis PT');
  const iC1 = findCol((h) => /^C1\b/.test(h), 'C1');
  const iC2 = findCol((h) => /^C2\b/.test(h), 'C2');
  const iC3 = findCol((h) => /^C3\b/.test(h), 'C3');
  const iC4 = findCol((h) => /^C4\b/.test(h), 'C4');
  const iC5 = findCol((h) => /^C5\b/.test(h), 'C5');

  const dataRows = rows.slice(1).filter((r) => r[iNama] && r[iNama].trim().length > 0);

  const alternativeIds: string[] = [];
  const scores: EngineScore[] = [];
  const jenisById: Record<string, string> = {};

  for (const r of dataRows) {
    const nama = r[iNama].trim();
    alternativeIds.push(nama);
    jenisById[nama] = r[iJenis].trim();

    const c1 = AKREDITASI[r[iC1].trim()];
    if (c1 === undefined) throw new Error(`Akreditasi tidak dikenal: "${r[iC1]}" (${nama})`);

    scores.push(
      { alternativeId: nama, criteriaId: 'C1', nilai: c1 },
      { alternativeId: nama, criteriaId: 'C2', nilai: parseNumber(r[iC2]) },
      { alternativeId: nama, criteriaId: 'C3', nilai: parseNumber(r[iC3]) },
      { alternativeId: nama, criteriaId: 'C4', nilai: parseNumber(r[iC4]) },
      { alternativeId: nama, criteriaId: 'C5', nilai: parseNumber(r[iC5]) },
    );
  }

  return { input: { criteria: GROUND_TRUTH_CRITERIA, alternativeIds, scores }, jenisById };
}

// ---------------------------------------------------------------------------
// 1. Bobot ROC
// ---------------------------------------------------------------------------

describe('ROC weights', () => {
  it('rocWeights(5) cocok dengan tabel acuan CLAUDE.md', () => {
    const w = rocWeights(5);
    expect(w[0]).toBeCloseTo(0.4567, 4);
    expect(w[1]).toBeCloseTo(0.2567, 4);
    expect(w[2]).toBeCloseTo(0.1567, 4);
    expect(w[3]).toBeCloseTo(0.09, 4);
    expect(w[4]).toBeCloseTo(0.04, 4);
  });

  it('Σ bobot = 1 untuk berbagai n', () => {
    for (const n of [1, 2, 3, 5, 8, 20]) {
      const sum = rocWeights(n).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 12);
    }
  });

  it('computeWeights memetakan bobot ke kriteria sesuai prioritas', () => {
    const weights = computeWeights(GROUND_TRUTH_CRITERIA);
    const byId = Object.fromEntries(weights.map((w) => [w.id, w.weight]));
    expect(byId.C1).toBeCloseTo(0.4567, 4);
    expect(byId.C2).toBeCloseTo(0.2567, 4);
    expect(byId.C4).toBeCloseTo(0.1567, 4);
    expect(byId.C3).toBeCloseTo(0.09, 4);
    expect(byId.C5).toBeCloseTo(0.04, 4);
  });

  it('menolak prioritas tidak unik / di luar 1..n', () => {
    expect(() =>
      computeWeights([
        { id: 'A', tipe: 'benefit', prioritas: 1 },
        { id: 'B', tipe: 'benefit', prioritas: 1 },
      ]),
    ).toThrow();
    expect(() =>
      computeWeights([
        { id: 'A', tipe: 'benefit', prioritas: 1 },
        { id: 'B', tipe: 'benefit', prioritas: 3 },
      ]),
    ).toThrow();
  });

  it('assertWeightsSumToOne melempar jika tidak = 1', () => {
    expect(() => assertWeightsSumToOne([0.5, 0.4])).toThrow();
    expect(() => assertWeightsSumToOne([0.5, 0.5])).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 2. Normalisasi + WASPAS pada matriks kecil (hand-verifiable)
// ---------------------------------------------------------------------------

describe('normalizeValue', () => {
  it('benefit = x/max', () => {
    expect(normalizeValue(4, 1, 8, 'benefit')).toBeCloseTo(0.5, 10);
  });
  it('cost = min/x', () => {
    expect(normalizeValue(4, 2, 8, 'cost')).toBeCloseTo(0.5, 10);
  });
});

describe('runWaspas (matriks kecil)', () => {
  // 2 kriteria, 2 alternatif. Bobot ROC n=2: w1=0.75, w2=0.25.
  const criteria: EngineCriterion[] = [
    { id: 'K1', tipe: 'benefit', prioritas: 1 },
    { id: 'K2', tipe: 'cost', prioritas: 2 },
  ];
  const input: WaspasInput = {
    criteria,
    alternativeIds: ['A', 'B'],
    scores: [
      { alternativeId: 'A', criteriaId: 'K1', nilai: 4 },
      { alternativeId: 'A', criteriaId: 'K2', nilai: 2 },
      { alternativeId: 'B', criteriaId: 'K1', nilai: 8 },
      { alternativeId: 'B', criteriaId: 'K2', nilai: 4 },
    ],
  };

  it('menghitung normalisasi, Q1, Q2, Q sesuai perhitungan tangan', () => {
    const res = runWaspas(input);
    const A = res.results.find((r) => r.alternativeId === 'A')!;
    const B = res.results.find((r) => r.alternativeId === 'B')!;

    // Normalisasi. K1 benefit max=8 ; K2 cost min=2.
    // A: K1=4/8=0.5, K2=2/2=1.  B: K1=8/8=1, K2=2/4=0.5.
    expect(A.normalized.K1).toBeCloseTo(0.5, 10);
    expect(A.normalized.K2).toBeCloseTo(1, 10);
    expect(B.normalized.K1).toBeCloseTo(1, 10);
    expect(B.normalized.K2).toBeCloseTo(0.5, 10);

    // Q1 = 0.75*r1 + 0.25*r2
    expect(A.q1).toBeCloseTo(0.75 * 0.5 + 0.25 * 1, 10); // 0.625
    expect(B.q1).toBeCloseTo(0.75 * 1 + 0.25 * 0.5, 10); // 0.875

    // Q2 = r1^0.75 * r2^0.25
    expect(A.q2).toBeCloseTo(Math.pow(0.5, 0.75) * Math.pow(1, 0.25), 10);
    expect(B.q2).toBeCloseTo(Math.pow(1, 0.75) * Math.pow(0.5, 0.25), 10);

    // Q = 0.5*Q1 + 0.5*Q2
    expect(A.q).toBeCloseTo(0.5 * A.q1 + 0.5 * A.q2, 10);
    expect(B.q).toBeCloseTo(0.5 * B.q1 + 0.5 * B.q2, 10);
  });

  it('memberi rank 1 ke Q tertinggi', () => {
    const res = runWaspas(input);
    expect(res.results[0].rank).toBe(1);
    expect(res.results[0].alternativeId).toBe('B');
    expect(res.results[1].rank).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// 3. Edge case validasi
// ---------------------------------------------------------------------------

describe('validasi edge case', () => {
  const criteria: EngineCriterion[] = [{ id: 'K1', tipe: 'benefit', prioritas: 1 }];

  it('menolak nilai <= 0', () => {
    expect(() =>
      runWaspas({
        criteria,
        alternativeIds: ['A'],
        scores: [{ alternativeId: 'A', criteriaId: 'K1', nilai: 0 }],
      }),
    ).toThrow(/> 0/);
  });

  it('menolak nilai hilang', () => {
    expect(() =>
      runWaspas({ criteria, alternativeIds: ['A'], scores: [] }),
    ).toThrow(/hilang/);
  });

  it('menolak lambda di luar [0,1]', () => {
    expect(() =>
      runWaspas({
        criteria,
        alternativeIds: ['A'],
        scores: [{ alternativeId: 'A', criteriaId: 'K1', nilai: 5 }],
        lambda: 2,
      }),
    ).toThrow();
  });
});

// ---------------------------------------------------------------------------
// 4. Integrasi vs ground truth eksternal (src/data/DATA_SPK_V4_2026.csv)
// ---------------------------------------------------------------------------
//
// Ground truth dikonfirmasi via perhitungan independen (lihat CLAUDE.md):
//   - 76 PT.
//   - Urutan prioritas final C1 > C2 > C4 > C3 > C5 → bobot ROC:
//     C1=0.4567 C2=0.2567 C4=0.1567 C3=0.0900 C5=0.0400.
//   - λ=0.5, benefit=x/max, cost=min/x →
//     Rank 1 UGM 0.8053 | Rank 2 ITB 0.7593 | Rank 3 UI 0.7543 (toleransi 0.0005).
//
// ANCHOR utama test = bobot ROC + URUTAN ranking. Nilai Q ikut di-assert tetapi
// TERIKAT pada dataset (khususnya UTM UKT=7jt) — akan berubah bila data diubah.

describe('integrasi WASPAS vs DATA_SPK_V4_2026', () => {
  const { input } = loadGroundTruth();
  const res = runWaspas(input);

  it('dataset berisi 76 alternatif', () => {
    expect(res.results.length).toBe(76);
  });

  it('bobot ROC sesuai prioritas final (C1>C2>C4>C3>C5)', () => {
    const byId = Object.fromEntries(res.weights.map((w) => [w.id, w.weight]));
    expect(byId.C1).toBeCloseTo(0.4567, 4);
    expect(byId.C2).toBeCloseTo(0.2567, 4);
    expect(byId.C4).toBeCloseTo(0.1567, 4);
    expect(byId.C3).toBeCloseTo(0.09, 4);
    expect(byId.C5).toBeCloseTo(0.04, 4);
  });

  it('urutan Top-3 = UGM > ITB > UI (anchor utama)', () => {
    const top3 = res.results.slice(0, 3);
    expect(top3.map((r) => r.alternativeId)).toEqual([
      'Universitas Gadjah Mada',
      'Institut Teknologi Bandung',
      'Universitas Indonesia',
    ]);
  });

  it('nilai Q Top-3 (terikat dataset UTM UKT=7jt, berubah jika data diubah)', () => {
    const top3 = res.results.slice(0, 3);
    expect(top3[0].q).toBeCloseTo(0.8053, 3); // UGM
    expect(top3[1].q).toBeCloseTo(0.7593, 3); // ITB
    expect(top3[2].q).toBeCloseTo(0.7543, 3); // UI
  });

  it('Q = λ·Q1 + (1-λ)·Q2 untuk rank 1', () => {
    const ugm = res.results[0];
    expect(ugm.q).toBeCloseTo(0.5 * ugm.q1 + 0.5 * ugm.q2, 10);
  });

  it('matriks normalisasi & suku Q1/Q2 tersedia per alternatif', () => {
    const ugm = res.results[0];
    // Q1 = Σ suku WSM
    const sumWsm = Object.values(ugm.wsmTerms).reduce((a, b) => a + b, 0);
    expect(sumWsm).toBeCloseTo(ugm.q1, 10);
    // Q2 = Π suku WPM
    const prodWpm = Object.values(ugm.wpmTerms).reduce((a, b) => a * b, 1);
    expect(prodWpm).toBeCloseTo(ugm.q2, 10);
    // normalizationMatrix konsisten dengan field normalized
    expect(res.normalizationMatrix[ugm.alternativeId]).toEqual(ugm.normalized);
  });
});
