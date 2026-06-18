import Papa from 'papaparse'

/**
 * Loader CSV dataset PT (format "wide"). Menangani jebakan parsing:
 *  - BOM di awal file.
 *  - Header multi-baris (newline di dalam tanda kutip) → dinormalkan.
 *  - Angka ribuan berkoma & dikutip, mis "20,000,000".
 *  - Kolom dicocokkan berdasarkan NAMA (kode C1..C5), bukan posisi.
 *
 * Konversi kualitatif (Akreditasi C1) → angka terjadi DI SINI (di luar engine).
 */

/** Skala Akreditasi BAN-PT → angka. (Unggul=3, Baik Sekali=2, Baik=1.) */
export const AKREDITASI: Record<string, number> = {
  Unggul: 3,
  'Baik Sekali': 2,
  Baik: 1,
}

export interface DatasetRow {
  nama: string
  jenis: string
  /** nilai numerik per kode kriteria: C1..C5 */
  values: Record<string, number>
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Ratakan newline/spasi ganda agar nama kolom multi-baris bisa dicocokkan. */
export function normalizeHeader(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim()
}

/** "20,000,000" → 20000000 */
export function parseNumber(raw: string): number {
  return Number(String(raw).replace(/[,\s]/g, ''))
}

/** Pecah teks CSV (handle BOM + header multi-baris) menjadi array-of-arrays. */
export function splitCsv(rawText: string): string[][] {
  const parsed = Papa.parse<string[]>(stripBom(rawText), { skipEmptyLines: true })
  return parsed.data
}

export function parseDataset(rawText: string): DatasetRow[] {
  const rows = splitCsv(rawText)
  if (rows.length < 2) throw new Error('CSV kosong / tidak ada baris data.')

  const header = rows[0].map(normalizeHeader)
  const findCol = (predicate: (h: string) => boolean, label: string): number => {
    const idx = header.findIndex(predicate)
    if (idx === -1) throw new Error(`Kolom "${label}" tidak ditemukan di header CSV.`)
    return idx
  }
  const iNama = findCol((h) => /^Nama Perguruan Tinggi/i.test(h), 'Nama')
  const iJenis = findCol((h) => /^Jenis/i.test(h), 'Jenis PT')
  const iC1 = findCol((h) => /^C1\b/.test(h), 'C1')
  const iC2 = findCol((h) => /^C2\b/.test(h), 'C2')
  const iC3 = findCol((h) => /^C3\b/.test(h), 'C3')
  const iC4 = findCol((h) => /^C4\b/.test(h), 'C4')
  const iC5 = findCol((h) => /^C5\b/.test(h), 'C5')

  const dataRows = rows.slice(1).filter((r) => r[iNama] && r[iNama].trim().length > 0)

  return dataRows.map((r) => {
    const nama = r[iNama].trim()
    const c1 = AKREDITASI[r[iC1].trim()]
    if (c1 === undefined) throw new Error(`Akreditasi tidak dikenal: "${r[iC1]}" (${nama})`)
    return {
      nama,
      jenis: r[iJenis].trim(),
      values: {
        C1: c1,
        C2: parseNumber(r[iC2]),
        C3: parseNumber(r[iC3]),
        C4: parseNumber(r[iC4]),
        C5: parseNumber(r[iC5]),
      },
    }
  })
}
