/** Compendio: avversari, ambienti, carte dominio, modelli di campagna e dati importati dai manuali */
import { bookOfId, CORE_BOOK } from '../../import/bookSource.ts'
import { type State, type Library, type StoreSet, type StoreGet } from '../core.ts'

export const librarySlice = (set: StoreSet, _get: StoreGet): Pick<State, 'upsertAdversary' | 'removeAdversary' | 'upsertEnvironment' | 'removeEnvironment' | 'replaceImported' | 'upsertDomainCard' | 'removeDomainCard' | 'upsertFrame' | 'removeFrame' | 'upsertClass' | 'removeClass'> => ({
  upsertAdversary: (a) =>
    set((s) => ({
      adversaries: s.adversaries.some((x) => x.id === a.id) ? s.adversaries.map((x) => (x.id === a.id ? a : x)) : [...s.adversaries, a],
    })),
  removeAdversary: (id) => set((s) => ({ adversaries: s.adversaries.filter((x) => x.id !== id) })),
  upsertEnvironment: (e) =>
    set((s) => ({
      environments: s.environments.some((x) => x.id === e.id) ? s.environments.map((x) => (x.id === e.id ? e : x)) : [...s.environments, e],
    })),
  removeEnvironment: (id) => set((s) => ({ environments: s.environments.filter((x) => x.id !== id) })),
  replaceImported: (data, book = CORE_BOOK) =>
    set((s) => {
      const patch: Partial<Library> = {}
      const keys = Object.keys(data) as (keyof Library)[]
      const portraits = new Map(s.adversaries.map((a) => [a.id, a.portraitKey]))
      for (const key of keys) {
        const incoming = (key === 'adversaries'
          ? (data.adversaries ?? []).map((a) => a.portraitKey === undefined && portraits.has(a.id) ? { ...a, portraitKey: portraits.get(a.id) } : a)
          : data[key]) as { source: string }[]
        // Le copie locali con testo importato non appartengono alla serie di ID del libro.
        const kept = (s[key] as { id: string; source: string }[]).filter((x) => x.source !== 'import' || !/^imp[-~]/.test(x.id) || bookOfId(x.id) !== book)
        ;(patch as Record<string, unknown>)[key] = [...kept, ...incoming]
      }
      return patch
    }),
  upsertDomainCard: (c) =>
    set((s) => ({
      domainCards: s.domainCards.some((x) => x.id === c.id) ? s.domainCards.map((x) => (x.id === c.id ? c : x)) : [...s.domainCards, c],
    })),
  removeDomainCard: (id) => set((s) => ({ domainCards: s.domainCards.filter((x) => x.id !== id) })),
  upsertFrame: (f) =>
    set((s) => ({
      campaignFrames: s.campaignFrames.some((x) => x.id === f.id) ? s.campaignFrames.map((x) => (x.id === f.id ? f : x)) : [...s.campaignFrames, f],
      // il frame in uso resta allineato alle modifiche
      campaign: s.campaign.frame?.id === f.id ? { ...s.campaign, frame: f } : s.campaign,
    })),
  removeFrame: (id) => set((s) => ({ campaignFrames: s.campaignFrames.filter((x) => x.id !== id) })),
  upsertClass: (c) =>
    set((s) => ({
      customClasses: s.customClasses.some((x) => x.id === c.id) ? s.customClasses.map((x) => (x.id === c.id ? c : x)) : [...s.customClasses, c],
    })),
  removeClass: (id) => set((s) => ({ customClasses: s.customClasses.filter((x) => x.id !== id) })),
})
