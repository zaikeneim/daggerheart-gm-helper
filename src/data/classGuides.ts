import type { BuiltinClassId, TraitKey } from '../types.ts'

/**
 * Guida di classe: i consigli stampati sul retro della scheda ufficiale di ogni classe (tratti, armi, armatura,
 * oggetti di classe). Solo nomi e numeri: testo e proprietà complete arrivano dal manuale importato.
 * Le statistiche delle armi sono quelle del manuale; dove la scheda stampata differisce vale il manuale.
 */

export interface GuideWeapon {
  name: string
  /** Tratto in inglese, come nel compendio (Agility, …) */
  trait: string
  range: string
  /** Dado arma senza Competenza */
  damage: string
  damageType: 'phy' | 'mag'
  burden: 1 | 2
  /** Nome della proprietà; i soli modificatori numerici sono scritti per esteso */
  feature?: string
}

export interface GuideArmor {
  name: string
  baseMajor: number
  baseSevere: number
  baseScore: number
  feature?: string
}

export interface ClassGuide {
  traits: Record<TraitKey, number>
  /** Assente per chi combatte a mani nude */
  primary: GuideWeapon | null
  secondary: GuideWeapon | null
  armor: GuideArmor
  /** Se ne sceglie uno */
  classItems: [string, string]
  /** Avvertenza sui dati stampati */
  note?: string
}

/** Inventario iniziale comune a tutte le classi, oltre a una manciata d'oro */
export const START_ITEMS = ['Torcia', 'Corda (16 metri)', 'Provviste di base']
/** Se ne sceglie una; il secondo nome è quello del manuale inglese */
export const START_POTIONS: [string, string][] = [
  ['Pozione di Guarigione Minore', 'Minor Health Potion'],
  ['Pozione di Recupero Minore', 'Minor Stamina Potion'],
]

const traits = (agility: number, strength: number, finesse: number, instinct: number, presence: number, knowledge: number): Record<TraitKey, number> => ({ agility, strength, finesse, instinct, presence, knowledge })
const weapon = (name: string, trait: string, range: string, damage: string, damageType: 'phy' | 'mag', burden: 1 | 2, feature?: string): GuideWeapon => ({ name, trait, range, damage, damageType, burden, feature })

const ROUND_SHIELD = weapon('Scudo Rotella', 'Strength', 'Melee', 'd4', 'phy', 1, 'Protettore: +1 al Punteggio di Armatura')
const SMALL_DAGGER = weapon('Stiletto', 'Finesse', 'Melee', 'd8', 'phy', 1, 'Accoppiato')
const GAMBESON: GuideArmor = { name: 'Gambesone', baseMajor: 5, baseSevere: 11, baseScore: 3, feature: 'Flessibile: +1 all’Evasione' }
const CHAINMAIL: GuideArmor = { name: 'Cotta di Maglia', baseMajor: 7, baseSevere: 15, baseScore: 4, feature: 'Pesante: −1 all’Evasione' }
const LEATHER: GuideArmor = { name: 'Corazza di Cuoio', baseMajor: 6, baseSevere: 13, baseScore: 3 }
const BRIGANDINE: GuideArmor = { name: 'Brigantina', baseMajor: 6, baseSevere: 12, baseScore: 3, feature: 'Foderata' }
const MAGE_ROBES: GuideArmor = { name: 'Vesti del Mago', baseMajor: 4, baseSevere: 10, baseScore: 2, feature: 'Incantate' }

export const CLASS_GUIDES: Record<BuiltinClassId, ClassGuide> = {
  bard: { traits: traits(0, -1, 1, 0, 2, 1), primary: weapon('Stocco', 'Presence', 'Melee', 'd8', 'phy', 1, 'Rapido'), secondary: SMALL_DAGGER, armor: GAMBESON, classItems: ['Racconto romantico', 'Lettera mai aperta'] },
  druid: { traits: traits(1, 0, 1, 2, -1, 0), primary: weapon('Verga', 'Instinct', 'Close', 'd8+1', 'mag', 1), secondary: ROUND_SHIELD, armor: LEATHER, classItems: ['Borsa di pietruzze e ossicini', 'Strano pendente trovato nella terra'] },
  guardian: { traits: traits(1, 2, -1, 0, 1, 0), primary: weapon('Ascia da Battaglia', 'Strength', 'Melee', 'd10+3', 'phy', 2), secondary: null, armor: CHAINMAIL, classItems: ['Ricordo del mentore', 'Chiave misteriosa'] },
  ranger: { traits: traits(2, 0, 1, 1, -1, 0), primary: weapon('Arco Corto', 'Agility', 'Far', 'd6+3', 'phy', 2), secondary: null, armor: LEATHER, classItems: ['Trofeo della prima preda', 'Bussola apparentemente rotta'] },
  rogue: { traits: traits(1, -1, 2, 0, 1, 0), primary: weapon('Pugnale', 'Finesse', 'Melee', 'd8+1', 'phy', 1), secondary: SMALL_DAGGER, armor: GAMBESON, classItems: ['Attrezzatura da falsario', 'Rampino'] },
  seraph: { traits: traits(0, 2, 0, 1, 1, -1), primary: weapon('Ascia Consacrata', 'Strength', 'Melee', 'd8+1', 'mag', 1), secondary: ROUND_SHIELD, armor: CHAINMAIL, classItems: ['Raccolta di offerte', 'Simbolo sacro della divinità'] },
  sorcerer: { traits: traits(0, -1, 1, 2, 1, 0), primary: weapon('Bastone Doppio', 'Instinct', 'Far', 'd6+3', 'mag', 2), secondary: null, armor: GAMBESON, classItems: ['Globo sussurrante', 'Cimelio di famiglia'] },
  // la scheda stampata indica d8+3 per la Spada Lunga; il manuale d10+3
  warrior: { traits: traits(2, 1, 0, 1, -1, 0), primary: weapon('Spada Lunga', 'Agility', 'Melee', 'd10+3', 'phy', 2), secondary: null, armor: CHAINMAIL, classItems: ['Ritratto di una persona amata', 'Cote per affilare'] },
  wizard: { traits: traits(-1, 0, 0, 1, 1, 2), primary: weapon('Bordone', 'Knowledge', 'Very Far', 'd6', 'mag', 2, 'Potente'), secondary: null, armor: LEATHER, classItems: ['Libro da tradurre', 'Piccolo cucciolo elementale innocuo'] },
  assassin: { traits: traits(2, -1, 1, 0, 0, 1), primary: weapon('Katana', 'Agility', 'Melee', 'd10+3', 'phy', 2, 'Rapida'), secondary: null, armor: BRIGANDINE, classItems: ['Elenco di nomi in gran parte cancellati', 'Lama arrugginita con un’iscrizione'] },
  brawler: { traits: traits(1, 1, 0, 2, 0, -1), primary: null, secondary: null, armor: BRIGANDINE, classItems: ['Bende per le mani ricevute da un maestro', 'Libro su un hobby segreto'] },
  warlock: {
    traits: traits(1, -1, 0, 1, 2, 0),
    primary: weapon('Scimitarra', 'Presence', 'Melee', 'd8+1', 'phy', 1),
    secondary: weapon('Cappa da Combattimento', 'Presence', 'Melee', 'd4', 'phy', 1, 'Imbottita: +2 alle soglie di danno'),
    armor: MAGE_ROBES,
    classItems: ['Incisione che simboleggia il patrono', 'Anello che non si sfila'],
  },
  witch: {
    traits: traits(0, -1, 0, 2, 1, 1),
    primary: weapon('Pugnale da Lancio', 'Instinct', 'Close', 'd6', 'mag', 1, 'Versatile'),
    secondary: weapon('Scudo Runico', 'Knowledge', 'Melee', 'd4', 'mag', 1, 'Protettore: +1 al Punteggio di Armatura'),
    armor: MAGE_ROBES,
    classItems: ['Piccolo cucciolo innocuo', 'Sfera di cristallo'],
    note: 'Agilità 0 segue la guida inglese ufficiale della Strega; la scheda italiana riporta +1. Gli altri tratti coincidono.',
  },
}
