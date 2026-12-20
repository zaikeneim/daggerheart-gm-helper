import { describe, expect, it } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { hasSurrounded, NO_SURROUNDED, prepareSurrounded, resolveSurroundedDamage, surroundedHits, surroundedWeapon, type SurroundedSelection } from './surrounded.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'specialization', level: 5, hpMax: 6, hpMarked: 1, hope: 4, primaryWeapon: null, secondaryWeapon: null, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b', 'd'].map((id, i) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 6, difficulty: [20, 10, 18][i], major: 5, severe: 10 }, hpMarked: 1, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })) })
const selection: SurroundedSelection = { enabled: true, primaryId: 'a', targets: ['b', 'd'], melee: true }
const prepare = (pc = hero(), combat: Combat | null = fight(), chosen = selection, applied = true, otherHope = 0) => prepareSurrounded(pc, combat, 'brawler', chosen, applied, otherHope)
const plan = () => prepare().plan!
const resolve = (combat = fight(), total = 15, amount = 12) => resolveSurroundedDamage(combat, plan(), 'attack', { total, crit: false }, amount, {}, true)

describe('Circondato: preparazione prima del tiro', () => {
  it('cattura bersagli distinti e Difficoltà senza spendere, mutare o tirare', () => {
    const pc = hero(), combat = fight(), before = structuredClone([pc, combat, selection])
    expect(prepare(pc, combat, selection, true, 2).plan).toEqual({ ownerId: 'p', combatId: 'c', primaryId: 'a', primaryDifficulty: 20, targets: [{ id: 'b', label: 'Avversario b', difficulty: 10 }, { id: 'd', label: 'Avversario d', difficulty: 18 }] })
    expect([pc, combat, selection]).toEqual(before)
    expect(prepare(pc, combat, { ...NO_SURROUNDED })).toEqual({})
  })
  it('richiede Specializzazione acquisita e non promuove la Base multiclasse con il livello', () => {
    expect(hasSurrounded(hero({ subclassStage: 'foundation', level: 10 }))).toBe(false)
    expect(hasSurrounded(hero({ classId: 'wizard', subclass: '', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } }))).toBe(false)
    expect(prepare(hero({ subclass: 'Artista Marziale' })).problem).toBeTruthy()
    expect(prepare(hero({ subclassStage: 'mastery' })).plan).toBeDefined()
  })
  it('riconosce armi fisiche o magiche in Mischia e il Colpo, escludendo altri attacchi', () => {
    const weapon: NonNullable<PC['primaryWeapon']> = { id: 'w', name: 'Arma inventata', source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'mag', burden: 1, feature: '' }
    expect(surroundedWeapon(hero({ primaryWeapon: weapon }), 'primary')).toBe(true)
    expect(surroundedWeapon(hero({ secondaryWeapon: { ...weapon, category: 'secondary' } }), 'secondary')).toBe(true)
    expect(surroundedWeapon(hero({ primaryWeapon: { ...weapon, range: 'Close' } }), 'primary')).toBe(false)
    for (const slot of ['', 'beastform', 'companion', 'spirit']) expect(surroundedWeapon(hero(), slot)).toBe(false)
  })
  it('somma il costo di ogni bersaglio agli altri costi, senza credito dai premi del tiro futuro', () => {
    for (const pc of [hero({ hope: 1 }), hero({ hope: NaN }), hero({ hope: -1 })]) expect(prepare(pc).problem).toMatch(/Speranza/)
    expect(prepare(hero({ hope: 3 }), fight(), selection, true, 2).problem).toMatch(/Speranza/)
    expect(prepare(hero({ hope: 4 }), fight(), selection, true, 2).plan).toBeDefined()
    expect(prepare(hero(), fight(), selection, false).problem).toMatch(/Applica/)
  })
  it('blocca bersagli mancanti, duplicati, sconfitti e conferme incomplete', () => {
    for (const chosen of [{ ...selection, targets: [] }, { ...selection, targets: ['b', 'b'] }, { ...selection, targets: ['a'] }, { ...selection, primaryId: 'missing' }, { ...selection, melee: false }]) expect(prepare(hero(), fight(), chosen).problem).toBeTruthy()
    for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }]) expect(prepare(hero(patch)).problem).toBeTruthy()
    const combat = fight(); combat.adversaries[1].defeated = true
    expect(prepare(hero(), combat).problem).toBeTruthy()
    expect(prepare(hero(), null).problem).toBeTruthy()
  })
})

describe('Circondato: danno unico ai soli bersagli aggiuntivi', () => {
  it('può colpire un bersaglio aggiuntivo pur mancando quello originario', () => {
    const combat = fight(), before = structuredClone(combat), result = resolve(combat)
    expect(surroundedHits(plan(), { total: 15, crit: false }).map((a) => a.id)).toEqual(['b'])
    expect(result.combat?.adversaries.map((a) => a.hpMarked)).toEqual([1, 4, 1])
    expect(result.note).toMatch(/Avversario d: mancato/)
    expect(combat).toEqual(before)
  })
  it('conserva le Difficoltà al momento del tiro e confronta ogni bersaglio separatamente', () => {
    const captured = plan(), combat = fight(); combat.adversaries[1].template.difficulty = 30
    expect(resolveSurroundedDamage(combat, captured, 'a', { total: 15, crit: false }, 12, {}, true).combat?.adversaries[1].hpMarked).toBe(4)
    expect(resolve(fight(), 1).combat?.adversaries.map((a) => a.hpMarked)).toEqual([1, 1, 1])
  })
  it('il critico colpisce tutti; applica resistenza e immunità prima delle soglie', () => {
    const out = resolveSurroundedDamage(fight(), plan(), 'a', { total: 1, crit: true }, 12, { b: 'resistant', d: 'immune' }, true)
    expect(out.combat?.adversaries.map((a) => a.hpMarked)).toEqual([1, 3, 1])
    expect(resolveSurroundedDamage(fight(), plan(), 'a', { total: 30, crit: false }, 20, {}, true, true).combat?.adversaries[1].hpMarked).toBe(5)
  })
  it('non ripete l’evento, nemmeno dopo aver ricaricato lo scontro', () => {
    const first = resolve().combat!, saved = JSON.parse(JSON.stringify(first)) as Combat
    expect(resolve(saved).problem).toMatch(/già/)
    expect(saved.resolvedEventIds).toHaveLength(1)
  })
  it('il bersaglio originario già sconfitto non riceve danni e non invalida gli altri', () => {
    const combat = fight(); combat.adversaries[0].defeated = true; combat.adversaries[0].hpMarked = 6
    expect(resolve(combat).combat?.adversaries.map((a) => a.hpMarked)).toEqual([6, 4, 1])
  })
  it('dati o resistenze invalidi bloccano tutto prima dei PF e della ricevuta', () => {
    const combat = fight(), before = structuredClone(combat)
    for (const amount of [-1, NaN, 0.5]) expect(resolve(combat, 15, amount).combat).toBeUndefined()
    expect(resolveSurroundedDamage(combat, plan(), 'a', { total: 15, crit: false }, 12, { a: 'immune' }, true).combat).toBeUndefined()
    expect(resolveSurroundedDamage(combat, plan(), 'a', { total: 15, crit: false }, 12, {}, false).combat).toBeUndefined()
    expect(combat).toEqual(before)
    combat.adversaries[2].hpMarked = NaN
    expect(resolve(combat).combat).toBeUndefined()
  })
  it('annotazioni importate malformate producono un problema prima di leggere Difficoltà e soglie', () => {
    for (const marks of [{}, [null]]) {
      const combat = fight()
      combat.adversaries[1].marks = marks as typeof combat.adversaries[1]['marks']
      expect(prepare(hero(), combat).problem).toMatch(/annotazioni/)
      expect(resolve(combat).combat).toBeUndefined()
    }
  })
})
