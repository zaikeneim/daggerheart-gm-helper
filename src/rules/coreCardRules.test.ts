import { describe, expect, it } from 'vitest'
import type { PC, PcDomainCard, PcEffect, TraitKey } from '../types.ts'
import { acquireProfessionSecrets, activeCoreCard, CORE_CARD_MANUAL, CORE_CARDS, coreCardPassives, coreMasteryActive, isCoreCard, PROFESSION_SECRETS_RECEIPT, type CoreCardKey, type ProfessionSecretSelection } from './coreCardRules.ts'

const traits = (patch: Partial<Record<TraitKey, number>> = {}): Record<TraitKey, number> => ({ agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0, ...patch })
const card = (key: CoreCardKey, id: string = key, name: string = CORE_CARDS[key].names[0]): PcDomainCard => ({ id, card: { id: `raw-${id}`, name, domain: CORE_CARDS[key].domain, level: CORE_CARDS[key].level, type: CORE_CARDS[key].type, recallCost: 0, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 })
const hero = (patch: Partial<PC> = {}): PC => ({ id: 'p', name: 'Inventato', pronouns: '', player: '', classId: 'warrior', subclass: '', coreRules: 'automatic', ancestry: '', community: '', level: 8, traits: traits(), spellcastTrait: '', evasionBonus: 0, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, hope: 2, scars: 0, armor: null, armorMarked: 0, proficiency: 4, primaryWeapon: null, secondaryWeapon: null, inventoryWeapons: [], items: [], gold: { handfuls: 0, bags: 0, chests: 0 }, domainCards: [], multiclassDomain: '', experiences: [{ name: 'Esploratore', bonus: 2 }, { name: 'Diplomatico', bonus: 3 }, { name: 'Fabbro', bonus: 2 }], conditions: [], hooks: '', notes: '', spotlight: 0, unconscious: false, dead: false, ...patch })
const armor: NonNullable<PC['armor']> = { id: 'a', name: 'Armatura inventata', baseScore: 3, baseMajor: 5, baseSevere: 10, tier: 1, feature: '', source: 'custom' }

describe('identità delle carte core', () => {
  it('accetta esclusivamente le identità IT/EN e i metadati verificati, senza interpretare il testo', () => {
    for (const key of Object.keys(CORE_CARDS) as CoreCardKey[]) for (const name of CORE_CARDS[key].names) {
      const known = card(key, key, name).card
      expect(isCoreCard(known, key), `${key}: ${name}`).toBe(true)
      expect(isCoreCard({ ...known, name: `Copia di ${name}`, text: name }, key)).toBe(false)
      expect(isCoreCard({ ...known, level: known.level + 1 }, key)).toBe(false)
      expect(isCoreCard({ ...known, domain: 'Dread' }, key)).toBe(false)
      expect(isCoreCard({ ...known, type: known.type === 'Spell' ? 'Ability' : 'Spell' }, key)).toBe(false)
    }
    for (const value of [null, undefined, [], 'Famigerato', {}]) expect(isCoreCard(value, 'infamous')).toBe(false)
    expect(isCoreCard(card('infamous').card, 'constructor' as CoreCardKey)).toBe(false)
  })
  it('riconosce domini italiani, accenti, apostrofi tipografici e trattini delle Padronanze', () => {
    expect(isCoreCard({ ...card('invisibility').card, domain: 'Grazia', name: '  INVISIBILITÀ  ' }, 'invisibility')).toBe(true)
    expect(isCoreCard({ ...card('arcanaTouched').card, domain: 'Arcano', name: 'Padronanza dell’Arcano' }, 'arcanaTouched')).toBe(true)
    expect(isCoreCard({ ...card('boneTouched').card, name: 'BONE‑TOUCHED' }, 'boneTouched')).toBe(true)
  })
  it('la dotazione è indipendente dal modo automatico e dagli usi della singola opzione', () => {
    const d = { ...card('infamous'), exhausted: true, usage: { max: 1, used: 1, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }
    expect(activeCoreCard(hero({ coreRules: 'manual', domainCards: [d] }), 'infamous')).toBe(d)
    expect(activeCoreCard(hero({ domainCards: [{ ...d, inLoadout: false }] }), 'infamous')).toBeUndefined()
    expect(activeCoreCard(hero({ domainCards: [{ ...d, permanentVault: true }] }), 'infamous')).toBeUndefined()
  })
  it('le Padronanze richiedono la propria carta e quattro carte del dominio in dotazione', () => {
    const mastery = card('codexTouched'), others = ['a', 'b', 'c'].map((id) => ({ ...card('bookOfExota', id), card: { ...card('bookOfExota', id).card, domain: 'Codice' } }))
    const pc = hero({ coreRules: 'manual', domainCards: [mastery, ...others] })
    expect(coreMasteryActive(pc, 'Codex')).toBe(true); expect(coreMasteryActive(pc, 'Codice')).toBe(true)
    for (const domain of ['Bone', 'Terrore', 'constructor']) expect(coreMasteryActive(pc, domain)).toBe(false)
    for (const domainCards of [others, [mastery, ...others.slice(1)], [{ ...mastery, inLoadout: false }, ...others], [{ ...mastery, permanentVault: true }, ...others], [mastery, others[0], others[0], others[0]]]) expect(coreMasteryActive({ domainCards }, 'Codex')).toBe(false)
    expect(coreMasteryActive({ domainCards: [{ ...mastery, exhausted: true }, ...others] }, 'Codex')).toBe(true)
  })
})

describe('passivi core derivati', () => {
  it('arrotonda Intoccabile per eccesso usando Agilità effettiva e non il tratto base', () => {
    const pc = hero({ domainCards: [card('untouchable'), card('untouchable', 'copy')], traits: traits({ agility: 1 }) })
    expect(coreCardPassives(pc, traits({ agility: 5 }), 4).evasion).toBe(3)
    expect(coreCardPassives(pc, traits({ agility: 2 }), 4).evasion).toBe(1)
    expect(coreCardPassives(pc, traits({ agility: -1 }), 4).evasion).toBe(0)
    expect(coreCardPassives(pc, traits({ agility: NaN }), 4).evasion).toBe(0)
  })
  it.each([[1, 9, 19], [2, 11, 24], [4, 11, 24], [5, 13, 31], [7, 13, 31], [8, 15, 38], [10, 15, 38]])('A Petto Nudo: livello %i, basi %i/%i senza aggiungere nuovamente il livello', (level, baseMajor, baseSevere) => {
    const pc = hero({ level, domainCards: [card('bareBones')], traits: traits({ strength: 0 }) })
    expect(coreCardPassives(pc, traits({ strength: 2 }), 4)).toMatchObject({ bareArmorBase: 5, baseMajor, baseSevere, armorBonus: 0 })
    expect(coreCardPassives({ ...pc, armor }, traits({ strength: 2 }), 4).bareArmorBase).toBeUndefined()
  })
  it('Armaiolo richiede armatura; In Piedi segue la Competenza effettiva', () => {
    const pc = hero({ domainCards: [card('armorer'), card('standTall')], proficiency: 2 })
    expect(coreCardPassives(pc, traits(), 5)).toMatchObject({ armorBonus: 0, severeBonus: 5 })
    expect(coreCardPassives({ ...pc, armor }, traits(), 3)).toMatchObject({ armorBonus: 1, severeBonus: 3 })
    expect(coreCardPassives(pc, traits(), Infinity).severeBonus).toBe(0)
  })
  it('nessun nuovo passivo sulle schede manuali, precedenti o con carta in riserva/ritirata', () => {
    const pc = hero({ domainCards: [card('untouchable'), card('bareBones'), card('armorer'), card('standTall')] })
    for (const coreRules of ['manual', undefined] as const) expect(coreCardPassives({ ...pc, coreRules }, traits({ agility: 4, strength: 2 }), 4)).toEqual({ evasion: 0, armorBonus: 0, severeBonus: 0, sources: [] })
    for (const flag of [{ inLoadout: false }, { permanentVault: true }]) expect(coreCardPassives({ ...pc, domainCards: pc.domainCards.map((d) => ({ ...d, ...flag })) }, traits({ agility: 4, strength: 2 }), 4).sources).toHaveLength(0)
  })
  it('non raddoppia correzioni manuali collegate, anche con copie multiple; altri effetti restano compatibili', () => {
    const pc = hero({ armor, domainCards: [card('untouchable'), card('untouchable', 'copy'), card('armorer'), card('standTall')], resources: [{ id: `${CORE_CARD_MANUAL}copy`, name: 'Già incluso', source: 'GM', current: 1, max: 1, refresh: 'manual' }], effects: [{ id: 'manual-armor', cardId: 'armorer', name: 'Armatura già corretta', source: 'GM', expires: 'manual', conditions: [], modifiers: { armorScore: 1 } }] })
    expect(coreCardPassives(pc, traits({ agility: 4 }), 4)).toMatchObject({ evasion: 0, armorBonus: 0, severeBonus: 4 })
    const effects: PcEffect[] = [{ id: 'unrelated', cardId: 'standTall', name: 'Altro beneficio', source: 'GM', expires: 'manual', conditions: [], modifiers: { attack: 1 } }]
    expect(coreCardPassives({ ...pc, effects }, traits({ agility: 4 }), 4).severeBonus).toBe(4)
    expect(coreCardPassives({ ...pc, effects: [{ ...effects[0], modifiers: { severe: 4 } }] }, traits(), 4).severeBonus).toBe(0)
    const bare = hero({ domainCards: [card('bareBones')], effects: [{ ...effects[0], cardId: 'bareBones', modifiers: { armorScore: 5 } }] })
    expect(coreCardPassives(bare, traits({ strength: 2 }), 4).bareArmorBase).toBeUndefined()
  })
})

describe('Segreti del Mestiere', () => {
  const ready = () => hero({ domainCards: [card('professionSecrets'), card('professionSecrets', 'copy')], resources: [] })
  it('applica due +2 distinti e ritira la carta nella stessa modifica senza mutare il PG originale', () => {
    const pc = ready(), before = structuredClone(pc)
    const result = acquireProfessionSecrets(pc, 'professionSecrets', [{ experienceIndex: 0, bonus: 2 }, { experienceIndex: 2, bonus: 2 }], true)
    expect(result.problem).toBeUndefined(); expect(result.pc?.experiences.map((e) => e.bonus)).toEqual([4, 3, 4])
    expect(result.pc?.domainCards[0]).toMatchObject({ inLoadout: false, permanentVault: true })
    expect(result.pc?.domainCards[1].permanentVault).not.toBe(true)
    expect(result.pc?.resources?.find((r) => r.id === PROFESSION_SECRETS_RECEIPT)).toMatchObject({ current: 1, max: 1, refresh: 'manual' })
    expect(pc).toEqual(before)
    expect(acquireProfessionSecrets(result.pc!, 'copy', [{ experienceIndex: 1, bonus: 3 }], true).pc).toBeUndefined()
  })
  it('applica un +3 e può registrare incrementi già applicati senza aggiungerli nuovamente', () => {
    const pc = ready(), selections: ProfessionSecretSelection[] = [{ experienceIndex: 1, bonus: 3 }]
    expect(acquireProfessionSecrets(pc, 'professionSecrets', selections, true).pc?.experiences[1].bonus).toBe(6)
    const done = acquireProfessionSecrets(pc, 'professionSecrets', selections, true, true).pc!
    expect(done.experiences).toEqual(pc.experiences); expect(done.domainCards[0].permanentVault).toBe(true)
    expect(done.resources?.[0].name).toContain('già applicati')
    const restored = JSON.parse(JSON.stringify(done)) as PC
    expect(acquireProfessionSecrets(restored, 'copy', selections, true).pc).toBeUndefined()
  })
  it('rifiuta richieste parziali, ripetute o malformate senza ritirare la carta', () => {
    const pc = ready(), before = structuredClone(pc)
    const invalid: unknown[] = [[], null, [null], new Array(2), [{ experienceIndex: 0, bonus: 2 }], [{ experienceIndex: 0, bonus: 3 }, { experienceIndex: 1, bonus: 3 }], [{ experienceIndex: 0, bonus: 2 }, { experienceIndex: 0, bonus: 2 }], [{ experienceIndex: -1, bonus: 3 }], [{ experienceIndex: 0.5, bonus: 3 }], [{ experienceIndex: 3, bonus: 3 }]]
    for (const selections of invalid) expect(acquireProfessionSecrets(pc, 'professionSecrets', selections as ProfessionSecretSelection[], true).pc).toBeUndefined()
    const valid: ProfessionSecretSelection[] = [{ experienceIndex: 0, bonus: 3 }]
    expect(acquireProfessionSecrets(pc, 'professionSecrets', valid, false).pc).toBeUndefined()
    expect(acquireProfessionSecrets(pc, 'unknown', valid, true).pc).toBeUndefined()
    expect(acquireProfessionSecrets({ ...pc, domainCards: [card('infamous', 'professionSecrets')] }, 'professionSecrets', valid, true).pc).toBeUndefined()
    expect(acquireProfessionSecrets({ ...pc, experiences: [{ name: '', bonus: 2 }] }, 'professionSecrets', valid, true).pc).toBeUndefined()
    expect(acquireProfessionSecrets({ ...pc, experiences: [{ name: 'Esperienza', bonus: Number.MAX_SAFE_INTEGER }] }, 'professionSecrets', valid, true).pc).toBeUndefined()
    const full = { ...pc, resources: Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, name: 'Risorsa', source: 'GM', current: 0, max: 1, refresh: 'manual' as const })) }
    expect(acquireProfessionSecrets(full, 'professionSecrets', valid, true).pc).toBeUndefined()
    expect(pc).toEqual(before)
  })
})
