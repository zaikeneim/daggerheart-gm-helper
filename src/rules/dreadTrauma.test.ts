import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcDomainCard, PcResource } from '../types.ts'
import { newCompanion } from './companion.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { dreadTraumaUsed, dreadTraumaUseProblem, preserveDreadTraumaUse, resolveDreadTrauma, type DreadTraumaRequest } from './dreadTrauma.ts'
import { applyPcEvent } from './effects.ts'
import { sanitizePc } from './pcSheet.ts'
import { LAST_HP_MARKER } from './sessionLog.ts'

const useId = 'dread:shared-trauma:use'
const card = (id = 'trauma'): PcDomainCard => ({ id, card: { id: 'invented-trauma', name: 'Trauma Condiviso', domain: 'Dread', level: 3, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione originale di prova.' }, inLoadout: true, exhausted: false, tokens: 2, mechanic: 'dread-shared-trauma' })
const pc = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `PG inventato ${id}`, hpMax: 6, hpMarked: 1, ...patch })
const owner = (patch: Partial<PC> = {}) => pc('owner', { domainCards: [card()], ...patch })
const table = () => [owner(), pc('donor', { hpMarked: 2 }), pc('recipient', { hpMarked: 4 })]
const request: DreadTraumaRequest = { actorId: 'owner', cardId: 'trauma', donorId: 'donor', recipientId: 'recipient', hp: 2, confirmed: true }
const run = (pcs = table(), req = request, makeId = vi.fn(() => 'bond-event'), party = pcs) => resolveDreadTrauma(pcs, party, req, makeId)
const spent: PcResource = { id: useId, name: 'Trauma Condiviso', source: 'Carta dominio', max: 1, current: 0, refresh: 'rest' }

it.each(['petrified', 'weredrake'] as const)('il possessore %s non può iniziare un trasferimento né consumare l’uso o generare Legame', (curse) => {
  const pcs = table(), makeId = vi.fn(() => 'unused')
  pcs[0].hf = { curse, transformation: 'werewolf', wolfForm: true, favor: 3 }
  pcs[0].resources = [{ ...spent, current: 1 }]
  pcs[1] = { ...pcs[1], classId: 'ranger', subclass: 'Ferale', hpMarked: 4, companion: { ...newCompanion(), upgrades: ['bonded'] } }
  const before = structuredClone(pcs), out = run(pcs, request, makeId)
  expect(out.problem).toMatch(/Pietrificato|Dracoide/); expect(out.pcs).toBeUndefined(); expect(out.report).toBeUndefined()
  expect(pcs).toEqual(before); expect(makeId).not.toHaveBeenCalled()
})

it.each(['petrified', 'weredrake'] as const)('un beneficiario %s può ricevere la cura dal possessore sano senza agire', (curse) => {
  const pcs = table(), makeId = vi.fn(() => 'unused')
  pcs[1].hf = { curse }; pcs[2].hf = { curse }; pcs[2].unconscious = true
  const before = structuredClone(pcs), out = run(pcs, request, makeId)
  expect(out.pcs?.[0].resources).toEqual([spent])
  expect(out.pcs?.[1]).toMatchObject({ hpMarked: 4, hf: { curse } })
  expect(out.pcs?.[2]).toMatchObject({ hpMarked: 2, unconscious: false, hf: { curse } })
  expect(pcs).toEqual(before); expect(makeId).not.toHaveBeenCalled()
})

it.each(['petrified', 'weredrake'] as const)('le rettifiche dell’uso %s restano disponibili senza un trasferimento di PF', (curse) => {
  const current = owner({ hf: { curse } }), before = structuredClone(current)
  const out = preserveDreadTraumaUse(current, true)
  expect(out.pc).toEqual({ ...current, resources: [spent] })
  expect(current).toEqual(before)
})

it('compone trasferimento e utilizzo senza modificare ingressi, altre risorse o altri PG', () => {
  const pcs = table(), other = pc('outside'), makeId = vi.fn(() => 'unused')
  pcs[0].hope = 0; pcs[0].stressMarked = pcs[0].stressMax
  pcs[0].resources = [{ id: 'other', name: 'Risorsa inventata', source: 'GM', max: 3, current: 2, refresh: 'manual' }]
  pcs[1].effects = [{ id: 'other', name: 'Effetto inventato', source: 'GM', expires: 'manual', conditions: ['vulnerable'] }]
  pcs.push(other)
  const before = structuredClone(pcs), out = run(pcs, request, makeId)
  expect(out.report).toEqual({ donorLabel: pcs[1].name, recipientLabel: pcs[2].name, hp: 2, lastHp: false })
  expect(out.pcs?.[1].hpMarked).toBe(4); expect(out.pcs?.[2].hpMarked).toBe(2)
  expect(out.pcs?.[0]).toEqual({ ...pcs[0], resources: [...pcs[0].resources!, spent] })
  expect(out.pcs?.[1].effects).toBe(pcs[1].effects); expect(out.pcs?.[3]).toBe(other)
  expect(out.note).toContain('Trauma Condiviso'); expect(makeId).not.toHaveBeenCalled()
  expect(pcs).toEqual(before)
})

it('conserva insieme PF e consumo quando il possessore è il donatore', () => {
  const pcs = table(), out = run(pcs, { ...request, donorId: 'owner' })
  expect(out.pcs?.[0]).toMatchObject({ hpMarked: 3, resources: [spent] })
  expect(out.pcs?.[2].hpMarked).toBe(2)
  expect(dreadTraumaUsed(out.pcs![0])).toBe(true)
})

it('conserva insieme cura e consumo quando il possessore è il destinatario', () => {
  const pcs = table(); pcs[0].hpMarked = 3
  const out = run(pcs, { ...request, recipientId: 'owner' })
  expect(out.pcs?.[0]).toMatchObject({ hpMarked: 1, resources: [spent] })
  expect(out.pcs?.[1].hpMarked).toBe(4)
})

it('la cura risveglia il destinatario; la conferma del consenso resta al GM', () => {
  const pcs = table(); pcs[1].unconscious = true; pcs[2].unconscious = true
  const out = run(pcs)
  expect(out.pcs?.[2]).toMatchObject({ hpMarked: 2, unconscious: false })
  expect(out.pcs?.[1]).toMatchObject({ hpMarked: 4, unconscious: true })
  expect(run(pcs, { ...request, confirmed: false }).pcs).toBeUndefined()
})

it('ultimo PF esce dalla Forma Bestiale e rende visibile la mossa di morte senza sceglierla', () => {
  const pcs = table(), makeId = vi.fn(() => 'unused')
  pcs[1].hpMarked = 4
  pcs[1].beastform = { name: 'Forma inventata' } as NonNullable<PC['beastform']>
  const out = run(pcs, request, makeId), donor = out.pcs![1]
  expect(out.report?.lastHp).toBe(true)
  expect(donor).toMatchObject({ hpMarked: 6, beastform: null, dead: false, unconscious: false })
  expect(donor.hpMarked >= donor.hpMax && !donor.dead).toBe(true)
  expect(out.note).toContain(LAST_HP_MARKER); expect(out.note).toContain('Forma Bestiale (Forma inventata)')
  expect(makeId).not.toHaveBeenCalled()
})

it('ultimo PF prepara un nuovo Legame soltanto dopo le validazioni e conserva gli altri stati', () => {
  const pcs = table(), makeId = vi.fn(() => 'new-bond')
  pcs[1] = { ...pcs[1], classId: 'ranger', subclass: 'Ferale', hpMarked: 4, companion: { ...newCompanion(), upgrades: ['bonded'] }, classState: { cloaked: true, companionBond: { id: 'old', used: true } } }
  expect(run(pcs, { ...request, hp: 3 }, makeId).pcs).toBeUndefined()
  expect(makeId).not.toHaveBeenCalled()
  const out = run(pcs, request, makeId)
  expect(out.pcs?.[1].classState).toEqual({ cloaked: true, companionBond: { id: 'new-bond', used: false } })
  expect(out.pcs?.[1].companion).toBe(pcs[1].companion)
  expect(out.note).toContain('Legame del compagno'); expect(makeId).toHaveBeenCalledTimes(1)
})

it('non genera ID per Legame prima dell’ultimo PF o senza privilegio acquisito', () => {
  for (const patch of [
    { classId: 'ranger' as const, subclass: 'Ferale', hpMarked: 2, companion: { ...newCompanion(), upgrades: ['bonded' as const] } },
    { classId: 'ranger' as const, subclass: 'Ferale', hpMarked: 4, companion: newCompanion() },
    { classId: 'warrior' as const, hpMarked: 4, companion: { ...newCompanion(), upgrades: ['bonded' as const] } },
  ]) {
    const pcs = table(), makeId = vi.fn(() => 'unused'); pcs[1] = { ...pcs[1], ...patch }
    expect(run(pcs, request, makeId).pcs).toBeDefined(); expect(makeId).not.toHaveBeenCalled()
  }
})

it('rifiuta conferma assente, membri assenti o duplicati e le due identità uguali senza effetti', () => {
  const pcs = table(), before = structuredClone(pcs), makeId = vi.fn(() => 'unused')
  for (const patch of [{ confirmed: false }, { actorId: '' }, { actorId: 'missing' }, { donorId: 'missing' }, { recipientId: 'missing' }, { donorId: 'recipient' }]) {
    expect(run(pcs, { ...request, ...patch }, makeId).pcs).toBeUndefined()
  }
  for (const id of ['owner', 'donor', 'recipient']) {
    expect(run(pcs, request, makeId, pcs.filter((p) => p.id !== id)).pcs).toBeUndefined()
    expect(run([...pcs, pcs.find((p) => p.id === id)!], request, makeId).pcs).toBeUndefined()
  }
  expect(makeId).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
})

it('rifiuta quantità non positive, frazionarie, non finite o oltre entrambi i saldi', () => {
  const pcs = table(), before = structuredClone(pcs), makeId = vi.fn(() => 'unused')
  for (const hp of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, 5]) expect(run(pcs, { ...request, hp }, makeId).pcs).toBeUndefined()
  pcs[2].hpMarked = 1
  expect(run(pcs, request, makeId).pcs).toBeUndefined()
  pcs[2].hpMarked = before[2].hpMarked
  expect(pcs).toEqual(before); expect(makeId).not.toHaveBeenCalled()
})

it('richiede possessore capace e tracce PF valide di entrambi i partecipanti vivi', () => {
  for (const index of [0, 1, 2]) {
    for (const patch of [{ dead: true }, { hpMarked: -1 }, { hpMarked: 7 }, { hpMarked: NaN }, { hpMarked: 1.5 }, { hpMax: 0 }, { hpMax: Infinity }, { hpMax: 6.5 }]) {
      const pcs = table(), makeId = vi.fn(() => 'unused'); pcs[index] = { ...pcs[index], ...patch }
      expect(run(pcs, request, makeId).pcs).toBeUndefined(); expect(makeId).not.toHaveBeenCalled()
    }
  }
  for (const patch of [{ unconscious: true }, { hpMarked: 6 }]) {
    const pcs = table(); pcs[0] = { ...pcs[0], ...patch }
    expect(run(pcs).pcs).toBeUndefined()
  }
})

it('verifica la carta scelta precisa e non la sostituisce con un’altra copia attiva', () => {
  const invalidCards: Partial<PcDomainCard>[] = [{ inLoadout: false }, { permanentVault: true }, { mechanic: undefined }, { card: { ...card().card, level: 2 } }, { usage: { max: 1, used: 0, refresh: 'rest', hopeCost: 0, stressCost: 0, armorCost: 0 } }]
  for (const patch of invalidCards) {
    const pcs = table(); pcs[0].domainCards = [{ ...card(), ...patch }, card('other')]
    expect(run(pcs).pcs).toBeUndefined()
  }
  const pcs = table(); pcs[0].domainCards = [card('other')]
  expect(run(pcs).pcs).toBeUndefined()
  pcs[0].domainCards = [card(), card()]
  expect(run(pcs).pcs).toBeUndefined()
})

it('riserva corrotta o duplicata blocca il comando prima di qualsiasi ID o modifica', () => {
  const corrupt = [{ current: -1 }, { current: 2 }, { current: NaN }, { current: 0.5 }, { max: 2 }, { refresh: 'scene' }]
  for (const patch of corrupt) {
    const pcs = table(), makeId = vi.fn(() => 'unused'); pcs[0].resources = [{ ...spent, current: 1, ...patch } as PcResource]
    expect(dreadTraumaUseProblem(pcs[0])).toContain('non valida'); expect(dreadTraumaUsed(pcs[0])).toBe(true)
    expect(run(pcs, request, makeId).pcs).toBeUndefined(); expect(makeId).not.toHaveBeenCalled()
  }
  const pcs = table(); pcs[0].resources = [{ ...spent, current: 1 }, { ...spent, current: 1 }]
  expect(run(pcs).pcs).toBeUndefined()
  pcs[0].resources = {} as PC['resources']
  expect(run(pcs).pcs).toBeUndefined()
})

it('un utilizzo impedisce replay e seconde copie, mentre un altro possessore conserva il proprio uso', () => {
  const first = run().pcs!
  expect(dreadTraumaUseProblem(first[0])).toContain('già utilizzato')
  expect(run(first).pcs).toBeUndefined()
  first[0].domainCards.push(card('copy'))
  expect(run(first, { ...request, cardId: 'copy' }).pcs).toBeUndefined()
  const other = owner({ id: 'other-owner' }), pcs = [...first, other]
  expect(run(pcs, { ...request, actorId: other.id }).pcs).toBeDefined()
  expect(first[0].resources?.filter((r) => r.id === useId)).toEqual([spent])
})

it('ricarica ai riposi breve e lungo, senza ricariche per azione, scena o sessione', () => {
  const first = run().pcs!
  for (const event of ['action', 'scene', 'session'] as const) {
    const next = first.map((p) => applyPcEvent(p, event))
    expect(dreadTraumaUsed(next[0])).toBe(true); expect(run(next).pcs).toBeUndefined()
  }
  for (const event of ['shortRest', 'longRest'] as const) {
    const next = first.map((p) => applyPcEvent(p, event))
    expect(dreadTraumaUsed(next[0])).toBe(false); expect(run(next).pcs).toBeDefined()
    expect(first[0].resources).toEqual([spent])
  }
})

it('riserva e toggle non ricaricano l’uso né eliminano effetti indipendenti', () => {
  const pcs = run().pcs!, effect = { id: 'other', name: 'Effetto inventato', source: 'GM', expires: 'manual' as const, conditions: [] }
  let current: PC = { ...pcs[0], effects: [effect] }
  current = moveDomainCard(current, { kind: 'vault', cardId: 'trauma' }).pc!
  expect(dreadTraumaUsed(current)).toBe(true)
  current = moveDomainCard(current, { kind: 'free', cardId: 'trauma', context: 'gm' }).pc!
  current = moveDomainCard(current, { kind: 'mechanic', cardId: 'trauma', enabled: false, confirmed: true }).pc!
  current = moveDomainCard(current, { kind: 'mechanic', cardId: 'trauma', enabled: true, confirmed: true }).pc!
  expect(current.resources).toEqual([spent]); expect(current.effects).toEqual([effect])
  expect(run([current, ...pcs.slice(1)]).pcs).toBeUndefined()
})

it('il Rianimato può ricevere la cura fuori riposo senza un requisito aggiuntivo di resti', () => {
  const pcs = table(); pcs[2].hf = { ...pcs[2].hf, transformation: 'reanimated' }
  const out = run(pcs)
  expect(out.pcs?.[2]).toMatchObject({ hpMarked: 2, hf: { transformation: 'reanimated' } })
})

const otherResources = (count: number): PcResource[] => Array.from({ length: count }, (_, i) => ({ id: `other-${i}`, name: `Risorsa inventata ${i}`, source: 'GM', max: 2, current: 1, refresh: 'manual' }))

it('cento risorse senza spazio per il marker bloccano il trasferimento prima di Legame', () => {
  const pcs = table(), makeId = vi.fn(() => 'unused')
  pcs[0].resources = otherResources(100)
  pcs[1] = { ...pcs[1], classId: 'ranger', subclass: 'Ferale', hpMarked: 4, companion: { ...newCompanion(), upgrades: ['bonded'] } }
  const before = structuredClone(pcs), out = run(pcs, request, makeId)
  expect(dreadTraumaUseProblem(pcs[0])).toContain('limite tecnico di 100 risorse')
  expect(out.problem).toContain('limite tecnico di 100 risorse')
  expect(out.pcs).toBeUndefined(); expect(makeId).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
})

it('da novantanove a cento risorse il roundtrip conserva consumo e tutte le risorse indipendenti', () => {
  const pcs = table(), resources = otherResources(99); pcs[0].resources = resources
  const out = run(pcs), reloaded = out.pcs!.map((p) => sanitizePc(p) as PC)
  expect(out.pcs?.[0].resources).toHaveLength(100)
  expect(reloaded[0].resources).toEqual([...resources, spent])
  expect(dreadTraumaUsed(reloaded[0])).toBe(true); expect(run(reloaded).pcs).toBeUndefined()
  expect(pcs[0].resources).toBe(resources); expect(resources).toHaveLength(99)
})

it('riusa un marker valido già presente fra cento risorse senza aggiungere una voce', () => {
  const pcs = table(), resources = otherResources(99)
  pcs[0].resources = [{ ...spent, current: 1 }, ...resources]
  expect(dreadTraumaUseProblem(pcs[0])).toBeNull()
  const out = run(pcs), reloaded = sanitizePc(out.pcs![0]) as PC
  expect(out.pcs?.[0].resources).toHaveLength(100)
  expect(out.pcs?.[0].resources?.filter((r) => r.id !== useId)).toEqual(resources)
  expect(reloaded.resources?.filter((r) => r.id !== useId)).toEqual(resources)
  expect(reloaded.resources?.filter((r) => r.id === useId)).toEqual([spent])
  expect(dreadTraumaUsed(reloaded)).toBe(true)
})

it('adozione senza utilizzo speso restituisce lo stesso PG senza creare o correggere risorse', () => {
  for (const resources of [undefined, otherResources(100), [{ ...spent, max: 2 }]]) {
    const current = owner({ resources }), out = preserveDreadTraumaUse(current, false)
    expect(out.pc).toBe(current); expect(out.problem).toBeUndefined()
    expect(current.resources).toBe(resources)
  }
})

it('adozione di un uso generico speso crea il marker senza modificare altre tracce o risorse', () => {
  const current = owner({ resources: otherResources(99) }), before = structuredClone(current)
  const out = preserveDreadTraumaUse(current, true)
  expect(out.pc).toEqual({ ...current, resources: [...current.resources!, spent] })
  expect(current).toEqual(before)
  expect(dreadTraumaUsed(sanitizePc(out.pc) as PC)).toBe(true)
})

it('adozione conserva il marker consumato identico o consuma quello disponibile nella stessa posizione', () => {
  const already = owner({ resources: [spent, ...otherResources(99)] })
  expect(preserveDreadTraumaUse(already, true).pc).toBe(already)
  const ready = owner({ resources: [{ ...spent, name: 'Nome conservato', source: 'GM', current: 1 }, ...otherResources(99)] })
  const out = preserveDreadTraumaUse(ready, true)
  expect(out.pc?.resources).toHaveLength(100)
  expect(out.pc?.resources?.[0]).toEqual({ ...ready.resources![0], current: 0 })
  expect(out.pc?.resources?.slice(1)).toEqual(ready.resources?.slice(1))
  expect(ready.resources?.[0].current).toBe(1)
})

it('adozione di un uso speso rifiuta riserva corrotta, duplicati e capacità esaurita senza correzioni', () => {
  const resources: PC['resources'][] = [otherResources(100), [spent, spent], ...[{ max: 2 }, { current: -1 }, { current: 2 }, { current: NaN }, { current: 0.5 }, { refresh: 'scene' }].map((patch) => [{ ...spent, ...patch } as PcResource]), {} as PC['resources']]
  for (const entries of resources) {
    const current = owner({ resources: entries }), before = structuredClone(current)
    const out = preserveDreadTraumaUse(current, true)
    expect(out.pc).toBeUndefined(); expect(out.problem).toBeTruthy(); expect(current).toEqual(before)
  }
})
