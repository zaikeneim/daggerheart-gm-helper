import { describe, expect, it, vi } from 'vitest'
import type { Campaign, Combat, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { pcStats } from './equipment.ts'
import { evaluateShotgunAttack, prepareShotgun, shotgunAvailable, type ShotgunTargetInput } from './shotgun.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const weapon: Weapon = { id: 'shotgun', name: 'Arma inventata', category: 'primary', tier: 1, trait: 'Strength', range: 'Very Close', damage: 'd6+2', damageType: 'phy', burden: 2, feature: '', source: 'custom' }
const hero = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, hpMax: 6, hpMarked: 1, primaryWeapon: weapon, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [10, 17].map((difficulty, i) => ({ id: `enemy${i}`, label: `Avversario ${i}`, template: { ...blankAdversary(), hp: 6, difficulty }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, defeated: false, acted: false, notes: '' })) })
const selection: ShotgunTargetInput[] = [{ kind: 'enemy', id: 'enemy0' }, { kind: 'enemy', id: 'enemy1' }, { kind: 'pc', id: 'ally' }]
const prepare = () => prepareShotgun(hero(), campaign(), 'shotgun', fight(), selection, true, [hero(), hero('ally')])

describe('Cartucce', () => {
  it('cattura tutte le creature dichiarate, alleati inclusi, senza modifiche, spese o RNG', () => {
    const pc = hero(), state = campaign(), combat = fight(), pcs = [pc, hero('ally')], before = structuredClone([pc, state, combat, pcs, selection]), rng = vi.spyOn(Math, 'random')
    try {
      const result = prepareShotgun(pc, state, 'shotgun', combat, selection, true, pcs)
      expect(result.plan).toMatchObject({ ownerId: 'p', combatId: 'c', weaponId: 'shotgun', targets: [{ kind: 'enemy', id: 'enemy0', difficulty: 10 }, { kind: 'enemy', id: 'enemy1', difficulty: 17 }, { kind: 'pc', id: 'ally', difficulty: pcStats(pcs[1]).evasion }] })
      expect([pc, state, combat, pcs, selection]).toEqual(before)
      expect(rng).not.toHaveBeenCalled()
    } finally { rng.mockRestore() }
  })

  it('un solo risultato può colpire alcuni bersagli e mancarne altri; il critico li colpisce tutti', () => {
    const plan = prepare().plan!, normal = evaluateShotgunAttack(plan, { total: 12, crit: false })
    expect(normal.targets?.slice(0, 2).map((target) => target.hit)).toEqual([true, false])
    expect(evaluateShotgunAttack(plan, { total: 2, crit: true }).targets?.every((target) => target.hit)).toBe(true)
    expect(evaluateShotgunAttack(plan, { total: 10, crit: false }).targets?.[0].hit).toBe(true)
  })

  it('usa Difficoltà effettiva e Elusione con gli effetti correnti, senza cambiare le statistiche base', () => {
    const combat = fight(), ally = hero('ally', { effects: [{ id: 'cover', name: 'Riparo inventato', source: 'Test', expires: 'scene', conditions: [], modifiers: { evasion: 3 } }] })
    combat.adversaries[1].effects = [{ id: 'distracted', name: 'Distrazione inventata', source: 'Test', conditions: [], distracted: true }]
    const plan = prepareShotgun(hero(), campaign(), 'shotgun', combat, selection, true, [ally]).plan!
    expect(plan.targets[1].difficulty).toBe(15)
    expect(plan.targets[2].difficulty).toBe(pcStats(hero('ally')).evasion + 3)
    expect(combat.adversaries[1].template.difficulty).toBe(17)
  })

  it('la conferma comprende fronte, distanza Prossima e inclusione di tutti gli alleati', () => {
    for (const confirmation of [false, 1, 'yes', undefined]) expect(prepareShotgun(hero(), campaign(), 'shotgun', fight(), selection, confirmation as boolean, [hero('ally')]).problem).toContain('alleati')
  })

  it('non riconosce il tratto dai nomi o dal testo e non funziona in altri modelli', () => {
    expect(prepareShotgun(hero('p', { primaryWeapon: { ...weapon, name: 'Fucile a Pompa', feature: 'Cartucce' } }), emptyCampaign(), 'shotgun', fight(), [{ kind: 'enemy', id: 'enemy0' }], true).problem).toContain('Colosso')
    expect(shotgunAvailable(campaign())).toBe(true)
    expect(prepare().problem).toBeUndefined()
  })

  it('esige primaria2mani equipaggiata con ID unico e tiratore disponibile', () => {
    for (const patch of [{ primaryWeapon: null }, { primaryWeapon: { ...weapon, category: 'secondary' as const } }, { primaryWeapon: { ...weapon, burden: 1 as const } }, { secondaryWeapon: { ...weapon, category: 'secondary' as const } }, { inventoryWeapons: [weapon] }, { dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMarked: NaN }]) expect(prepareShotgun(hero('p', patch), campaign(), 'shotgun', fight(), [{ kind: 'enemy', id: 'enemy0' }], true).problem).toBeDefined()
  })

  it('non esclude un alleato incosciente ancora vivo dall’area', () => {
    const ally = hero('ally', { unconscious: true, hpMarked: 6 })
    expect(prepareShotgun(hero(), campaign(), 'shotgun', fight(), [{ kind: 'pc', id: 'ally' }], true, [ally]).plan?.targets[0].id).toBe('ally')
  })

  it('bersagli sparsi, duplicati, inesistenti, sconfitti e il tiratore sono rifiutati prima del tiro', () => {
    const combat = fight()
    for (const chosen of [[], new Array<ShotgunTargetInput>(1), [selection[0], selection[0]], [{ kind: 'enemy', id: 'missing' }], [{ kind: 'pc', id: 'missing' }], [{ kind: 'pc', id: 'p' }]]) expect(prepareShotgun(hero(), campaign(), 'shotgun', combat, chosen as ShotgunTargetInput[], true, [hero()]).problem).toBeDefined()
    combat.adversaries[0].defeated = true
    expect(prepareShotgun(hero(), campaign(), 'shotgun', combat, [selection[0]], true).problem).toBeDefined()
  })

  it('le namespace distinguono PG e nemico con lo stesso ID senza raddoppiare lo stesso bersaglio', () => {
    const pc = hero('enemy0'), chosen: ShotgunTargetInput[] = [{ kind: 'pc', id: 'enemy0' }, { kind: 'enemy', id: 'enemy0' }]
    expect(prepareShotgun(hero(), campaign(), 'shotgun', fight(), chosen, true, [pc]).plan?.targets).toHaveLength(2)
    expect(prepareShotgun(hero(), campaign(), 'shotgun', fight(), chosen, true, [pc, pc]).problem).toBeDefined()
  })

  it('un PG fuori dall’avventura attiva non entra nella selezione di Cartucce', () => {
    const state: Campaign = { ...campaign(), adventures: [{ adventureId: 'adventure', title: 'Inventata', status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: true, pcIds: ['p'] }] }
    expect(prepareShotgun(hero(), state, 'shotgun', fight(), [{ kind: 'pc', id: 'ally' }], true, [hero(), hero('ally')]).problem).toContain('gruppo attivo')
  })

  it('risultati e piani corrotti non producono elenchi di colpiti', () => {
    const plan = prepare().plan!
    expect(evaluateShotgunAttack(plan, { total: NaN, crit: false }).problem).toBeDefined()
    expect(evaluateShotgunAttack(plan, { total: 12, crit: 'yes' as unknown as boolean }).problem).toBeDefined()
    expect(evaluateShotgunAttack({ ...plan, targets: new Array(1) }, { total: 12, crit: false }).problem).toBeDefined()
    expect(evaluateShotgunAttack({ ...plan, targets: [plan.targets[0], plan.targets[0]] }, { total: 12, crit: false }).problem).toBeDefined()
  })
})
