import { describe, expect, it } from 'vitest'
import { parseStatBlocks } from './parseStatBlocks.ts'

// Schede inventate che imitano l'impaginazione estratta dal PDF (niente testo del manuale).
const PAGE_ADVERSARIES = `TIER 2 ADVERSARIES (LEVELS 2–4)
MUD GOLEM
Tier  Bruiser
A lump of river clay given a grudge.
Motives & Tactics: Guard the ford, sink intruders,
stay wet
Difficulty: 13 | Thresholds: 10/19 | HP: 6 | Stress: 3
ATK: +2 | Clay Fist: Very Close | 2d10+3 phy
Experience: Riverbed +2, Stubborn +1
FEATURES
Sticky - Passive: Creatures in Melee with the Golem can’t move
without a Strength Roll.
Quagmire - Action: Spend a Fear to turn the ground to mud.MUD GOLEM
BOG RATS
Tier  Horde (3/HP)
A tide of slick rodents.
Motives & Tactics: Swarm
Difficulty: 11 | Thresholds: 6/12 | HP: 5 | Stress: 2
ATK: −1 | Teeth: Melee | 2d6+2 phy
FEATURES
Horde (1d6+1) - Passive: When the Rats have marked half or more of their HP, their standard attack deals 1d6+1 physical damage instead.
REED SPRITE
Tier  Minion
A buzzing speck of marsh light.
Motives & Tactics: Distract
Difficulty: 12 | Thresholds: None | HP: 1 | Stress: 1
ATK: +0 | Sting: Close | 3 mag
FEATURES
Minion (5) - Passive: The Sprite is defeated when they take any damage. For every 5 damage a PC deals to the Sprite, defeat an additional Minion within range the attack would succeed against.
Group Attack - Action: Spend a Fear to choose a target and spotlight all Reed Sprites.
212 Chapter 4: Tier 2 Adversaries`

const PAGE_ENVIRONMENTS = `TIER 1 ENVIRONMENTS (LEVEL 1)
FOGGY FERRY
Tier  Traversal
A creaking raft on a rope over black water.
Impulses: Drift apart, hide what lurks below
Difficulty: 12
Potential Adversaries: Bog Rats, Mud Golem
FEATURES
Rope Burn - Passive: Pulling the ferry across requires a Strength Roll.
• Success: the ferry moves.
• Failure: it drifts.
Who tied the last knot? Why is the rope so new?
Something Bumps - Action: Spend a Fear to rock the raft.`

describe('parseStatBlocks', () => {
  const result = parseStatBlocks([
    { page: 212, text: PAGE_ADVERSARIES },
    { page: 244, text: PAGE_ENVIRONMENTS },
  ])

  it('trova avversari e ambienti', () => {
    expect(result.adversaries.map((a) => a.name)).toEqual(['Mud Golem', 'Bog Rats', 'Reed Sprite'])
    expect(result.environments.map((e) => e.name)).toEqual(['Foggy Ferry'])
    expect(result.warnings).toEqual([])
  })

  it('legge statistiche, attacco ed esperienze', () => {
    const golem = result.adversaries[0]
    expect(golem).toMatchObject({
      tier: 2,
      type: 'Bruiser',
      difficulty: 13,
      major: 10,
      severe: 19,
      hp: 6,
      stress: 3,
      atk: 2,
      attackName: 'Clay Fist',
      range: 'Very Close',
      damage: '2d10+3',
      damageType: 'phy',
      motives: 'Guard the ford, sink intruders, stay wet',
    })
    expect(golem.experiences).toEqual([
      { name: 'Riverbed', bonus: 2 },
      { name: 'Stubborn', bonus: 1 },
    ])
  })

  it('unisce le righe delle caratteristiche e rimuove le intestazioni incollate', () => {
    const golem = result.adversaries[0]
    expect(golem.features).toHaveLength(2)
    expect(golem.features[0].text).toBe('Creatures in Melee with the Golem can’t move without a Strength Roll.')
    expect(golem.features[1]).toMatchObject({ name: 'Quagmire', kind: 'Action', fearCost: 1, text: 'Spend a Fear to turn the ground to mud.' })
  })

  it('riconosce Orde e Gregari', () => {
    const rats = result.adversaries[1]
    expect(rats.atk).toBe(-1)
    expect(rats.hordeDamage).toBe('1d6+1')
    expect(rats.hordePerHp).toBe(3)
    const sprite = result.adversaries[2]
    expect(sprite.major).toBeNull()
    expect(sprite.minionThreshold).toBe(5)
    expect(sprite.damage).toBe('3')
    expect(sprite.damageType).toBe('mag')
  })

  it('separa le domande narrative degli ambienti', () => {
    const ferry = result.environments[0]
    expect(ferry.difficulty).toBe(12)
    expect(ferry.features[0].prompts).toBe('Who tied the last knot? Why is the rope so new?')
    expect(ferry.features[0].text).toBe(['Pulling the ferry across requires a Strength Roll.', '• Success: the ferry moves.', '• Failure: it drifts.'].join('\n'))
    expect(ferry.features[1].fearCost).toBe(1)
  })
})

// Stessa impaginazione nell'edizione italiana (testo inventato)
const PAGINA_AVVERSARI = `Blocchi Statistiche degli Avversari
AVVERSARI DI RANGO 2 (LIVELLI 2–4)FANTOCCIO
DI FANGO
Bruto di Rango 2
Un grumo d’argilla di fiume con un rancore.
Motivazioni e Tattiche: Sorvegliare il guado, affondare gli
intrusi
Difficoltà: 13 | Soglie: 10/19 | PF: 6 | Stress: 3
ATT: +2 | Pugno d’Argilla: Prossima | 2d10+3 fis
Esperienza: Letto del Fiume +2
CARATTERISTICHE
Appiccicoso - Passiva: Le creature in Mischia con il Fantoccio non
possono muoversi senza un Tiro Forza.
Pantano -
Azione: Spendete una Paura per trasformare il terreno in fango. TOPI DI PALUDE
Orda di Rango 2 (3/PF)
Una marea di roditori viscidi.
Motivazioni e Tattiche: Sciamare
Difficoltà: 11 | Soglie: 6/12 | PF: 5 | Stress: 2
ATT: −1 | Denti: Mischia | 2d6+2 fis
CARATTERISTICA
Orda (1d6+1) - Passiva: Quando i Topi hanno subito metà o più dei loro PF, il loro attacco base infligge invece 1d6+1 danni fisici.
FOLLETTO DEI
GIUNCHI
Seguace di rango
Un puntino di luce di palude.
Motivazioni e Tattiche: Distrarre
Difficoltà: 12 | Soglie: Nessuna | PF: 1 | Stress: 1
ATT: +0 | Puntura: Ravvicinata | 3 mag
CARATTERISTICHE
Seguace (5) - Passivo: Il Folletto viene sconfitto quando subisce un qualsiasi danno. Per ogni 5 danni inflitti da un PG, viene sconfitto un altro Seguace.
212 Capitolo 4: Avversari di Rango 2`

const PAGINA_AMBIENTI = `UTILIZZARE GLI AMBIENTI
ESEMPIO FINTO
Evento di Rango
Impeti: Non contare
Blocchi Statistiche degli Ambienti
AMBIENTI DI RANGO 1 (LIVELLO 1)
TRAGHETTO NELLA NEBBIA
Attraversamento di Rango 1
Una zattera cigolante legata a una fune sopra acque nere.
Impeti: Separare il gruppo, nascondere ciò che si muove sotto
Difficoltà: 12
Potenziali avversari: Topi di Palude, Fantoccio di Fango
CARATTERISTICHE
Fune Bruciante - Passiva: Tirare il traghetto richiede un Tiro Forza.
• Successo: il traghetto avanza.
• Fallimento: va alla deriva.
Chi ha fatto l’ultimo nodo? Perché la fune è nuova?`

describe('parseStatBlocks (edizione italiana)', () => {
  const r = parseStatBlocks(
    [
      { page: 214, text: PAGINA_AVVERSARI },
      { page: 250, text: PAGINA_AMBIENTI },
    ],
    'it',
  )

  it('trova le schede, anche con nomi spezzati o incollati alla riga precedente', () => {
    expect(r.adversaries.map((a) => [a.name, a.type, a.tier])).toEqual([
      ['Fantoccio di Fango', 'Bruiser', 2],
      ['Topi di Palude', 'Horde', 2],
      ['Folletto dei Giunchi', 'Minion', 2],
    ])
    expect(r.environments.map((e) => [e.name, e.type, e.tier])).toEqual([['Traghetto nella Nebbia', 'Traversal', 1]])
    expect(r.warnings).toEqual([])
  })

  it('salva portate, tratti e tipi di danno con le chiavi interne', () => {
    expect(r.adversaries[0]).toMatchObject({ difficulty: 13, major: 10, severe: 19, hp: 6, stress: 3, atk: 2, range: 'Very Close', damage: '2d10+3', damageType: 'phy' })
    expect(r.adversaries[0].motives).toBe('Sorvegliare il guado, affondare gli intrusi')
    expect(r.adversaries[2]).toMatchObject({ major: null, range: 'Close', damageType: 'mag', minionThreshold: 5 })
  })

  it('caratteristiche: tipo in italiano, costo in Paura, intestazione su due righe', () => {
    const [sticky, mud] = r.adversaries[0].features
    expect(sticky).toMatchObject({ name: 'Appiccicoso', kind: 'Passive', text: 'Le creature in Mischia con il Fantoccio non possono muoversi senza un Tiro Forza.' })
    expect(mud).toMatchObject({ name: 'Pantano', kind: 'Action', fearCost: 1, text: 'Spendete una Paura per trasformare il terreno in fango.' })
    expect(r.adversaries[1]).toMatchObject({ hordePerHp: 3, hordeDamage: '1d6+1', atk: -1 })
  })

  it('ambienti: impeti, avversari potenziali e domande', () => {
    const ferry = r.environments[0]
    expect(ferry.impulses).toBe('Separare il gruppo, nascondere ciò che si muove sotto')
    expect(ferry.features[0].prompts).toBe('Chi ha fatto l’ultimo nodo? Perché la fune è nuova?')
  })
})
