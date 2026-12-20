import { expect, it, vi } from 'vitest'
import type { Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { applyPcEvent } from './effects.ts'
import { DREAD_ADVANCED_CARDS, type DreadAdvancedMechanic as CatalogKey } from './dreadCatalog.ts'
import { DREAD_ADVANCED_SPELLS, clearDreadJoltOnHpLoss, consumeDreadWithering, copyDreadSpellState, dreadSpellOnHpLoss, endDreadWall, payAndRollDreadSpell, resolveDreadJolt, resolveDreadSpell, resolveDreadWallCrossing, safeDreadSpellState, type DreadAdvancedMechanic, type DreadSpellResolution, type DreadSpellStart } from './dreadSpells.ts'

const owner = (mechanic: DreadAdvancedMechanic, patch: Partial<PC> = {}): PC => {
  const meta = DREAD_ADVANCED_SPELLS[mechanic]
  const card: PcDomainCard = { id: 'card', card: { id: 'synthetic', name: meta.name, level: meta.level, type: 'Spell', domain: 'Dread', recallCost: meta.recall, text: 'Testo di prova inventato.', source: 'import' }, inLoadout: true, exhausted: false, tokens: 0, mechanic }
  return { ...newPc(), id: 'p', name: 'Incantatore inventato', classId: 'wizard', subclass: '', spellcastTrait: 'knowledge', level: 9, coreRules: 'manual', traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 2 }, proficiency: 2, hpMax: 6, hpMarked: 3, stressMax: 6, stressMarked: 0, hope: 5, resources: [], effects: [], classState: {}, hf: {}, domainCards: [card], ...patch }
}
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 8, stress: 6, difficulty: 10, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) })
const start = (mechanic: DreadAdvancedMechanic, patch: Partial<DreadSpellStart> = {}): DreadSpellStart => ({ id: 'event', pcId: 'p', mechanic, targetIds: ['a'], confirmed: true, rangeConfirmed: true, trait: 'knowledge', modifier: 0, advantage: 0, disadvantage: 0, experiences: [], table: { hope: 8, fear: 4 }, ...patch })
const resolution = (patch: Partial<DreadSpellResolution> = {}): DreadSpellResolution => ({ confirmed: true, spend: 1, applyEffect: true, targets: [{ id: 'a', resistance: 'none' }], splashIds: [], splashConfirmed: false, ...patch })
function begin(key: DreadAdvancedMechanic, request: Partial<DreadSpellStart> = {}, patch: Partial<PC> = {}) {
  const p = owner(key, patch), c = fight(), out = payAndRollDreadSpell([p], [p], c, start(key, request), () => 0)
  expect(out.problem).toBeUndefined()
  return { p, c, out }
}
const finish = (out: ReturnType<typeof payAndRollDreadSpell>, patch: Partial<DreadSpellResolution> = {}, rng = () => 0) => resolveDreadSpell(out.pcs!, out.pcs!, out.combat!, 'p', resolution(patch), rng)

it('confronta il Tiro Incantesimo con la Difficoltà effettiva dell’avversario', () => {
  const pc = owner('dread-withering-bolt'), combat = fight()
  combat.adversaries[0].template.difficulty = 15
  combat.adversaries[0].effects = [{ id: 'distracted', name: 'Distratto', source: 'GM', conditions: [], distracted: true }]
  const result = payAndRollDreadSpell([pc], [pc], combat, start('dread-withering-bolt', { table: { hope: 8, fear: 3 } }))
  expect(result.pcs?.[0].classState?.dreadSpells?.pending?.roll).toMatchObject({ total: 13, difficulty: 13, success: true })
})

it('conserva costi e dadi senza premi; ricarica riprende una sola risoluzione', () => {
  const { p, out } = begin('dread-withering-bolt')
  expect(out.pcs![0].hope).toBe(p.hope)
  expect(safeDreadSpellState(out.pcs![0].classState!.dreadSpells)).toEqual(out.pcs![0].classState!.dreadSpells)
  const again = payAndRollDreadSpell(out.pcs!, out.pcs!, out.combat!, start('dread-withering-bolt', { id: 'other' }))
  expect(again.problem).toContain('Risolvi prima')
  const result = finish(out, { damageDice: [6, 6] })
  expect(result.pcs![0].hope).toBe(p.hope + 1)
  expect(result.combat!.adversaries[0].hpMarked).toBe(3)
  expect(resolveDreadSpell(result.pcs!, result.pcs!, result.combat!, 'p', resolution()).problem).toContain('Nessun risultato')
})

it('Folgore distingue dadi con Paura e dimezza il prossimo attacco riuscito una sola volta', () => {
  const { out } = begin('dread-withering-bolt', { table: { hope: 4, fear: 8 } })
  const result = finish(out, { damageDice: [10, 10] })
  expect(result.fearDelta).toBe(1)
  const miss = consumeDreadWithering(result.combat!, 'a', 15, false)
  expect(miss.amount).toBe(15)
  const hit = consumeDreadWithering(miss.combat, 'a', 15, true)
  expect(hit.amount).toBe(8)
  expect(consumeDreadWithering(hit.combat, 'a', 15, true).amount).toBe(15)
})

it('Folgore fallita paga la scelta prima dei premi; nessun danno o effetto', () => {
  const { out } = begin('dread-withering-bolt', { table: { hope: 2, fear: 3 } })
  const missing = finish(out)
  expect(missing.problem).toContain('Scegli il pagamento')
  const result = finish(out, { failurePayment: 'stress' })
  expect(result.pcs![0].stressMarked).toBe(1)
  expect(result.combat!.adversaries[0]).toEqual(out.combat!.adversaries[0])
})

it('blocca presupposti, duplicati e dadi incompleti prima del primo RNG', () => {
  const pc = owner('dread-withering-bolt'), c = fight(), rng = vi.fn(() => { throw new Error('RNG vietato') })
  for (const patch of [{ confirmed: false }, { rangeConfirmed: false }, { targetIds: ['a', 'a'] }, { targetIds: ['missing'] }, { advantage: 1, table: { hope: 8, fear: 4 } }, { trait: 'agility' as const }]) expect(payAndRollDreadSpell([pc], [pc], c, start('dread-withering-bolt', patch), rng).problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
})

it('Castigo richiede alleato ferito e aggressore visibile; paga solo il successo senza premi', () => {
  const p = owner('dread-horrid-retribution'), ally = { ...p, id: 'ally' }, c = fight()
  expect(payAndRollDreadSpell([p, ally], [p, ally], c, start('dread-horrid-retribution')).problem).toContain('alleato')
  const out = payAndRollDreadSpell([p, ally], [p, ally], c, start('dread-horrid-retribution', { allyId: 'ally', allyDamageConfirmed: true, visibleConfirmed: true }), () => 0)
  expect(out.pcs![0].stressMarked).toBe(0)
  const result = finish(out, { damageDice: [6, 6] })
  expect(result.pcs![0].stressMarked).toBe(1)
  expect(result.pcs![0].hope).toBe(p.hope)
  expect(result.fearDelta).toBe(0)
  expect(result.lastRoll?.reaction).toBe(true)
})

it('Castigo fallito non paga Stress e non produce Paura', () => {
  const p = owner('dread-horrid-retribution'), ally = { ...p, id: 'ally' }
  const out = payAndRollDreadSpell([p, ally], [p, ally], fight(), start('dread-horrid-retribution', { allyId: 'ally', allyDamageConfirmed: true, visibleConfirmed: true, table: { hope: 2, fear: 3 } }), () => 0)
  const result = finish(out)
  expect(result.pcs![0].stressMarked).toBe(0)
  expect(result.fearDelta).toBe(0)
})

it('Risucchio usa +1 dado con Paura, cura solo PF effettivi e ricarica al lungo', () => {
  const { out } = begin('dread-essence-drain', { table: { hope: 4, fear: 8 } })
  const result = finish(out, { damageDice: [12, 12, 12] })
  expect(result.pcs![0].hpMarked).toBe(0)
  expect(result.pcs![0].proficiency).toBe(2)
  const use = result.pcs![0].resources!.find((r) => r.id === 'hf:dread-essence-drain')!
  expect(use.current).toBe(0)
  expect(applyPcEvent(result.pcs![0], 'shortRest').resources!.find((r) => r.id === use.id)!.current).toBe(0)
  expect(applyPcEvent(result.pcs![0], 'longRest').resources!.find((r) => r.id === use.id)!.current).toBe(1)
})

it('Risucchio contro immunità consuma il successo senza curare PF immaginari', () => {
  const { out } = begin('dread-essence-drain')
  const result = finish(out, { damageDice: [12, 12], targets: [{ id: 'a', resistance: 'immune' }] })
  expect(result.pcs![0].hpMarked).toBe(3)
  expect(result.combat!.adversaries[0].hpMarked).toBe(0)
})

it('Evocare usa d8 pari al Tratto e Stress pari ai PF segnati dopo Reazione fallita', () => {
  const { out } = begin('dread-summon-horror')
  expect(out.pcs![0].stressMarked).toBe(1)
  expect(out.pcs![0].resources!.find((r) => r.id === 'hf:dread-summon-horror')!.current).toBe(0)
  expect(finish(out, { damageDice: [8, 8] }).problem).toContain('Reazione 12')
  const result = finish(out, { damageDice: [8, 8], targets: [{ id: 'a', resistance: 'none', reactionPassed: false }] })
  expect(result.combat!.adversaries[0].stressMarked).toBe(3)
  expect(result.combat!.adversaries[0].hpMarked).toBe(3)
})

it.each([
  { dice: [1, 1], resistance: 'none' as const, reactionPassed: false, hp: 1, stress: 1 },
  { dice: [8, 8], resistance: 'resistant' as const, reactionPassed: false, hp: 2, stress: 2 },
  { dice: [8, 8], resistance: 'none' as const, reactionPassed: true, hp: 3, stress: 0 },
  { dice: [8, 8], resistance: 'immune' as const, reactionPassed: undefined, hp: 0, stress: 0 },
])('Evocare applica solo le conseguenze dei PF effettivi: %s', ({ dice, resistance, reactionPassed, hp, stress }) => {
  const { out } = begin('dread-summon-horror')
  const result = finish(out, { damageDice: dice, targets: [{ id: 'a', resistance, reactionPassed }] })
  expect(result.problem).toBeUndefined()
  expect(result.hits?.[0].hp).toBe(hp)
  expect(result.combat!.adversaries[0]).toMatchObject({ hpMarked: hp, stressMarked: stress })
  expect(result.pcs![0].stressMarked).toBe(1)
})

it('Evocare conserva il limite PF del bersaglio sconfitto e risolve una volta', () => {
  const p = owner('dread-summon-horror'), c = fight()
  c.adversaries[0].hpMarked = 7
  const out = payAndRollDreadSpell([p], [p], c, start('dread-summon-horror'), () => 0)
  const result = finish(out, { damageDice: [8, 8], targets: [{ id: 'a', resistance: 'none', reactionPassed: false }] })
  expect(result.problem).toBeUndefined()
  expect(result.hits?.[0].hp).toBe(1)
  expect(result.combat!.adversaries[0]).toMatchObject({ hpMarked: 8, stressMarked: 0, defeated: true })
  expect(resolveDreadSpell(result.pcs!, result.pcs!, result.combat!, 'p', resolution(), () => 0).problem).toBeTruthy()
})

it('lo Stress di Evocare dipende dal PF diretto e non causa un traboccamento inventato', () => {
  const p = owner('dread-summon-horror'), c = fight()
  c.adversaries[0].template.stress = 1
  const out = payAndRollDreadSpell([p], [p], c, start('dread-summon-horror'), () => 0)
  const result = finish(out, { damageDice: [1, 1], targets: [{ id: 'a', resistance: 'none', reactionPassed: false }] })
  expect(result.combat!.adversaries[0]).toMatchObject({ hpMarked: 1, stressMarked: 1, defeated: false })
})

it('Fuoco paga N Speranze e usa reazioni individuali, danno pieno o dimezzato senza premio', () => {
  const { p, out } = begin('dread-dark-fire', { targetIds: ['a', 'b'], table: undefined })
  expect(out.pcs![0].hope).toBe(p.hope - 2)
  expect(out.pcs![0].classState!.dreadSpells!.pending!.roll).toBeNull()
  const result = finish(out, { damageDice: [8, 8], targets: [{ id: 'a', resistance: 'none', reactionPassed: false }, { id: 'b', resistance: 'none', reactionPassed: true }] })
  expect(result.combat!.adversaries[0].hpMarked).toBe(3)
  expect(result.combat!.adversaries[1].hpMarked).toBe(3)
  expect(result.hits?.map((hit) => hit.effectiveDamage)).toEqual([22, 11])
  expect(result.pcs![0].hope).toBe(p.hope - 2)
  expect(result.fearDelta).toBe(0)
  expect(result.lastRoll).toBeUndefined()
})

it('Sobbalzo paga una volta sul danno magico e rimuove soltanto la propria causa al PF successivo', () => {
  const p = owner('dread-fear-jolt'), c = fight()
  c.adversaries[0].conditions = ['vulnerable']
  const out = resolveDreadJolt([p], [p], c, p.id, 'a', 'attack', true, true, () => 0)
  expect(out.pcs![0].stressMarked).toBe(1)
  expect(out.combat!.adversaries[0].effects![0].conditions).toEqual(['vulnerable'])
  expect(resolveDreadJolt(out.pcs!, out.pcs!, out.combat!, p.id, 'a', 'attack', true, true).problem).toBeTruthy()
  expect(clearDreadJoltOnHpLoss(out.combat!, 'a', 0)).toBe(out.combat)
  const cleared = clearDreadJoltOnHpLoss(out.combat!, 'a', 1)
  expect(cleared.adversaries[0].effects).toEqual([])
  expect(cleared.adversaries[0].conditions).toEqual(['vulnerable'])
})

it('Muro paga sul successo, applica Stress alle creature presenti e ai nuovi attraversamenti', () => {
  const { out } = begin('dread-hungry-wall')
  const result = finish(out)
  expect(result.pcs![0].hope).toBe(5)
  expect(result.combat!.adversaries[0].stressMarked).toBe(2)
  expect(result.pcs![0].classState!.dreadSpells!.wall).toBeDefined()
  const crossed = resolveDreadWallCrossing(result.pcs!, result.combat!, 'p', ['b'], 'cross', true)
  expect(crossed.combat!.adversaries[1].stressMarked).toBe(2)
  expect(resolveDreadWallCrossing(result.pcs!, crossed.combat!, 'p', ['b'], 'cross', true).problem).toBeTruthy()
  expect(dreadSpellOnHpLoss(result.pcs![0], 0)).toBe(result.pcs![0])
  expect(dreadSpellOnHpLoss(result.pcs![0], 1).classState!.dreadSpells!.wall).toBeUndefined()
  expect(endDreadWall(result.pcs!, 'p')[0].classState!.dreadSpells!.wall).toBeUndefined()
})

it('Muro precedente termina al nuovo lancio, anche se il nuovo tentativo fallisce', () => {
  const { out } = begin('dread-hungry-wall'), first = finish(out)
  const second = payAndRollDreadSpell(first.pcs!, first.pcs!, first.combat!, start('dread-hungry-wall', { id: 'new', targetIds: [], table: { hope: 2, fear: 3 } }), () => 0)
  expect(second.pcs![0].classState!.dreadSpells!.wall).toBeUndefined()
  const failed = resolveDreadSpell(second.pcs!, second.pcs!, second.combat!, 'p', resolution({ targets: [] }), () => 0)
  expect(failed.pcs![0].classState!.dreadSpells!.wall).toBeUndefined()
})

it('Dannazione paga N Stress prima dei d20 e applica la diffusione soltanto alla sconfitta', () => {
  const p = owner('dread-damnation'), c = fight(); c.adversaries[0].hpMarked = 7
  const out = payAndRollDreadSpell([p], [p], c, start('dread-damnation'), () => 0)
  const rng = vi.fn(() => { throw new Error('Nessun dado prima dei controlli') })
  expect(finish(out, { spend: 7 }, rng).problem).toContain('Stress')
  expect(rng).not.toHaveBeenCalled()
  const result = finish(out, { spend: 2, damageDice: [20, 20], splashIds: ['b'], splashConfirmed: true })
  expect(result.pcs![0].stressMarked).toBe(2)
  expect(result.combat!.adversaries[0].defeated).toBe(true)
  expect(result.combat!.adversaries[1].stressMarked).toBe(1)
})

it('risultati obsoleti e dati pagati malformati non producono nuovi dadi o conseguenze', () => {
  const { out } = begin('dread-withering-bolt'), rng = vi.fn(() => { throw new Error('RNG vietato') })
  const pcs = structuredClone(out.pcs!); pcs[0].notes += 'cambiato'
  expect(resolveDreadSpell(pcs, pcs, out.combat!, 'p', resolution(), rng).problem).toContain('cambiati')
  expect(rng).not.toHaveBeenCalled()
  const state = structuredClone(out.pcs![0].classState!.dreadSpells!)
  state.pending!.roll!.total += 1
  expect(safeDreadSpellState(state)).toBeUndefined()
  expect(state.pending!.roll!.total).toBe(out.pcs![0].classState!.dreadSpells!.pending!.roll!.total + 1)
})

const extraCard = (key: CatalogKey, id = key): PcDomainCard => {
  const meta = DREAD_ADVANCED_CARDS[key]
  return { id, card: { id, name: meta.name, level: meta.level, type: meta.type, domain: 'Dread', recallCost: meta.recall, text: 'Testo inventato per il controllo delle regole.', source: 'import' }, inLoadout: true, exhausted: false, tokens: 0, mechanic: key }
}
it('un critico della Reazione Castigo non massimizza dadi di danno come un tiro attacco', () => {
  const p = owner('dread-horrid-retribution'), ally = { ...p, id: 'ally' }
  const out = payAndRollDreadSpell([p, ally], [p, ally], fight(), start('dread-horrid-retribution', { allyId: 'ally', allyDamageConfirmed: true, visibleConfirmed: true, table: { hope: 4, fear: 4 } }), () => 0)
  const result = finish(out, { damageDice: [1, 1] })
  expect(result.hits![0].effectiveDamage).toBe(2)
  expect(result.combat!.adversaries[0].hpMarked).toBe(1)
})

it('Evocare usa il Tratto effettivo e non la Competenza per il numero dei d8', () => {
  const { out } = begin('dread-summon-horror', {}, { proficiency: 5 })
  const result = finish(out, { damageDice: [2, 3], targets: [{ id: 'a', resistance: 'none', reactionPassed: true }] })
  expect(result.hits![0].effectiveDamage).toBe(6)
})

it('Avatar paga prima del tiro e aggiunge d6 al danno e al massimo di un vero attacco critico', () => {
  const p = owner('dread-withering-bolt')
  p.domainCards.push(extraCard('dread-dread-avatar'))
  p.effects = [{ id: 'dread:states:active:dread-dread-avatar:p', cardId: 'dread-dread-avatar', name: 'Avatar', source: 'Carta dominio', conditions: [], expires: 'manual' }]
  const out = payAndRollDreadSpell([p], [p], fight(), start('dread-withering-bolt', { table: { hope: 4, fear: 4 } }), () => 0, undefined, 2)
  expect(out.pcs![0].hope).toBe(4)
  const result = resolveDreadSpell(out.pcs!, out.pcs!, out.combat!, 'p', resolution({ damageDice: [1, 1], avatarDice: [1, 1] }), () => 0, undefined, 2)
  expect(result.hits![0].effectiveDamage).toBe(29)
  expect(result.pcs![0].hope).toBe(5)
})

it('Avatar termina senza Speranza e i costi delle Esperienze sono convalidati insieme prima del RNG', () => {
  const p = owner('dread-withering-bolt', { hope: 1, experiences: [{ name: 'Esperienza inventata', bonus: 2 }] })
  p.domainCards.push(extraCard('dread-dread-avatar'))
  p.effects = [{ id: 'dread:states:active:dread-dread-avatar:p', name: 'Avatar', source: 'Carta dominio', conditions: [], expires: 'manual' }]
  const rng = vi.fn(() => { throw new Error('Nessun dado') })
  expect(payAndRollDreadSpell([p], [p], fight(), start('dread-withering-bolt', { experiences: [0] }), rng).problem).toContain('Speranza')
  expect(rng).not.toHaveBeenCalled()
  expect(p.hope).toBe(1)
  const zero = { ...p, hope: 0, experiences: [] }
  const ended = payAndRollDreadSpell([zero], [zero], fight(), start('dread-withering-bolt'), () => 0)
  expect(ended.pcs![0].effects!.some((effect) => effect.id.startsWith('dread:states:active:dread-dread-avatar:'))).toBe(false)
})

it('Padronanza applica bonus e soppressione prima dei premi e somma lo Stress successivo', () => {
  const p = owner('dread-withering-bolt')
  p.domainCards.push(extraCard('dread-dread-mastery'), extraCard('dread-liminal-veil'), extraCard('dread-hungry-wall'))
  const out = payAndRollDreadSpell([p], [p], fight(), start('dread-withering-bolt', { useMasteryBonus: true, table: { hope: 2, fear: 3 } }), () => 0, undefined, 3)
  expect(out.pcs![0].classState!.dreadSpells!.pending!.roll!.total).toBe(10)
  const result = finish(out, { damageDice: [1, 1], suppressFear: true })
  expect(result.pcs![0].stressMarked).toBe(2)
  expect(result.fearDelta).toBe(0)
  expect(result.pcs![0].resources!.find((r) => r.id.includes('use:dread-dread-mastery'))!.current).toBe(0)
})

it('Invocare raddoppia soltanto il danno sul bersaglio con Stress pieno prima della resistenza', () => {
  const p = owner('dread-withering-bolt'); p.domainCards.push(extraCard('dread-invoke-torment'))
  const c = fight(); c.adversaries[0].stressMarked = c.adversaries[0].template.stress
  const out = payAndRollDreadSpell([p], [p], c, start('dread-withering-bolt'), () => 0)
  const result = finish(out, { damageDice: [3, 3], targets: [{ id: 'a', resistance: 'resistant' }] })
  expect(result.hits![0].effectiveDamage).toBe(7)
})

it('chiusura manuale esplicita preserva costi e scheda mutata anche senza scontro, senza premi o danni', () => {
  const { out } = begin('dread-essence-drain')
  const pcs = structuredClone(out.pcs!); pcs[0].notes += 'modifica esterna'; pcs[0].dead = true; pcs[0].domainCards = []
  const before = structuredClone(pcs[0]), rng = vi.fn(() => { throw new Error('Nessun dado') })
  const result = resolveDreadSpell(pcs, [], null, 'p', resolution({ manual: true }), rng)
  expect(result.problem).toBeUndefined()
  expect(result.pcs![0].classState!.dreadSpells!.pending).toBeUndefined()
  expect({ ...result.pcs![0], classState: before.classState }).toEqual(before)
  expect(result.combat).toBeUndefined()
  expect(result.fearDelta).toBeUndefined()
  expect(result.lastRoll).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('la copia conserva i dadi pagati, rimappa carte e lascia obbligatoria la conferma manuale del nuovo proprietario', () => {
  const { out } = begin('dread-withering-bolt')
  const original = out.pcs![0].classState!.dreadSpells!
  const copied = copyDreadSpellState(original, new Map([['card', 'new-card']]))!
  expect(copied.pending!.cardId).toBe('new-card')
  expect(copied.pending!.roll).toEqual(original.pending!.roll)
  expect(copied.pending!.paidSignature).toBe(original.pending!.paidSignature)
  expect(original.pending!.cardId).toBe('card')
})

it('array sparsi e resistenze malformate sono rifiutati prima di qualsiasi dado', () => {
  const p = owner('dread-withering-bolt'), c = fight(), rng = vi.fn(() => { throw new Error('RNG vietato') })
  expect(payAndRollDreadSpell([p], [p], c, start('dread-withering-bolt', { targetIds: Array(1) }), rng).problem).toBeTruthy()
  const { out } = begin('dread-withering-bolt')
  expect(finish(out, { damageDice: Array(2) }, rng).problem).toBeTruthy()
  expect(finish(out, { targets: Array(1) }, rng).problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
})
