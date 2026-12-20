import { describe, expect, it } from 'vitest'
import type { PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { effectiveLoadoutMax, prepareReanimatedRebirth, restoreReanimatedLoadout, type ReanimatedLoadoutPc, type ReanimatedRebirthRequest } from './reanimatedLoadout.ts'
import { configureShapeshifter } from './shapeshifter.ts'

const card = (id: string, patch: Partial<PcDomainCard> = {}): PcDomainCard => ({
  id, card: { id: `definition-${id}`, name: `Tecnica inventata ${id}`, domain: 'Lama', level: 1, type: 'Ability', recallCost: 2, text: 'Testo originale di prova.', source: 'custom' },
  inLoadout: true, exhausted: true, tokens: 3,
  usage: { max: 3, used: 2, refresh: 'session', hopeCost: 1, stressCost: 0, armorCost: 0 }, ...patch,
})
const hero = (patch: Partial<ReanimatedLoadoutPc> = {}): ReanimatedLoadoutPc => ({ ...newPc(), id: 'p', name: 'Esploratore inventato', dead: true, unconscious: true, hpMarked: 6, stressMarked: 4, hope: 2, domainCards: [card('a'), card('b'), card('reserve', { inLoadout: false }), card('retired', { inLoadout: false, permanentVault: true })], ...patch })
const request = (patch: Partial<ReanimatedRebirthRequest> = {}): ReanimatedRebirthRequest => ({ confirmed: true, consent: true, awakeConfirmed: true, bodyAvailableConfirmed: true, keptCardId: 'b', ...patch })
const reborn = (): ReanimatedLoadoutPc => prepareReanimatedRebirth(hero(), request()).pc!

describe('dotazione massima del Rianimato', () => {
  it('conserva il massimo normale nelle schede precedenti e nel solo selettore della trasformazione', () => {
    expect(effectiveLoadoutMax(hero())).toEqual({ max: 5 })
    expect(effectiveLoadoutMax(hero({ hf: { transformation: 'reanimated' } }))).toEqual({ max: 5 })
    expect(effectiveLoadoutMax(hero({ reanimatedLoadoutMax: 1 }))).toEqual({ max: 1 })
    expect(effectiveLoadoutMax(hero({ reanimatedLoadoutMax: 5 }))).toEqual({ max: 5 })
    expect(effectiveLoadoutMax(hero({ reanimatedLoadoutMax: 2, hf: { transformation: 'vampire' } }))).toEqual({ max: 2 })
  })

  it.each([null, 0, -1, 6, 1.5, NaN, Infinity, '1'])('rifiuta il limite malformato %s senza interpretarlo come cinque', (value) => {
    const pc = hero({ reanimatedLoadoutMax: value as number })
    expect(effectiveLoadoutMax(pc).problem).toBeTruthy()
    expect(effectiveLoadoutMax(pc).max).toBeUndefined()
    expect(prepareReanimatedRebirth(pc, request()).pc).toBeUndefined()
    expect(restoreReanimatedLoadout({ ...pc, dead: false, hf: { transformation: 'reanimated' } }, 1).pc).toBeUndefined()
  })

  it('rifiuta un PG assente o malformato senza eccezioni', () => {
    for (const pc of [null, undefined, []] as unknown as ReanimatedLoadoutPc[]) {
      expect(effectiveLoadoutMax(pc).problem).toBeTruthy()
      expect(prepareReanimatedRebirth(pc, request()).problem).toBeTruthy()
      expect(restoreReanimatedLoadout(pc, 1).problem).toBeTruthy()
    }
  })
})

describe('rinascita concordata', () => {
  it('termina la Forma di Lupo quando il morto diventa Rianimato senza recuperare le risorse', () => {
    const pc = hero({ hf: { transformation: 'werewolf', wolfForm: true, feedTokens: 4, favor: 7, focus: 3 } }), before = structuredClone(pc)
    const result = prepareReanimatedRebirth(pc, request()).pc!
    expect(result.hf).toMatchObject({ transformation: 'reanimated', wolfForm: false, feedTokens: 4, favor: 7, focus: 3 })
    expect(result).toMatchObject({ hpMax: pc.hpMax, stressMax: pc.stressMax, hpMarked: pc.hpMarked, stressMarked: pc.stressMarked, hope: pc.hope })
    expect(result.domainCards[1]).toBe(pc.domainCards[1])
    expect(result.domainCards[0].usage).toBe(pc.domainCards[0].usage)
    expect(pc).toEqual(before)
  })

  it('riconcilia l’origine completa quando termina la seconda Maschera umana, senza guarire Stress', () => {
    const source = hero({ coreRules: 'automatic', ancestry: 'Umano', stressMax: 6, stressMarked: 4 })
    const pc = configureShapeshifter(source, 1).pc!
    expect(pc.stressMax).toBe(5)
    const before = structuredClone(pc), result = prepareReanimatedRebirth(pc, request()).pc!
    expect(result).toMatchObject({ hf: { transformation: 'reanimated', wolfForm: false, coreTrackBase: { stress: 5 } }, stressMax: 6, stressMarked: 4, hpMax: pc.hpMax, hpMarked: pc.hpMarked })
    expect(result.domainCards[1]).toBe(pc.domainCards[1])
    expect(result.domainCards[0].usage).toBe(pc.domainCards[0].usage)
    expect(pc).toEqual(before)
  })

  it('sveglia il morto, conserva una carta e mette soltanto le altre carte attive in riserva', () => {
    const pc = hero({ hf: { transformation: 'ghost', favor: 2 } }), before = structuredClone(pc)
    const result = prepareReanimatedRebirth(pc, request())
    expect(result.pc).toMatchObject({ dead: false, unconscious: false, reanimatedLoadoutMax: 1, hpMarked: 6, stressMarked: 4, hope: 2, hf: { transformation: 'reanimated', favor: 2 } })
    expect(result.pc!.domainCards.map((entry) => [entry.id, entry.inLoadout])).toEqual([['a', false], ['b', true], ['reserve', false], ['retired', false]])
    expect(result.pc!.domainCards[0]).toEqual({ ...pc.domainCards[0], inLoadout: false })
    expect(result.pc!.domainCards[1]).toBe(pc.domainCards[1])
    expect(result.pc!.domainCards[2]).toBe(pc.domainCards[2])
    expect(result.pc!.domainCards[3]).toBe(pc.domainCards[3])
    expect(result.pc!.items).toBe(pc.items)
    expect(result.pc!.gold).toBe(pc.gold)
    expect(result.pc!.resources).toBe(pc.resources)
    expect(pc).toEqual(before)
    expect(result.note).toContain('massima 1')
    expect(prepareReanimatedRebirth(result.pc!, request()).problem).toContain('morte effettiva')
  })

  it.each(['confirmed', 'consent', 'awakeConfirmed', 'bodyAvailableConfirmed'] as const)('richiede %s esplicito e veritiero', (field) => {
    for (const value of [false, undefined, null, 'true', 1]) {
      const pc = hero(), before = structuredClone(pc)
      const result = prepareReanimatedRebirth(pc, request({ [field]: value } as unknown as Partial<ReanimatedRebirthRequest>))
      expect(result.pc).toBeUndefined(); expect(result.problem).toBeTruthy(); expect(pc).toEqual(before)
    }
  })

  it('PF tutti marcati, incoscienza o rifiuto del consenso non equivalgono alla morte', () => {
    expect(prepareReanimatedRebirth(hero({ dead: false, unconscious: true }), request()).problem).toContain('morte effettiva')
    expect(prepareReanimatedRebirth(hero({ dead: false, unconscious: false }), request()).pc).toBeUndefined()
    expect(prepareReanimatedRebirth(hero(), null as unknown as ReanimatedRebirthRequest).pc).toBeUndefined()
  })

  it('non recupera il corpo perso per sempre né annulla un’uscita permanente', () => {
    const lost = hero({ witheringBody: { pcId: 'p', tokensAtDeath: 3, permanent: true } })
    expect(prepareReanimatedRebirth(lost, request()).problem).toContain('per sempre')
    expect(prepareReanimatedRebirth(hero({ witheringBody: null as unknown as PC['witheringBody'] }), request()).pc).toBeUndefined()
    expect(prepareReanimatedRebirth(hero({ permanentDeparture: { pcId: 'p', kind: 'umbra', permanent: true } }), request()).pc).toBeUndefined()
  })

  it.each(['reserve', 'retired', 'definition-b', 'missing', '', ' b'])('non sceglie la carta inammissibile %s', (keptCardId) => {
    expect(prepareReanimatedRebirth(hero(), request({ keptCardId })).problem).toContain('Scegli')
  })

  it('permette la rinascita senza carte attive ma non richiama carte dalla riserva', () => {
    const pc = hero({ domainCards: [card('reserve', { inLoadout: false }), card('retired', { inLoadout: false, permanentVault: true })] })
    expect(prepareReanimatedRebirth(pc, request({ keptCardId: '' })).pc?.domainCards).toEqual(pc.domainCards)
    expect(prepareReanimatedRebirth(pc, request({ keptCardId: 'reserve' })).pc).toBeUndefined()
    expect(prepareReanimatedRebirth(hero({ domainCards: [] }), request({ keptCardId: '' })).pc?.reanimatedLoadoutMax).toBe(1)
  })

  it('rifiuta identità duplicate delle carte possedute e delle definizioni', () => {
    expect(prepareReanimatedRebirth(hero({ domainCards: [card('a'), card('a')] }), request({ keptCardId: 'a' })).problem).toContain('duplicate')
    expect(prepareReanimatedRebirth(hero({ domainCards: [card('a'), card('b', { card: card('a').card })] }), request()).problem).toContain('duplicate')
  })

  it('non modifica o normalizza gettoni, usi e ritiro permanente delle carte', () => {
    const pc = hero(), result = prepareReanimatedRebirth(pc, request()).pc!
    for (let i = 0; i < pc.domainCards.length; i++) {
      expect(result.domainCards[i].tokens).toBe(3)
      expect(result.domainCards[i].exhausted).toBe(true)
      expect(result.domainCards[i].usage).toBe(pc.domainCards[i].usage)
      expect(result.domainCards[i].permanentVault).toBe(pc.domainCards[i].permanentVault)
    }
  })

  it.each([
    { id: '' }, { dead: 'true' }, { unconscious: null }, { hf: [] }, { domainCards: null },
    { domainCards: [card('a', { id: '' })] }, { domainCards: [card('a', { card: null as unknown as PcDomainCard['card'] })] },
    { domainCards: [card('a', { inLoadout: 1 as unknown as boolean })] }, { domainCards: [card('a', { permanentVault: true })] },
    { domainCards: [card('a', { tokens: -1 })] }, { domainCards: [card('a', { tokens: 1.5 })] }, { domainCards: [card('a', { exhausted: undefined })] },
  ] as unknown as Partial<ReanimatedLoadoutPc>[])('blocca dati incoerenti prima di produrre una nuova scheda: %o', (patch) => {
    const pc = hero(patch), before = structuredClone(pc)
    expect(prepareReanimatedRebirth(pc, request({ keptCardId: 'a' })).pc).toBeUndefined()
    expect(pc).toEqual(before)
  })
})

describe('mosse di Interludio per recuperare la dotazione', () => {
  it('permette due incrementi nello stesso riposo e altri incrementi nei riposi successivi', () => {
    const pc = reborn(), before = structuredClone(pc)
    const first = restoreReanimatedLoadout(pc, 2).pc!
    expect(first.reanimatedLoadoutMax).toBe(3)
    const second = restoreReanimatedLoadout(first, 2).pc!
    expect(second.reanimatedLoadoutMax).toBe(5)
    expect(second.domainCards).toBe(pc.domainCards)
    expect(second.hf).toBe(pc.hf)
    expect(second).toEqual({ ...pc, reanimatedLoadoutMax: 5 })
    expect(pc).toEqual(before)
  })

  it('ha lo stesso risultato per due mosse congiunte o consecutive e non riattiva le carte', () => {
    const pc = reborn()
    const first = restoreReanimatedLoadout(pc, 1).pc!
    expect(restoreReanimatedLoadout(first, 1).pc).toEqual(restoreReanimatedLoadout(pc, 2).pc)
    expect(restoreReanimatedLoadout(pc, 1).pc?.domainCards.filter((entry) => entry.inLoadout)).toHaveLength(1)
  })

  it('si ferma a cinque senza overflow e segnala quando non resta capacità da recuperare', () => {
    const pc = { ...reborn(), reanimatedLoadoutMax: 4 }
    expect(restoreReanimatedLoadout(pc, 2).pc?.reanimatedLoadoutMax).toBe(5)
    expect(restoreReanimatedLoadout(pc, Number.MAX_SAFE_INTEGER).pc?.reanimatedLoadoutMax).toBe(5)
    expect(restoreReanimatedLoadout({ ...pc, reanimatedLoadoutMax: 5 }, 1).problem).toContain('già ripristinata')
    expect(restoreReanimatedLoadout(hero({ dead: false, domainCards: [], hf: { transformation: 'reanimated' } }), 1).problem).toContain('già ripristinata')
  })

  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '2', null])('non spende mosse malformate: %s', (moves) => {
    const pc = reborn(), before = structuredClone(pc)
    expect(restoreReanimatedLoadout(pc, moves as number).pc).toBeUndefined()
    expect(pc).toEqual(before)
  })

  it('richiede una trasformazione attiva e un PG vivo; non basta il campo della capacità', () => {
    const pc = reborn()
    for (const patch of [{ dead: true }, { hf: undefined }, { hf: { transformation: 'vampire' } }] as Partial<ReanimatedLoadoutPc>[]) {
      expect(restoreReanimatedLoadout({ ...pc, ...patch }, 1).pc).toBeUndefined()
    }
    expect(restoreReanimatedLoadout({ ...pc, domainCards: [card('a'), card('b')] }, 1).problem).toContain('supera')
  })
})
