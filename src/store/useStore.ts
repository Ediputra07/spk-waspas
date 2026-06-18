import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { runWaspas, type WaspasResult } from '@/engine/waspas'
import { buildSeed } from './seed'
import type { Criteria, CriterionType } from './types'
import type { Alternative, Score } from './types'

export const STEPS = ['Kriteria', 'Bobot ROC', 'Data', 'Proses', 'Hasil'] as const

/** Renumber prioritas mengikuti urutan array (1..n, unik). */
function renumber(criteria: Criteria[]): Criteria[] {
  return criteria.map((c, i) => ({ ...c, prioritas: i + 1 }))
}

interface State {
  step: number
  criteria: Criteria[]
  alternatives: Alternative[]
  scores: Score[]
  result: WaspasResult | null
  /** Pesan error terakhir dari proses WASPAS (mis. validasi nilai). */
  error: string | null

  setStep: (step: number) => void

  // Kriteria CRUD + reorder (prioritas selalu diturunkan dari urutan array).
  addCriteria: (nama: string, tipe: CriterionType) => void
  updateCriteria: (id: string, patch: Partial<Pick<Criteria, 'nama' | 'tipe'>>) => void
  removeCriteria: (id: string) => void
  moveCriteria: (fromIndex: number, toIndex: number) => void

  // Data: alternatif & nilai (Score).
  addAlternative: () => void
  updateAlternative: (id: string, patch: Partial<Pick<Alternative, 'nama' | 'jenis'>>) => void
  removeAlternative: (id: string) => void
  setScore: (alternativeId: string, criteriaId: string, nilai: number) => void
  /** Ganti seluruh alternatif & nilai (mis. hasil import "Ganti semua"). */
  replaceData: (alternatives: Alternative[], scores: Score[]) => void
  /** Tambahkan alternatif & nilai ke data yang ada (import "Tambah"). */
  appendData: (alternatives: Alternative[], scores: Score[]) => void

  runProses: () => void
  reset: () => void
}

/** Setiap perubahan input membatalkan hasil & error agar tidak basi. */
const invalidate = { result: null as WaspasResult | null, error: null as string | null }

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      step: 0,
      ...buildSeed(),
      result: null,
      error: null,

      setStep: (step) => set({ step }),

      addCriteria: (nama, tipe) =>
        set((s) => {
          const id = `crit-${Date.now().toString(36)}`
          const criteria = renumber([
            ...s.criteria,
            { id, nama, tipe, prioritas: s.criteria.length + 1 },
          ])
          // Tambah kriteria = tambah 1 Score per alternatif (nilai default 1, harus > 0).
          const scores = [
            ...s.scores,
            ...s.alternatives.map((a) => ({ alternativeId: a.id, criteriaId: id, nilai: 1 })),
          ]
          return { criteria, scores, ...invalidate }
        }),

      updateCriteria: (id, patch) =>
        set((s) => ({
          criteria: s.criteria.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          ...invalidate,
        })),

      removeCriteria: (id) =>
        set((s) => ({
          criteria: renumber(s.criteria.filter((c) => c.id !== id)),
          scores: s.scores.filter((sc) => sc.criteriaId !== id),
          ...invalidate,
        })),

      moveCriteria: (fromIndex, toIndex) =>
        set((s) => {
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= s.criteria.length ||
            toIndex >= s.criteria.length ||
            fromIndex === toIndex
          ) {
            return {}
          }
          const next = [...s.criteria]
          const [moved] = next.splice(fromIndex, 1)
          next.splice(toIndex, 0, moved)
          return { criteria: renumber(next), ...invalidate }
        }),

      addAlternative: () =>
        set((s) => {
          const id = `alt-${Date.now().toString(36)}`
          const alternatives = [...s.alternatives, { id, nama: '', jenis: 'PTN' }]
          // Tambah alternatif = 1 Score per kriteria (default 1, harus > 0).
          const scores = [
            ...s.scores,
            ...s.criteria.map((c) => ({ alternativeId: id, criteriaId: c.id, nilai: 1 })),
          ]
          return { alternatives, scores, ...invalidate }
        }),

      updateAlternative: (id, patch) =>
        set((s) => ({
          alternatives: s.alternatives.map((a) => (a.id === id ? { ...a, ...patch } : a)),
          ...invalidate,
        })),

      removeAlternative: (id) =>
        set((s) => ({
          alternatives: s.alternatives.filter((a) => a.id !== id),
          scores: s.scores.filter((sc) => sc.alternativeId !== id),
          ...invalidate,
        })),

      setScore: (alternativeId, criteriaId, nilai) =>
        set((s) => {
          let found = false
          const scores = s.scores.map((sc) => {
            if (sc.alternativeId === alternativeId && sc.criteriaId === criteriaId) {
              found = true
              return { ...sc, nilai }
            }
            return sc
          })
          if (!found) scores.push({ alternativeId, criteriaId, nilai })
          return { scores, ...invalidate }
        }),

      replaceData: (alternatives, scores) => set({ alternatives, scores, ...invalidate }),

      appendData: (alternatives, scores) =>
        set((s) => ({
          alternatives: [...s.alternatives, ...alternatives],
          scores: [...s.scores, ...scores],
          ...invalidate,
        })),

      runProses: () => {
        const s = get()
        try {
          const result = runWaspas({
            criteria: s.criteria.map((c) => ({ id: c.id, tipe: c.tipe, prioritas: c.prioritas })),
            alternativeIds: s.alternatives.map((a) => a.id),
            scores: s.scores,
          })
          set({ result, error: null })
        } catch (e) {
          set({ result: null, error: e instanceof Error ? e.message : String(e) })
        }
      },

      reset: () => set({ step: 0, ...buildSeed(), result: null, error: null }),
    }),
    {
      name: 'spk-waspas',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        step: s.step,
        criteria: s.criteria,
        alternatives: s.alternatives,
        scores: s.scores,
        result: s.result,
      }),
    },
  ),
)
