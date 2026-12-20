import { expect, it, vi } from 'vitest'
import type { PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { pcStats } from './equipment.ts'
import { fightEuphoriaDamage, hasFightEuphoria } from './fightEuphoria.ts'

const weapon = (patch: Partial<Weapon> = {}): Weapon => ({ id: 'invented-weapon', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 1, feature: '', ...patch })
const owner = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Juggernaut inventato', coreRules: 'manual', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', level: 8, proficiency: 3, primaryWeapon: weapon(), secondaryWeapon: null, ...patch })

it('accesso richiede la Maestria del Juggernaut primario, non il solo livello', () => {
  expect(hasFightEuphoria(owner())).toBe(true)
  expect(hasFightEuphoria(owner({ level: 10, subclassStage: 'foundation' }))).toBe(false)
  expect(hasFightEuphoria(owner({ subclassStage: 'specialization' }))).toBe(false)
  expect(hasFightEuphoria(owner({ subclass: 'Altro percorso inventato' }))).toBe(false)
  expect(hasFightEuphoria(null)).toBe(false); expect(hasFightEuphoria(undefined)).toBe(false)
})

it('una multiclasse Juggernaut resta Base anche quando la classe primaria ha Maestria', () => {
  expect(hasFightEuphoria(owner({ classId: 'guardian', subclass: 'Valoroso', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } }))).toBe(false)
  expect(hasFightEuphoria(owner({ multiclass: { classId: 'guardian', subclass: 'Valoroso', spellcastTrait: '' } }))).toBe(true)
})

it('l’arma primaria da Mischia riceve un dado di Competenza aggiuntivo nella sola base', () => {
  const pc = owner()
  expect(fightEuphoriaDamage(pc, 'primary', pcStats(pc), true, true)).toEqual({ damage: '4d8+2', weaponDice: 4 })
})

it('l’arma secondaria viene risolta con i propri dadi e bonus fissi', () => {
  const pc = owner({ primaryWeapon: weapon({ range: 'Far' }), secondaryWeapon: weapon({ id: 'secondary', category: 'secondary', damage: 'd6+1' }) })
  expect(fightEuphoriaDamage(pc, 'primary', pcStats(pc), true, true)).toBeUndefined()
  expect(fightEuphoriaDamage(pc, 'secondary', pcStats(pc), true, true)).toEqual({ damage: '4d6+1', weaponDice: 4 })
})

it('un’arma magica da Mischia qualifica senza imporre danni fisici', () => {
  const pc = owner({ spellcastTrait: 'presence', primaryWeapon: weapon({ damage: 'd10+3', damageType: 'mag', trait: 'Spellcast' }) })
  expect(fightEuphoriaDamage(pc, 'primary', pcStats(pc), true, true)).toEqual({ damage: '4d10+3', weaponDice: 4 })
})

it('portate diverse da Mischia e slot di magie, forme, compagni o cannoni non qualificano', () => {
  for (const range of ['Very Close', 'Close', 'Far', 'Very Far']) {
    const pc = owner({ primaryWeapon: weapon({ range }) })
    expect(fightEuphoriaDamage(pc, 'primary', pcStats(pc), true, true)).toBeUndefined()
  }
  const pc = owner()
  for (const slot of ['', 'spell', 'beastform', 'companion', 'companionCommand', 'spirit', 'invented']) expect(fightEuphoriaDamage(pc, slot, pcStats(pc), true, true)).toBeUndefined()
})

it('Colpo del Lottatore aumenta entrambi i gruppi di dadi e li conta entrambi come base arma', () => {
  const pc = owner({ primaryWeapon: null })
  expect(fightEuphoriaDamage(pc, 'brawler', pcStats(pc), true, true)).toEqual({ damage: '4d8+4d6', weaponDice: 8 })
  const equipped = owner()
  expect(fightEuphoriaDamage(equipped, 'brawler', pcStats(equipped), true, true)).toBeUndefined()
  const secondary = owner({ primaryWeapon: null, secondaryWeapon: weapon({ category: 'secondary' }) })
  expect(fightEuphoriaDamage(secondary, 'brawler', pcStats(secondary), true, true)).toBeUndefined()
})

it('i bonus fissi effettivi restano applicati una volta e non vengono moltiplicati', () => {
  const pc = owner(), stats = { ...pcStats(pc), damageBonus: 3 }
  expect(fightEuphoriaDamage(pc, 'primary', stats, true, true)).toEqual({ damage: '4d8+5', weaponDice: 4 })
  const unarmed = owner({ primaryWeapon: null })
  expect(fightEuphoriaDamage(unarmed, 'brawler', { ...pcStats(unarmed), damageBonus: 3 }, true, true)).toEqual({ damage: '4d8+4d6', weaponDice: 8 })
})

it('usa la Competenza effettiva catturata dal chiamante senza applicare un tetto a sei', () => {
  const pc = owner(), stats = pcStats(pc)
  expect(fightEuphoriaDamage(pc, 'primary', { ...stats, proficiency: 5 }, true, true)).toEqual({ damage: '6d8+2', weaponDice: 6 })
  expect(fightEuphoriaDamage(pc, 'primary', { ...stats, proficiency: 6 }, true, true)).toEqual({ damage: '7d8+2', weaponDice: 7 })
  expect(pc.proficiency).toBe(3)
})

it('anteprima, tiro non critico o privilegio assente non producono un potenziamento', () => {
  const pc = owner(), stats = pcStats(pc)
  expect(fightEuphoriaDamage(pc, 'primary', stats, false, true)).toBeUndefined()
  expect(fightEuphoriaDamage(pc, 'primary', stats, true, false)).toBeUndefined()
  expect(fightEuphoriaDamage(owner({ subclassStage: 'foundation' }), 'primary', stats, true, true)).toBeUndefined()
  expect(fightEuphoriaDamage(null, 'primary', stats, true, true)).toBeUndefined()
  expect(fightEuphoriaDamage(undefined, 'primary', stats, true, true)).toBeUndefined()
  expect(fightEuphoriaDamage(owner({ primaryWeapon: null }), 'primary', stats, true, true)).toBeUndefined()
})

it('Competenza non positiva, frazionaria o non finita non viene trasformata in dadi', () => {
  const pc = owner(), stats = pcStats(pc)
  for (const proficiency of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) expect(fightEuphoriaDamage(pc, 'primary', { ...stats, proficiency }, true, true)).toBeUndefined()
})

it('il calcolo è ripetibile, non tira dadi e conserva PG, statistiche, risorse e Competenza', () => {
  const pc = owner({ hope: 2, stressMarked: 3, resources: [{ id: 'independent', name: 'Risorsa inventata', source: 'GM', max: 2, current: 1, refresh: 'manual' }] }), stats = pcStats(pc), before = structuredClone({ pc, stats })
  const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Nessun RNG previsto') })
  try {
    const first = fightEuphoriaDamage(pc, 'primary', stats, true, true)
    expect(fightEuphoriaDamage(pc, 'primary', stats, true, true)).toEqual(first)
    expect({ pc, stats }).toEqual(before)
    expect(random).not.toHaveBeenCalled()
  } finally { random.mockRestore() }
})
