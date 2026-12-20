// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { newPc, useStore } from '../store/useStore.ts'
import type { PC, PcDomainCard } from '../types.ts'
import { memoryAvailable, MEMORY_RESOURCE, moveDomainCard } from './domainCardMoves.ts'
import { applyPcEvent } from './effects.ts'
import { availableCards } from './equipment.ts'
import { cleanTableState, sanitizePc } from './pcSheet.ts'

const cards = (): PcDomainCard[] => Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, card: { id: `c${i}`, name: `Carta inventata ${i}`, source: 'custom', type: 'Spell', domain: 'Codex', level: 1, recallCost: 2, text: 'Testo inventato.' }, inLoadout: i < 5, exhausted: i === 0, tokens: i === 0 ? 3 : 0 }))
const wizard = (): PC => ({ ...newPc(), id: 'm', classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'specialization', domainCards: cards() })
const reanimated = (max = 1, active = max): PC & { reanimatedLoadoutMax: number } => ({ ...wizard(), reanimatedLoadoutMax: max, hf: { transformation: 'reanimated' }, domainCards: cards().map((card, i) => ({ ...card, inLoadout: i < active })) })

describe('ciclo di vita delle carte dominio', () => {
  it('scambia a dotazione piena, conserva esaurimento/segnalini/effetti e paga una sola volta', () => {
    const pc = wizard()
    pc.effects = [{ id: 'luce', name: 'Effetto inventato', source: 'Carta inventata 0', conditions: [], expires: 'manual' }]
    const result = moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'p0' }).pc!
    expect(result.stressMarked).toBe(2)
    expect(result.domainCards.filter((c) => c.inLoadout)).toHaveLength(5)
    expect(result.domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 3 })
    expect(result.effects).toEqual(pc.effects)
    expect(moveDomainCard(result, { kind: 'recall', cardId: 'p5', replaceId: 'p1' }).pc).toBeUndefined()
    expect(pc.domainCards[0].inLoadout).toBe(true)
  })
  it('rifiuta costo non pagabile, dotazione piena senza scambio e uscente non valida senza consumare risorse', () => {
    const pc = wizard()
    pc.stressMarked = pc.stressMax - 1
    expect(moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'p0' }).pc).toBeUndefined()
    expect(moveDomainCard(pc, { kind: 'recall', cardId: 'p5', memory: true }).pc).toBeUndefined()
    expect(moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'assente', memory: true }).pc).toBeUndefined()
    expect(pc.resources).toBeUndefined()
    expect(pc.domainCards[5].inLoadout).toBe(false)
  })
  it('Memoria Perfetta riduce una sola volta per riposo, non per sessione, e non dalla multiclasse base', () => {
    const pc = wizard()
    pc.stressMarked = pc.stressMax - 1
    const result = moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'p0', memory: true }).pc!
    expect(result.stressMarked).toBe(result.stressMax)
    expect(result.resources?.find((r) => r.id === MEMORY_RESOURCE)?.current).toBe(0)
    expect(memoryAvailable(applyPcEvent(result, 'session'))).toBe(false)
    expect(memoryAvailable(applyPcEvent(result, 'shortRest'))).toBe(true)
    expect(memoryAvailable({ ...pc, classId: 'warrior', multiclass: { classId: 'wizard', subclass: pc.subclass, spellcastTrait: 'knowledge' } })).toBe(false)
  })
  it('il ritiro permanente impedisce richiamo e scambio gratuito, resta registrato dopo pulizia/import', () => {
    const pc = moveDomainCard(wizard(), { kind: 'retire', cardId: 'p5' }).pc!
    expect(moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'p0' }).problem).toContain('definitivamente')
    expect(moveDomainCard(pc, { kind: 'free', cardId: 'p5', replaceId: 'p0', context: 'rest' }).pc).toBeUndefined()
    expect(cleanTableState(pc).domainCards[5].permanentVault).toBe(true)
    const read = sanitizePc({ ...pc, domainCards: pc.domainCards.map((c) => ({ ...c, inLoadout: true })) }) as PC
    expect(read.domainCards[5]).toMatchObject({ permanentVault: true, inLoadout: false })
    expect(availableCards(pc, [pc.domainCards[5].card], [pc])[0].owned).toBe(true)
  })
  it('lo scambio gratuito è distinto dal richiamo e non ricarica le carte', () => {
    const pc = wizard()
    const next = moveDomainCard(pc, { kind: 'free', cardId: 'p5', replaceId: 'p0', context: 'rest' }).pc!
    expect(next.stressMarked).toBe(pc.stressMarked)
    expect(next.domainCards[0].exhausted).toBe(true)
    expect(next.resources).toBeUndefined()
  })
  it('lo store usa lo stato fresco e conserva la conseguenza dell’ultimo Stress in Forma di Lupo', () => {
    const pc = wizard()
    pc.stressMarked = pc.stressMax - 2
    pc.hf = { transformation: 'werewolf', wolfForm: true }
    useStore.getState().resetAll()
    useStore.setState({ pcs: [pc] })
    expect(useStore.getState().actPcCard(pc.id, { kind: 'recall', cardId: 'p5', replaceId: 'p0' })).toBeNull()
    const next = useStore.getState().pcs[0]
    expect(next.hf?.wolfForm).toBe(false)
    expect(next.stressMarked).toBe(pc.stressMax)
    expect(useStore.getState().log[0].text).toContain('Furia Ululante')
    expect(useStore.getState().actPcCard(pc.id, { kind: 'recall', cardId: 'p5', replaceId: 'p0' })).toBeTruthy()
  })

  it('con massimo uno rifiuta il richiamo senza uscente prima di pagare Stress o Memoria Perfetta', () => {
    const pc = reanimated(), before = structuredClone(pc)
    const result = moveDomainCard(pc, { kind: 'recall', cardId: 'p5', memory: true })
    expect(result.problem).toContain('Dotazione piena')
    expect(result.pc).toBeUndefined()
    expect(pc).toEqual(before)
    expect(pc.resources).toBeUndefined()
  })

  it('con massimo uno scambia le carte conservando gettoni, esaurimento e usi di entrambe', () => {
    const pc = reanimated()
    pc.domainCards[0].usage = { max: 1, used: 1, refresh: 'rest', hopeCost: 1, stressCost: 0, armorCost: 0 }
    pc.domainCards[5] = { ...pc.domainCards[5], tokens: 4, usage: { max: 3, used: 2, refresh: 'rest', hopeCost: 0, stressCost: 1, armorCost: 0 } }
    const before = structuredClone(pc)
    const result = moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'p0' }).pc!
    expect(result.domainCards.filter((card) => card.inLoadout)).toHaveLength(1)
    expect(result.domainCards[0]).toEqual({ ...before.domainCards[0], inLoadout: false })
    expect(result.domainCards[5]).toEqual({ ...before.domainCards[5], inLoadout: true })
    expect(result.stressMarked).toBe(2)
    expect(pc).toEqual(before)
  })

  it.each(['rest', 'levelUp', 'gm'] as const)('il contesto gratuito %s rispetta il massimo ridotto e permette lo scambio', (context) => {
    const pc = reanimated()
    expect(moveDomainCard(pc, { kind: 'free', cardId: 'p5', context }).pc).toBeUndefined()
    const swapped = moveDomainCard(pc, { kind: 'free', cardId: 'p5', replaceId: 'p0', context }).pc!
    expect(swapped.domainCards.filter((card) => card.inLoadout)).toHaveLength(1)
    expect(swapped.stressMarked).toBe(pc.stressMarked)
    expect(swapped.domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 3 })
  })

  it('il massimo recuperato a tre consente la terza carta e impedisce la quarta', () => {
    const pc = reanimated(3, 2)
    const third = moveDomainCard(pc, { kind: 'recall', cardId: 'p5' }).pc!
    expect(third.domainCards.filter((card) => card.inLoadout)).toHaveLength(3)
    expect(moveDomainCard(third, { kind: 'recall', cardId: 'p2' }).problem).toContain('Dotazione piena')
    expect(third.stressMarked).toBe(2)
  })

  it.each([0, 6, 1.5, NaN, null])('un massimo non valido (%s) blocca ingressi e pagamenti, lasciando possibili le correzioni in riserva', (max) => {
    const pc = reanimated()
    Object.assign(pc, { reanimatedLoadoutMax: max })
    pc.resources = [{ id: MEMORY_RESOURCE, name: 'Memoria Perfetta', source: 'Prova', current: 1, max: 1, refresh: 'rest' }]
    const before = structuredClone(pc)
    for (const move of [{ kind: 'recall', cardId: 'p5', replaceId: 'p0', memory: true }, { kind: 'free', cardId: 'p5', replaceId: 'p0', context: 'gm' }] as const) {
      const result = moveDomainCard(pc, move)
      expect(result.problem).toContain('Dotazione massima')
      expect(result.pc).toBeUndefined()
      expect(pc).toEqual(before)
    }
    expect(moveDomainCard(pc, { kind: 'vault', cardId: 'p0' }).pc?.domainCards[0].inLoadout).toBe(false)
    expect(moveDomainCard(pc, { kind: 'retire', cardId: 'p0' }).pc?.domainCards[0]).toMatchObject({ inLoadout: false, permanentVault: true })
  })

  it('consente di ridurre una dotazione già oltre il massimo, senza regalare un ingresso', () => {
    const pc = reanimated(1, 2)
    expect(moveDomainCard(pc, { kind: 'recall', cardId: 'p5', replaceId: 'p0' }).pc).toBeUndefined()
    const corrected = moveDomainCard(pc, { kind: 'vault', cardId: 'p1' }).pc!
    expect(corrected.domainCards.filter((card) => card.inLoadout)).toHaveLength(1)
    expect(moveDomainCard(corrected, { kind: 'recall', cardId: 'p5', replaceId: 'p0' }).pc?.domainCards.filter((card) => card.inLoadout)).toHaveLength(1)
  })
})
