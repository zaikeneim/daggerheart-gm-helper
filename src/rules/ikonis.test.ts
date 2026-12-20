import { describe, expect, it } from 'vitest'
import type { PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { rollDamage } from './dice.ts'
import { buildSheetFile, readSheetFile } from './pcSheet.ts'
import { fightEuphoriaDamage } from './fightEuphoria.ts'

const weapon: Weapon & { boundDamage: boolean } = { id: 'ikonis-test', name: 'Ikonis inventato', category: 'primary', tier: 2, trait: 'Strength', range: 'Melee', damage: 'd8+2', damageType: 'phy', burden: 2, feature: '', source: 'custom', boundDamage: true }
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), level: 5, proficiency: 3, coreRules: 'manual', classId: 'wizard', primaryWeapon: weapon, ...patch })

describe('Vincolato esplicito sull’Ikonis', () => {
  it('aggiunge il livello una sola volta dopo la Competenza', () => {
    const p = pc()
    for (let i = 0; i < 2; i++) expect(weaponAttack(p, weapon).damage).toBe('3d8+7')
    expect(p.primaryWeapon?.damage).toBe('d8+2')
  })
  it('resta fisso nel critico e segue il livello attuale', () => {
    const expression = weaponAttack(pc({ level: 6 }), weapon).damage
    expect(rollDamage(expression, true, () => 0)?.total).toBe(35)
  })
  it('si somma al Guerriero fisico ma vale anche sul danno tecnologico', () => {
    const p = pc({ coreRules: 'automatic', classId: 'warrior' })
    expect(weaponAttack(p, weapon).damage).toBe('3d8+12')
    expect(weaponAttack(p, { ...weapon, damageType: 'mag' }).damage).toBe('3d8+7')
  })
  it('preserva vecchi bonus manuali e non interpreta il nome o il testo', () => {
    expect(weaponAttack(pc(), { ...weapon, boundDamage: false, feature: 'Vincolato', damage: 'd8+7' }).damage).toBe('3d8+7')
  })
  it('rifiuta il bonus su armi secondarie o a una mano e non usa valori truthy importati', () => {
    for (const patch of [{ category: 'secondary' as const }, { burden: 1 as const }]) {
      const result = weaponAttack(pc(), { ...weapon, ...patch })
      expect(result.damage).toBe('3d8+2'); expect(result.warnings).toContain('Vincolato richiede un Ikonis primario a due mani')
    }
    expect(weaponAttack(pc(), { ...weapon, boundDamage: 'true' as unknown as boolean }).damage).toBe('3d8+2')
  })
  it('Ebrezza aumenta solo i dadi e conserva Vincolato una volta', () => {
    const p = pc({ classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery' })
    expect(fightEuphoriaDamage(p, 'primary', pcStats(p), true, true)).toEqual({ damage: '4d8+7', weaponDice: 4 })
  })
  for (const mode of ['complete', 'shareable'] as const) it(`esportazione ${mode} conserva scelta e base, senza esporre note private`, () => {
    const original = pc({ notes: 'SEGRETO_INVENTATO', primaryWeapon: { ...weapon, source: 'import', feature: 'TESTO_IMPORTATO' } })
    const file = buildSheetFile([original], { mode, clean: false, includeNotes: false })
    const result = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
    expect(result.primaryWeapon).toMatchObject({ damage: 'd8+2', boundDamage: true })
    expect(weaponAttack(result, result.primaryWeapon!).damage).toBe('3d8+7')
    if (mode === 'shareable') { expect(JSON.stringify(file)).not.toContain('TESTO_IMPORTATO'); expect(JSON.stringify(file)).not.toContain('SEGRETO_INVENTATO') }
  })
})
