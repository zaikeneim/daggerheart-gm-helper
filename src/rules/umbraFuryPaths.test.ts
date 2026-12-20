// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import type { Campaign, Combat, CustomClass, PC, PcDomainCard } from '../types.ts'
import { newPc, useStore } from '../store/useStore.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { resolveAttackMoment, type AttackMomentContext } from './attackMoments.ts'
import { resolveDreadChains } from './dreadChains.ts'
import { applyHomebrewPower } from './homebrew.ts'
import { applyHfMark } from './hopeFearMarks.ts'
import { resolveEnduranceTravel } from './journeyEndurance.ts'
import { rollD20, rollDamage, rollDuality } from './dice.ts'
import { combinedDamage, prepareCooperation, settleCooperation, type CooperationRequest } from './cooperation.ts'

const campaign = (umbra = true): Campaign => ({ ...emptyCampaign(), frame: { id: umbra ? 'imp-frame-l-era-di-umbra' : 'other', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const wolf = (scars = 3, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Lupo inventato', coreRules: 'manual', classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'mastery', scars, hope: 5, stressMarked: 5, stressMax: 6, hf: { transformation: 'werewolf', wolfForm: true }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), hp: 6 }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, defeated: false, acted: false, notes: '' }] })
const card = (active = true): PcDomainCard => ({ id: 'chains', card: { id: 'invented', name: 'Catene della Sofferenza', domain: 'Dread', level: 4, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione inventata.' }, inLoadout: active, exhausted: false, tokens: 0, mechanic: 'dread-chains' })
const custom: CustomClass = { id: 'custom-test', name: 'Classe inventata', origin: '', domains: ['Sage', 'Blade'], evasion: 10, hp: 6, hopeFeature: { name: '', text: '' }, features: [{ id: 'f', name: 'Potere inventato', text: '', costs: { stress: 1 } }], subclasses: [], notes: '' }
type Path = (scars: number, c: Campaign, rng: () => number) => { problem?: string; text?: string }
const paths: Record<string, Path> = {
  difesa: (scars, c, rng) => {
    const p = wolf(scars, { subclass: 'Potere Elementale' }), combat = fight()
    const context: AttackDefenseContext = { id: 'hit', combatId: 'c', enemyId: 'a', targets: [{ id: 'p', name: p.name, evasion: 10, hit: true }], roll: rollD20({ modifier: 10, advantage: 0 }, () => 0), damageExpr: 'd6', damageInst: combat.adversaries[0], advantage: 0, attackSides: 20, meleeTargets: ['p'], appliedIds: [] }
    const r = resolveAttackDefense([p], combat, context, { ownerId: 'p', kind: 'nature-shield', confirmed: true }, rng, c)
    return { problem: r.problem, text: r.note }
  },
  momento: (scars, c, rng) => {
    const p = wolf(scars), context: AttackMomentContext = { id: 'hit', ownerId: 'p', combatId: 'c', roll: rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 8, fear: 3 } }), damage: rollDamage('d6', false, () => 0)!, magic: true, weaponDice: 1, targetId: 'a', used: [] }
    const r = resolveAttackMoment([p], fight(), context, { kind: 'primal-double', confirmed: true, hitConfirmed: true, indices: [0], primaryId: 'a' }, rng, [p], c)
    return { problem: r.problem, text: r.note }
  },
  catene: (scars, c, rng) => {
    const p = wolf(scars, { stressMarked: 4, domainCards: [card()] })
    const r = resolveDreadChains([p], fight(), { ownerId: 'p', cardId: 'chains', enemyId: 'a', closeConfirmed: true, eventId: 'hit' }, rng, c)
    return { problem: r.problem, text: r.note }
  },
  homebrew: (scars, c, rng) => {
    const r = applyHomebrewPower(wolf(scars, { classId: custom.id }), [custom], 'hb:custom-test:f', true, rng, c)
    return { problem: r.problem, text: r.note }
  },
  marchio: (scars, c, rng) => {
    const r = applyHfMark([wolf(scars, { classId: 'assassin' })], fight(), { kind: 'markedForDeath', enemyId: 'a', ownerId: 'p', mode: 'ability', confirmed: true, weaponHitConfirmed: true }, rng, c)
    return { problem: r.problem, text: r.note }
  },
  viaggio: (scars, c, rng) => {
    const r = resolveEnduranceTravel([wolf(scars)], c, { id: 'e', name: 'Viaggio inventato', perPc: true, rule: 'endurance', value: 0, pcValues: { p: 6 }, min: 0, max: 6, note: '', sessionReset: 'none' }, { confirmed: true, dice: { p: { sides: 12 } } }, 'event', rng, c)
    return { problem: r.problem, text: r.notes?.join('; ') }
  },
}
for (const [name, run] of Object.entries(paths)) describe(name, () => {
  it('include le Cicatrici una volta', () => { const r = run(3, campaign(), () => 0); expect(r.problem).toBeUndefined(); expect(r.text).toContain('Furia Ululante: 4 danni fisici'); expect(r.text).toContain('+3 dalle Cicatrici incluso') })
  it('blocca i dati non validi prima di qualsiasi dado', () => { const rng = vi.fn(() => 0); expect(run(7, campaign(), rng).problem).toContain('Cicatrici'); expect(rng).not.toHaveBeenCalled() })
  it('conserva il danno ordinario fuori Umbra', () => { const r = run(3, campaign(false), () => 0); expect(r.problem).toBeUndefined(); expect(r.text).toContain('Furia Ululante: 1 danni fisici'); expect(r.text).not.toContain('Cicatrici') })
})

for (const kind of ['mark', 'ability', 'class', 'card'] as const) describe(`store ${kind}`, () => {
  const act = () => {
    const s = useStore.getState()
    if (kind === 'mark') s.markPc('p', 'stress', 1)
    if (kind === 'ability') s.usePcAbility('p', { name: 'Potere inventato', costs: { stress: 1 } })
    if (kind === 'class') s.actPcClass('p', { kind: 'cloak', active: true, shadowStep: true })
    if (kind === 'card') s.actPcCard('p', { kind: 'recall', cardId: 'chains' })
  }
  const setup = (scars: number) => { useStore.getState().resetAll(); useStore.setState({ pcs: [wolf(scars, { classId: 'rogue', subclass: 'Ombra Notturna', domainCards: [card(false)] })], campaign: campaign(), log: [] }) }
  it('paga una volta e registra il totale incluso', () => {
    setup(3); const rng = vi.spyOn(Math, 'random').mockReturnValue(0)
    try { act(); const s = useStore.getState(); expect(s.pcs[0].hf?.wolfForm).toBe(false); expect(s.log.map((l) => l.text).join(' ')).toContain('Furia Ululante: 4 danni fisici') } finally { rng.mockRestore() }
  })
  it('dati non validi non spendono né tirano', () => {
    setup(7); const before = structuredClone(useStore.getState().pcs), rng = vi.spyOn(Math, 'random').mockReturnValue(0)
    try { act(); expect(useStore.getState().pcs).toEqual(before); expect(rng).not.toHaveBeenCalled() } finally { rng.mockRestore() }
  })
})

const request = (mode: CooperationRequest['mode'] = 'tag'): CooperationRequest => ({ mode, difficulty: 5, confirmed: true, actors: ['p', 'q'].map((id) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 8, fear: 3 } })) })
it('Cooperazione: ogni lupo usa il proprio bonus, un solo esito per entrambi', () => {
  const pcs = [wolf(), wolf(2, { id: 'q' })], c = campaign(), rng = vi.fn(() => 0)
  const draft = prepareCooperation(pcs, request(), rng, c).draft!
  const r = settleCooperation(draft, pcs, 0, rng, {}, c)
  expect(r.problem).toBeUndefined(); expect(r.notes?.join(' ')).toContain('4 danni fisici'); expect(r.notes?.join(' ')).toContain('3 danni fisici')
  expect(r.pcs?.every((p) => !p.hf?.wolfForm)).toBe(true); expect(rng).toHaveBeenCalledTimes(2)
})
it('Cooperazione: campagna cambiata o omessa invalida la preparazione', () => {
  const pcs = [wolf(), wolf(2, { id: 'q' })], draft = prepareCooperation(pcs, request(), () => 0, campaign()).draft!, rng = vi.fn(() => 0)
  expect(settleCooperation(draft, pcs, 0, rng, {}, campaign(false)).problem).toContain('campagna')
  expect(settleCooperation(draft, pcs, 0, rng).problem).toContain('campagna'); expect(rng).not.toHaveBeenCalled()
})
it('Combinato: valida entrambi prima del primo dado, basi manuali e rilanci senza accumulo', () => {
  const owners: [PC, PC] = [wolf(), wolf(2, { id: 'q' })], rng = vi.fn(() => 0)
  expect(combinedDamage(['d6', 'd8'], false, 'phy', rng, [owners[0], wolf(7, { id: 'q' })], campaign())).toBeNull(); expect(rng).not.toHaveBeenCalled()
  for (let i = 0; i < 2; i++) expect(combinedDamage(['4', '5'], false, 'phy', rng, owners, campaign())?.total).toBe(14)
  expect(combinedDamage(['4', '5'], false, 'mag', rng, owners, campaign(false))?.total).toBe(9)
  expect(combinedDamage(['4', '5'], false, 'mag', rng, undefined, campaign())).toBeNull()
})
