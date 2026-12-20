import { describe, expect, it, vi } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor } from './cooperation.ts'
import { initializeSixShots, sixShotsResourceId } from './sixShots.ts'

const campaign = () => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' as const } })
const pc = (id: string, ammo = 6): PC => {
  const p: PC = { ...newPc(), id, name: id, classId: 'wizard', subclass: '', hope: 6, primaryWeapon: { id: `w${id}`, name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Far', damage: 'd8+1', damageType: 'phy', burden: 1, feature: '' } }
  return initializeSixShots(p, campaign(), p.primaryWeapon!.id, ammo).pc!
}
const actor = (id: string, armed = true): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, sixShotsWeaponId: armed ? `w${id}` : undefined, table: { hope: 8, fear: 2 } })
const ammo = (p: PC) => p.resources!.find((r) => r.id === sixShotsResourceId(`w${p.id}`))!.current

describe('Sei Colpi nei tiri cooperativi', () => {
  it('il Combinato prepara una Munizione per ogni attaccante e le pubblica soltanto alla conferma', () => {
    const pcs = [pc('p'), pc('q')], before = structuredClone(pcs), c = campaign()
    const result = prepareCooperation(pcs, { mode: 'tag', actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, undefined, c)
    expect(result.draft?.pcs.map(ammo)).toEqual([5, 5]); expect(pcs).toEqual(before)
    const settled = settleCooperation(result.draft!, pcs, 1, undefined, {}, c)
    expect(settled.pcs?.map(ammo)).toEqual([5, 5]); expect(result.draft?.costs.filter((s) => s.includes('Munizione'))).toHaveLength(2)
  })
  it('un partner scarico blocca tutti prima del primo dado o costo', () => {
    const pcs = [pc('p'), pc('q', 0)], before = structuredClone(pcs), rng = vi.fn()
    expect(prepareCooperation(pcs, { mode: 'tag', actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, rng, campaign()).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
  })
  it('Aiuto e Gruppo spendono soltanto per l’attacco esplicito del leader', () => {
    for (const mode of ['help', 'group'] as const) {
      const pcs = [pc('p'), pc('q')], helper = { ...actor('q', false), helpValue: 3 }
      const result = prepareCooperation(pcs, { mode, actors: [actor('p'), helper], difficulty: 10, confirmed: true }, undefined, campaign())
      expect(result.draft?.pcs.map(ammo)).toEqual([5, 6])
      expect(prepareCooperation(pcs, { mode, actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, undefined, campaign()).draft).toBeUndefined()
    }
  })
  it('nessuna dichiarazione non consuma Munizioni; un legame rimosso invalida la dichiarazione', () => {
    const pcs = [pc('p'), pc('q')]
    expect(prepareCooperation(pcs, { mode: 'tag', actors: [actor('p', false), actor('q', false)], difficulty: 10, confirmed: true }, undefined, campaign()).draft?.pcs.map(ammo)).toEqual([6, 6])
    expect(prepareCooperation([{ ...pcs[0], resources: [] }, pcs[1]], { mode: 'tag', actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, undefined, campaign()).draft).toBeUndefined()
  })
  it('modificare le Munizioni dopo la preparazione blocca il pagamento della bozza', () => {
    const pcs = [pc('p'), pc('q')], c = campaign(), draft = prepareCooperation(pcs, { mode: 'tag', actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, undefined, c).draft!
    const changed = pcs.map((p) => ({ ...p, resources: p.resources!.map((r) => ({ ...r, current: 4 })) }))
    expect(settleCooperation(draft, changed, 0, undefined, {}, c).pcs).toBeUndefined()
  })
})
