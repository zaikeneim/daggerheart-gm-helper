// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { newPc, useStore } from '../store/useStore.ts'
import type { AdversaryInstance, AdversaryTemplate, PC } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { rollD20, rollDuality } from './dice.ts'
import { pcStats } from './equipment.ts'
import { applyRollResources } from './rollResources.ts'
import {
  addMark,
  adjustAdversaryDamage,
  brawlerStrike,
  clearMarks,
  doomActive,
  enduranceHex,
  effectiveDifficulty,
  effectiveThresholds,
  endSceneExpansion,
  expansionModifiers,
  hexCount,
  hexLimit,
  hfOf,
  longRestFear,
  lunarPhaseOf,
  markedForDeathBonus,
  markedTarget,
  patronDieSides,
  pcTrackerValue,
  refocus,
  restExpansion,
  rollCombo,
} from './hopeFear.ts'

/** Generatore che restituisce i valori indicati per i dadi (rollDie usa floor(rng * lati) + 1) */
function dice(sides: number, ...values: number[]) {
  let i = 0
  return () => (values[i++ % values.length] - 1) / sides
}

const pc = (over: Partial<PC>): PC => ({ ...newPc(), ...over })

const template: AdversaryTemplate = {
  id: 't',
  name: 'Bruto di prova',
  tier: 1,
  type: 'Bruiser',
  description: '',
  motives: '',
  difficulty: 14,
  major: 8,
  severe: 15,
  hp: 6,
  stress: 3,
  atk: 2,
  attackName: 'Mazza',
  range: 'Melee',
  damage: '1d10+3',
  damageType: 'phy',
  experiences: [],
  features: [],
  source: 'custom',
}

const inst = (id: string, over: Partial<AdversaryInstance> = {}): AdversaryInstance => ({
  id,
  label: id,
  template,
  hpMarked: 0,
  stressMarked: 0,
  conditions: [],
  defeated: false,
  acted: false,
  tokens: 0,
  notes: '',
  ...over,
})

describe('stato di Hope & Fear del PG', () => {
  it('usa i valori iniziali per i PG creati prima', () => {
    const hf = hfOf(newPc())
    expect(hf.transformation).toBeNull()
    expect(hf.favor).toBe(3)
    expect(hf.comboDie).toBe(4)
  })

  it('non cambia le statistiche dei PG del manuale base', () => {
    const base = pc({ classId: 'warrior' })
    expect(expansionModifiers(base)).toEqual([])
  })
})

describe('Lottatore', () => {
  it('senza armi attive ha il Colpo del Lottatore e +1 Evasione', () => {
    const brawler = pc({ classId: 'brawler', subclass: 'Artista Marziale', proficiency: 2, primaryWeapon: null, secondaryWeapon: null })
    expect(brawlerStrike(brawler)?.damage).toBe('2d8+2d6')
    expect(pcStats(brawler).evasion).toBe(11)
  })

  it('il Colosso ha +3 alla soglia Grave', () => {
    const jug = pc({ classId: 'brawler', subclass: 'Colosso' })
    const plain = pc({ classId: 'brawler', subclass: 'Artista Marziale' })
    expect(pcStats(jug).severe - pcStats(plain).severe).toBe(3)
  })

  it('il colpo combo continua finché un risultato non scende', () => {
    const r = rollCombo(4, dice(4, 2, 3, 3, 1))
    expect(r.rolls).toEqual([2, 3, 3, 1])
    expect(r.total).toBe(9)
  })

  it('ritrovare la concentrazione tiene il d6 più alto', () => {
    expect(refocus(3, dice(6, 2, 5, 4))).toEqual({ rolls: [2, 5, 4], focus: 5 })
    expect(refocus(0).focus).toBe(0)
  })

  it('le posizioni con effetti numerici entrano nelle statistiche e finiscono a fine scena', () => {
    const base = pc({ classId: 'brawler', subclass: 'Artista Marziale' })
    const anchored = pc({ ...base, hf: { activeStance: 'anchored' } })
    expect(pcStats(anchored).major - pcStats(base).major).toBe(2)
    const aggressive = pc({ ...base, hf: { activeStance: 'aggressive' } })
    expect(pcStats(aggressive).evasion - pcStats(base).evasion).toBe(-1)
    expect(endSceneExpansion(anchored).hf?.activeStance).toBeNull()
  })
})

describe('Warlock, Assassino e Strega', () => {
  it('il Dado Patrono passa da d6 a d8 al livello 5', () => {
    expect(patronDieSides(pc({ classId: 'warlock', level: 4 }))).toBe(6)
    expect(patronDieSides(pc({ classId: 'warlock', level: 5 }))).toBe(8)
  })

  it('il Manto del Patrono alza le soglie del rango', () => {
    const base = pc({ classId: 'warlock', subclass: "Patto dell'Infinito", level: 5 })
    const mantle = pc({ ...base, hf: { mantle: true } })
    expect(pcStats(mantle).major - pcStats(base).major).toBe(3)
  })

  it('Segnato a Morte aggiunge dadi pari al rango, d6 per la Gilda dei Giustizieri', () => {
    expect(markedForDeathBonus(pc({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori', level: 3 }))).toBe('2d4')
    expect(markedForDeathBonus(pc({ classId: 'assassin', subclass: 'Gilda dei Giustizieri', level: 8 }))).toBe('4d6')
  })

  it('il Malocchio ha come limite il tratto da incantatore della sottoclasse', () => {
    const witch = pc({ classId: 'witch', subclass: 'Siepe', traits: { agility: 0, strength: -1, finesse: 1, instinct: 0, presence: 1, knowledge: 2 } })
    expect(hexLimit(witch)).toBe(2)
  })

  it('la fase lunare dà i suoi bonus', () => {
    expect(lunarPhaseOf(3)?.name).toBe('Luna crescente')
    const base = pc({ classId: 'witch', subclass: 'Luna', subclassStage: 'mastery' })
    expect(pcStats(pc({ ...base, hf: { lunarPhase: 4 } })).severe - pcStats(base).severe).toBe(3)
    expect(pcStats(pc({ ...base, hf: { lunarPhase: 6 } })).evasion - pcStats(base).evasion).toBe(1)
  })

  it('la Stirpe Terrena ha +1 ad Armatura e soglie', () => {
    const base = pc({ ancestry: 'Umano' })
    const earth = pc({ ancestry: 'Stirpe Terrena' })
    expect(pcStats(earth).armorScore - pcStats(base).armorScore).toBe(1)
    expect(pcStats(earth).major - pcStats(base).major).toBe(1)
  })
})

describe('effetti sugli avversari', () => {
  it('Segnato a Morte resta unico per assassino', () => {
    let list = [inst('a'), inst('b')]
    list = addMark(list, 'a', { kind: 'markedForDeath', pcId: 'pc1', tier: 2 })
    list = addMark(list, 'b', { kind: 'markedForDeath', pcId: 'pc1', tier: 2 })
    expect(list[0].marks).toEqual([])
    expect(markedTarget(list, 'pc1')?.id).toBe('b')
    list = addMark(list, 'a', { kind: 'markedForDeath', pcId: 'pc2', tier: 1 })
    expect(markedTarget(list, 'pc1')?.id).toBe('b')
    expect(clearMarks(list, ['markedForDeath']).every((a) => (a.marks ?? []).length === 0)).toBe(true)
  })

  it('il Malocchio abbassa Difficoltà e danni, il Seme della Rovina le soglie', () => {
    const hexed = inst('a', { marks: [{ kind: 'hexed', pcId: 'w', tier: 2 }, { kind: 'blighted' }] })
    expect(effectiveDifficulty(hexed)).toBe(12)
    expect(effectiveThresholds(hexed)).toEqual({ major: 5, severe: 12 })
    expect(adjustAdversaryDamage(hexed, 9).total).toBe(7)
    expect(hexCount([hexed, inst('b')], 'w')).toBe(1)
  })

  it('il Colpo Indebolito dimezza i danni per eccesso', () => {
    expect(adjustAdversaryDamage(inst('a', { marks: [{ kind: 'weakened' }] }), 9).total).toBe(5)
  })

  it('Prosciugato tira un d12, che non può fare critico', () => {
    const r = rollD20({ modifier: 0, advantage: 0, die: 12 }, dice(12, 12))
    expect(r.kept).toBe(12)
    expect(r.crit).toBe(false)
  })
})

describe('trasformazioni', () => {
  it('il vampiro può tirare il Dado Paura come d20', () => {
    const r = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, fearDie: 20 }, dice(20, 5, 18))
    expect(r.fear).toBe(18)
  })

  it('col riposo lungo il vampiro perde un segnalino e il lupo torna normale', () => {
    const notes: string[] = []
    const vamp = restExpansion(pc({ hf: { transformation: 'vampire', feedTokens: 2 } }), 'long', notes)
    expect(vamp.hf?.feedTokens).toBe(1)
    const wolf = restExpansion(pc({ hf: { transformation: 'werewolf', wolfForm: true } }), 'short', notes)
    expect(wolf.hf?.wolfForm).toBe(false)
    const short = restExpansion(pc({ hf: { transformation: 'vampire', feedTokens: 2 } }), 'short', notes)
    expect(short.hf?.feedTokens).toBe(2)
  })

  it('la comunità Glaciale libera 1 PF a ogni riposo', () => {
    const rested = restExpansion(pc({ community: 'Glaciale', hpMarked: 3 }), 'short', [])
    expect(rested.hpMarked).toBe(2)
  })

  it('le tossine si azzerano solo col riposo lungo, il talismano sempre', () => {
    const poisoner = pc({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori', hf: { subclassTokens: 3 } })
    expect(restExpansion(poisoner, 'short', []).hf?.subclassTokens).toBe(3)
    expect(restExpansion(poisoner, 'long', []).hf?.subclassTokens).toBe(0)
    const hedge = pc({ classId: 'witch', subclass: 'Siepe', hf: { subclassTokens: 2 } })
    expect(restExpansion(hedge, 'short', []).hf?.subclassTokens).toBe(0)
  })
})

describe('Forma di Lupo nello store', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('un tiro azione con Speranza in Forma di Lupo segna Stress', () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePcHf(id, { transformation: 'werewolf', wolfForm: true })
    applyRollResources(useStore.getState().pcs.find((p) => p.id === id)!, { withHope: true, crit: false }, false, useStore.getState())
    const p = useStore.getState().pcs.find((x) => x.id === id)!
    expect(p.stressMarked).toBe(1)
  })

  it("all'ultimo Stress scatta la Furia Ululante e la forma finisce", () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePc(id, { stressMarked: useStore.getState().pcs.find((p) => p.id === id)!.stressMax - 1 })
    useStore.getState().updatePcHf(id, { transformation: 'werewolf', wolfForm: true })
    useStore.getState().markPc(id, 'stress', 1, 'prova')
    const p = useStore.getState().pcs.find((x) => x.id === id)!
    expect(p.hf?.wolfForm).toBe(false)
    expect(useStore.getState().log[0].text).toContain('Furia Ululante')
  })

  it('fine scontro: le posizioni marziali terminano', () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePc(id, { classId: 'brawler', subclass: 'Artista Marziale' })
    useStore.getState().updatePcHf(id, { stances: ['anchored'], activeStance: 'anchored' })
    useStore.getState().startCombat('Prova', [{ template, count: 1 }], null)
    useStore.getState().endCombat()
    expect(useStore.getState().pcs.find((x) => x.id === id)!.hf?.activeStance).toBeNull()
  })
})

describe('meccaniche dei modelli di campagna', () => {
  it('riconosce i frame di Hope & Fear importati come supplemento', () => {
    expect(presetFor('imp~hope-fear~frame-journey-to-horizon')).toBe(FRAME_PRESETS['journey-to-horizon'])
    expect(presetFor('imp-frame-reign-of-the-weredragon')).toBe(FRAME_PRESETS['reign-of-the-weredragon'])
    expect(presetFor('imp~homebrew-kit~frame-castle-high')).toBeUndefined()
  })

  it('il Tracciato della Rovina attiva gli effetti a 5 caselle', () => {
    const trackers = FRAME_PRESETS['journey-to-horizon'].trackers.map((t, i) => ({ ...t, id: `t${i}` }))
    expect(trackers.filter((t) => t.rule?.startsWith('doom-'))).toHaveLength(4)
    expect(doomActive(trackers, 'doom-3')).toBe(false)
    const marked = trackers.map((t) => (t.rule === 'doom-3' ? { ...t, value: 5 } : t))
    expect(doomActive(marked, 'doom-3')).toBe(true)
  })

  it('con i Presagi oscuri la Paura del riposo lungo tiene il d4 più alto', () => {
    expect(longRestFear(4, true, dice(4, 1, 3))).toEqual({ rolls: [1, 3], total: 7 })
    expect(longRestFear(4, false, dice(4, 2)).total).toBe(6)
  })

  it('la Resistenza in viaggio parte da 6 e rende Vulnerabili a zero', () => {
    const endurance = { ...FRAME_PRESETS['journey-to-horizon'].trackers.find((t) => t.rule === 'endurance')!, id: 'e' }
    expect(pcTrackerValue(endurance, 'a')).toBe(6)
    // a: 3 ≤ 6 → Stress; b: 12 > 1 → scende a 0 e diventa Vulnerabile; c già a 0 non tira
    const r = enduranceHex({ b: 1, c: 0 }, ['a', 'b', 'c'], dice(12, 3, 12))
    expect(r.stress).toEqual(['a'])
    expect(r.values).toEqual({ b: 0, c: 0 })
    expect(r.vulnerable).toEqual(['b'])
    expect(r.rolls.c).toBeUndefined()
  })

  it('la Maledizione Pietrificante alza le soglie di 10', () => {
    const base = pc({})
    expect(pcStats(pc({ hf: { curse: 'petrified' } })).major - pcStats(base).major).toBe(10)
  })
})

describe('campagna meno letale e Rovina nello store', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('a inizio sessione ricorda di segnare la Rovina', () => {
    useStore.getState().setCampaign({ trackers: FRAME_PRESETS['journey-to-horizon'].trackers.map((t, i) => ({ ...t, id: `t${i}` })) })
    useStore.getState().newSession()
    expect(useStore.getState().log[0].text).toContain('Tracciato della Rovina')
  })
})
