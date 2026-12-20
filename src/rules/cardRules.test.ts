import { describe, expect, it } from 'vitest'
import type { DomainCard, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { applyPcEvent } from './effects.ts'
import { cleanTableState, sanitizePc, withFreshIds } from './pcSheet.ts'
import { applyLevelUp, levelUpProblems, type LevelUpChoices, type Pick } from './leveling.ts'
import { cardsForChoice, fulfillDomainChoice, levelCardSlots, safePendingChoices } from './levelCards.ts'

const card = (id: string, patch: Partial<DomainCard> = {}): DomainCard => ({ id, name: `Carta inventata ${id}`, source: 'custom', domain: 'Codex', level: 2, type: 'Spell', recallCost: 0, text: 'Effetto inventato per il test.', ...patch })
const hero = (): PC => ({ ...newPc(), id: 'w', name: 'Mago inventato', classId: 'wizard', subclass: 'Scuola della Conoscenza', hope: 4, domainCards: [{ id: 'owned', card: card('c'), inLoadout: true, exhausted: false, tokens: 2 }] })
const picks: Pick[] = [{ tier: 2, id: 'hp' }, { tier: 2, id: 'stress' }]
const choices: LevelUpChoices = { traits: [], experiences: [], newExperience: 'Esperienza inventata' }

describe('usi strutturati e acquisizione carte', () => {
  it('costo e utilizzo sono atomici, multiuso non è un semplice esaurimento booleano', () => {
    let pc = hero()
    pc = moveDomainCard(pc, { kind: 'configure', cardId: 'owned', usage: { max: 2, refresh: 'session', hopeCost: 1, stressCost: 1, armorCost: 0 } }).pc!
    const fail = moveDomainCard({ ...pc, hope: 0 }, { kind: 'use', cardId: 'owned' })
    expect(fail.pc).toBeUndefined()
    expect(pc.domainCards[0].usage?.used).toBe(0)
    pc = moveDomainCard(pc, { kind: 'use', cardId: 'owned' }).pc!
    expect(pc).toMatchObject({ hope: 3, stressMarked: 1, domainCards: [{ exhausted: false, tokens: 2, usage: { used: 1 } }] })
    pc = moveDomainCard(pc, { kind: 'use', cardId: 'owned' }).pc!
    expect(pc.domainCards[0].exhausted).toBe(true)
    expect(moveDomainCard(pc, { kind: 'use', cardId: 'owned' }).pc).toBeUndefined()
    expect(applyPcEvent(pc, 'longRest').domainCards[0].exhausted).toBe(true)
    expect(applyPcEvent(pc, 'session').domainCards[0]).toMatchObject({ exhausted: false, usage: { used: 0 } })
  })
  it('scene/riposo/lungo sono distinti e un limite configurato prevale sul testo', () => {
    const pc = hero()
    pc.domainCards[0].card.text = 'Una volta per sessione: testo inventato.'
    pc.domainCards[0].usage = { max: 3, used: 3, refresh: 'longRest', hopeCost: 0, stressCost: 0, armorCost: 0 }
    pc.domainCards[0].exhausted = true
    expect(applyPcEvent(pc, 'session').domainCards[0].usage?.used).toBe(3)
    expect(applyPcEvent(pc, 'shortRest').domainCards[0].usage?.used).toBe(3)
    expect(applyPcEvent(pc, 'longRest').domainCards[0].usage?.used).toBe(0)
    const scene = { ...pc, domainCards: [{ ...pc.domainCards[0], usage: { ...pc.domainCards[0].usage!, refresh: 'scene' as const } }] }
    expect(applyPcEvent(scene, 'scene').domainCards[0].usage?.used).toBe(0)
  })
  it('configurare non ricarica; reset richiede conferma e riserva non permette uso', () => {
    const pc = hero()
    pc.domainCards[0].usage = { max: 3, used: 3, refresh: 'rest', hopeCost: 0, stressCost: 0, armorCost: 0 }
    const configured = moveDomainCard(pc, { kind: 'configure', cardId: 'owned', usage: { ...pc.domainCards[0].usage, max: 1 } }).pc!
    expect(configured.domainCards[0].usage?.used).toBe(3)
    expect(moveDomainCard(configured, { kind: 'resetUsage', cardId: 'owned', confirmed: false }).pc).toBeUndefined()
    const reset = moveDomainCard(configured, { kind: 'resetUsage', cardId: 'owned', confirmed: true }).pc!
    expect(reset.domainCards[0].usage?.used).toBe(0)
    const vaulted = moveDomainCard(reset, { kind: 'vault', cardId: 'owned' }).pc!
    expect(moveDomainCard(vaulted, { kind: 'use', cardId: 'owned' }).pc).toBeUndefined()
  })
  it('collegare conserva durata, spostamento e copia rimappano la fonte senza cancellare effetti', () => {
    const pc = hero()
    pc.effects = [{ id: 'e', name: 'Effetto inventato', source: 'Carta inventata', expires: 'longRest', conditions: ['vulnerable'] }]
    const linked = moveDomainCard(pc, { kind: 'linkEffect', cardId: 'owned', effectId: 'e' }).pc!
    const vaulted = moveDomainCard(linked, { kind: 'vault', cardId: 'owned' }).pc!
    expect(vaulted.effects?.[0]).toMatchObject({ cardId: 'owned', expires: 'longRest', conditions: ['vulnerable'] })
    const copied = withFreshIds(vaulted)
    expect(copied.effects?.[0].cardId).toBe(copied.domainCards[0].id)
    expect(copied.effects?.[0].id).not.toBe('e')
    expect(cleanTableState(linked).effects).toEqual([])
  })
  it('import sanitizzato limita i parametri e conserva il conteggio speso nella copia pulita', () => {
    const pc = hero()
    pc.domainCards[0].usage = { max: 200, used: 199, refresh: 'longRest', hopeCost: 90, stressCost: -1, armorCost: 0 }
    const sanitized = sanitizePc(pc) as PC
    expect(sanitized.domainCards[0]).toMatchObject({ exhausted: true, usage: { max: 100, used: 100, hopeCost: 12, stressCost: 0 } })
    expect(cleanTableState(sanitized).domainCards[0]).toMatchObject({ exhausted: false, usage: { used: 0 } })
    expect(safePendingChoices([{ id: 'x', level: 99, maxLevel: 2, domains: [] }])).toEqual([])
  })
  it('scelta durante il livello: carta vera, unica, non posseduta e entro domini/livello', () => {
    const pc = hero(), library = [card('next'), card('high', { level: 3 }), card('wrong', { domain: 'Bone' })]
    const good = { ...choices, cards: { ids: ['next'], defer: false } }
    expect(levelUpProblems(pc, picks, good, library)).toEqual([])
    const result = applyLevelUp(pc, picks, good, library, () => 'new-card')
    expect(result.patch.domainCards?.map((d) => d.card.id)).toEqual(['c', 'next'])
    expect(result.patch.pendingDomainChoices).toEqual([])
    expect(levelUpProblems(pc, picks, { ...good, cards: { ids: ['high'], defer: false } }, library)).not.toEqual([])
    expect(levelUpProblems(pc, picks, { ...good, cards: { ids: ['c'], defer: false } }, [pc.domainCards[0].card])).not.toEqual([])
    expect(levelUpProblems(pc, picks, { ...good, cards: { ids: ['wrong'], defer: false } }, library)).not.toEqual([])
  })
  it('scelte pendenti hanno limiti congelati e si risolvono una sola volta anche a dotazione piena', () => {
    let pc = hero()
    const result = applyLevelUp(pc, picks, { ...choices, cards: { ids: [], defer: true } }, [], () => 'new-card')
    pc = { ...pc, ...result.patch, level: 8 }
    expect(pc.pendingDomainChoices).toHaveLength(1)
    const slot = pc.pendingDomainChoices![0]
    expect(slot).toMatchObject({ level: 2, maxLevel: 2 })
    expect(fulfillDomainChoice(pc, slot.id, card('late', { level: 3 }), () => 'a').pc).toBeUndefined()
    pc.domainCards = Array.from({ length: 5 }, (_, i) => ({ ...pc.domainCards[0], id: `owned${i}`, card: card(`have${i}`) }))
    const acquired = fulfillDomainChoice(pc, slot.id, card('late'), () => 'new')
    expect(acquired.pc?.domainCards[5]).toMatchObject({ inLoadout: false, id: 'new' })
    expect(fulfillDomainChoice(acquired.pc!, slot.id, card('again'), () => 'x').pc).toBeUndefined()
  })
  it('extra di avanzamento e Conoscenza sono slot distinti; multiclasse mantiene il limite dimezzato', () => {
    const pc = { ...hero(), level: 4 }
    expect(levelCardSlots(pc, [{ tier: 3, id: 'subclass' }], choices)).toHaveLength(2)
    expect(levelCardSlots(pc, [{ tier: 2, id: 'domainCard' }], choices).map((s) => s.maxLevel)).toEqual([5, 4])
    const slots = levelCardSlots(pc, [{ tier: 3, id: 'multiclass' }], { ...choices, multiclass: { classId: 'ranger', subclass: 'Apripista', domain: 'Bone', spellcastTrait: 'agility' } })
    expect(cardsForChoice(pc, slots[0], [card('bone3', { domain: 'Bone', level: 3 }), card('bone4', { domain: 'Bone', level: 4 })]).map((c) => c.id)).toEqual(['bone3'])
    const two = [{ tier: 2, id: 'domainCard' as const }, { tier: 2, id: 'hp' as const }] satisfies Pick[]
    expect(levelUpProblems(hero(), two, { ...choices, cards: { ids: ['x', 'x'], defer: false } }, [card('x')])).toContain('Scegli carte diverse.')
  })
})
