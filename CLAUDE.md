# CLAUDE.md — SPK WASPAS-ROC

Konteks proyek untuk Claude Code. Baca file ini di awal setiap sesi.

## Tentang proyek

Sistem Pendukung Keputusan (SPK) untuk meranking perguruan tinggi (PTN & PTKIN)
di Indonesia. Metode perangkingan: **WASPAS**. Pembobotan kriteria: **ROC**
(Rank Order Centroid). Proyek tugas kuliah semester 4 — yang dinilai adalah
kebenaran logika perhitungan dan transparansi proses, bukan estetika.

Sistem harus generik: user bisa menambah/mengubah kriteria, mengatur prioritas,
menambah/mengedit alternatif, lalu mendapat ranking otomatis.

## Stack & arsitektur

- **React + Vite + TypeScript** (sudah di-scaffold).
- **Tanpa backend, tanpa database.** State disimpan di localStorage.
- **Zustand** untuk state global, auto-sync ke localStorage.
- **papaparse** untuk import CSV, **SheetJS (xlsx)** untuk import/export Excel.
- **Tailwind + shadcn/ui** untuk komponen (Table, Tabs, Input, Select, Button).
- **Vitest** untuk unit test engine.
- Deploy target: **Vercel**.

Prinsip arsitektur yang TIDAK boleh dilanggar:
- `src/engine/` adalah **logika murni** — TIDAK boleh import React/UI apa pun.
  Harus bisa di-unit-test berdiri sendiri.
- UI memanggil engine, bukan sebaliknya.
- Jangan pasang auth, multi-user, atau database. Itu di luar scope.

## Struktur folder target

```
src/
  engine/
    waspas.ts        # logika murni: ROC, normalisasi, WSM, WPM, WASPAS
    waspas.test.ts   # test terhadap ground truth Excel
  store/             # Zustand store + sync localStorage
  lib/
    csv.ts           # parse import CSV
    export.ts        # export Excel & PDF
  pages/             # 5 halaman sesuai stepper di bawah
  components/ui/     # shadcn/ui
  data/              # Dataset_SPK_PTN_PTKIN_v4_UPDATED.csv (seed)
```

## Model data (struktur "long", supaya kriteria dinamis)

```ts
type Criteria = {
  id: string;
  nama: string;
  tipe: 'benefit' | 'cost';
  prioritas: number;   // 1 = paling penting, dasar ROC. unik.
};

type Alternative = {
  id: string;
  nama: string;
  jenis?: string;      // 'PTN' | 'PTKIN' (opsional)
};

type Score = {
  alternativeId: string;
  criteriaId: string;
  nilai: number;       // SELALU numerik
};
```

JANGAN simpan nilai sebagai kolom tetap c1..c5. Kriteria adalah data, bukan
kolom. Tambah kriteria = tambah 1 record Criteria + record Score per alternatif.

## Formula (acuan kebenaran)

ROC — bobot dihitung dari urutan prioritas, n = jumlah kriteria:
```
w(k) = (1/n) * Σ (1/i)   untuk i = k..n      (k = posisi prioritas, 1-indexed)
Σ semua w(k) harus = 1
```

Normalisasi:
```
benefit: r_ij = x_ij / max(kolom j)
cost:    r_ij = min(kolom j) / x_ij
```

WASPAS:
```
Q1 (WSM) = Σ (w_j * r_ij)
Q2 (WPM) = Π (r_ij ^ w_j)
Q        = λ*Q1 + (1-λ)*Q2     dengan λ = 0.5
```
Ranking: Q tertinggi = terbaik (rank 1).

## Edge case WAJIB di-handle

1. Nilai 0 pada kriteria benefit → di WPM (r^w) hasil 0 → seluruh Q2 alternatif
   itu jadi 0. Cegah lewat validasi: nilai input harus > 0.
2. Nilai 0 pada kriteria cost → min/0 = Infinity. Sama, validasi nilai > 0.
3. Assert Σ bobot ≈ 1 (toleransi floating point kecil).
4. Konversi data kualitatif → angka terjadi DI LUAR engine. Engine hanya
   menerima angka.

## Kriteria penerimaan (uji engine terhadap ground truth)

Dataset uji: `src/data/DATA_SPK_V4_2026.csv` (76 PT, 5 kriteria).
Catatan data: skala Akreditasi C1 = Unggul→3, Baik Sekali→2, Baik→1.
UKT (C3) Universitas Trunodjoyo Madura = 7.000.000 (mempengaruhi nilai Q —
ground truth di bawah terikat nilai ini).

Prioritas & bobot target (HARUS match):

| Kode | Kriteria        | Tipe    | Prioritas | Bobot target |
|------|-----------------|---------|-----------|--------------|
| C1   | Akreditasi PT   | benefit | 1         | 0.4567       |
| C2   | Prodi Unggul    | benefit | 2         | 0.2567       |
| C4   | Biaya Hidup     | cost    | 3         | 0.1567       |
| C3   | UKT Tertinggi   | cost    | 4         | 0.0900       |
| C5   | Jenis Beasiswa  | benefit | 5         | 0.0400       |

Top-3 ranking hasil WASPAS (λ=0.5, HARUS match, toleransi ±0.0005):

| Rank | Alternatif                  | Q       |
|------|-----------------------------|---------|
| 1    | Universitas Gadjah Mada     | 0.8053  |
| 2    | Institut Teknologi Bandung  | 0.7593  |
| 3    | Universitas Indonesia       | 0.7543  |

Anchor test = bobot ROC + URUTAN ranking. Nilai Q ikut diuji tapi terikat
dataset (mis. UTM UKT=7jt) dan akan berubah bila data diubah.

## Alur UI (stepper 5 langkah)

1. **Kriteria** — CRUD kriteria, set tipe benefit/cost, atur prioritas
   (drag-to-reorder). 1 = paling penting.
2. **Bobot ROC** — auto-hitung dari prioritas; tampilkan formula + perhitungan
   tiap kriteria + total = 1.0000.
3. **Data** — dua pilihan setara: [Import CSV/Excel] atau [Input manual].
   Import → preview → map kolom file ke kriteria (by nama) → konfirmasi.
4. **Proses** — jalankan WASPAS (tombol eksplisit, bukan reaktif diam-diam).
   Jika user mundur & ubah data, invalidate hasil step setelahnya.
5. **Hasil** — stat ringkas + tabel ranking (Q1, Q2, Q) + bar chart +
   **section Detail Perhitungan** (matriks normalisasi, breakdown Q1 & Q2).
   Export Excel & PDF.

## Konvensi

- Label UI berbahasa Indonesia.
- Styling minimal — fokus ke kebenaran logika, jangan habiskan waktu di CSS.
- Engine dulu sampai test hijau, BARU UI. Jangan dibalik.
- Satu halaman = satu commit, pesan commit jelas.