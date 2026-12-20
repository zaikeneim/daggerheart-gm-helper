import { newPc, uid } from '../store/useStore.ts'
import type { AdventurePregen, Armor, DomainCard, InventoryItem, PC, PcDomainCard, Weapon } from '../types.ts'
import { BASE_STRESS, START_HOPE, SUBCLASS_EN_TO_IT } from './constants.ts'
import { pcStats } from './equipment.ts'
import { classInfo } from './classes.ts'

/**
 * Da personaggio pregenerato dell'avventura a PG del gruppo, in due modi:
 * - 'manual': carte dominio, armi e armature dal compendio del manuale importato
 *   (testo e regole ufficiali), il documento solo per ciò che non si trova;
 * - 'document': tutto come scritto nell'avventura (carte e oggetti personalizzati).
 * In entrambi i casi le statistiche finali (Evasione, soglie) sono quelle della scheda.
 */

export type PregenMode = 'manual' | 'document'

export interface PregenLibrary {
  domainCards: DomainCard[]
  weapons: Weapon[]
  armors: Armor[]
}

export interface PregenConversion {
  pc: PC
  /** Elementi presi dal manuale e quelli ricopiati dal documento, per il riepilogo */
  fromManual: string[]
  fromDocument: string[]
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const sameName = (a: string, b: string) => !!a && !!b && fold(a) === fold(b)

/** Sottoclasse ufficiale: dal nome originale ("Stalwart") o da una parola in comune ("Origine primordiale" → "Potere Primordiale") */
export function officialSubclass(p: AdventurePregen): string {
  if (!p.classId) return p.subclass
  const options = classInfo(p.classId).subclasses
  // il nome è già quello giusto: "Custode del Rinnovamento" non diventa "Custode degli Elementi" per la parola in comune
  const exact = options.find((o) => fold(o) === fold(p.subclass))
  if (exact) return exact
  const alt = p.cards.find((c) => c.kind === 'subclass')?.altName ?? ''
  const fromEn = SUBCLASS_EN_TO_IT[alt]
  if (fromEn && options.includes(fromEn)) return fromEn
  const words = fold(p.subclass)
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 5)
  const stem = (w: string) => w.slice(0, -1)
  return options.find((o) => fold(o).split(/[^\p{L}]+/u).some((w) => w.length >= 5 && words.some((x) => stem(x) === stem(w)))) ?? p.subclass
}

function findWeapon(lib: Weapon[], w: AdventurePregen['weapons'][number]): Weapon | undefined {
  // prima per nome (manuale nella stessa lingua), poi per statistiche (manuale nell'altra lingua)
  return (
    lib.find((x) => sameName(x.name, w.name)) ??
    lib.find(
      (x) =>
        x.tier === 1 &&
        x.category === w.slot &&
        x.range === w.range &&
        x.damage.replace(/\s+/g, '') === w.damage &&
        x.damageType === w.damageType &&
        (!w.trait || x.trait.toLowerCase() === w.trait.toLowerCase()),
    )
  )
}

function findArmor(lib: Armor[], a: NonNullable<AdventurePregen['armor']>): Armor | undefined {
  return (
    lib.find((x) => sameName(x.name, a.name)) ??
    lib.find((x) => x.tier === 1 && x.baseScore === a.baseScore && x.baseMajor === a.baseMajor && x.baseSevere === a.baseSevere)
  )
}

function findCard(lib: DomainCard[], name: string, altName: string): DomainCard | undefined {
  return lib.find((c) => sameName(c.name, name) || sameName(c.name, altName))
}

function goldOf(text: string): PC['gold'] {
  const t = fold(text)
  const n = (re: RegExp) => {
    const m = t.match(re)
    return m ? (/^\d+$/.test(m[1]) ? parseInt(m[1], 10) : 1) : 0
  }
  const handfuls = n(/(\d+|una|un|a|one)\s+(?:manciat|handful)/)
  const bags = n(/(\d+|una|un|a|one)\s+(?:borsa|sacc[oh]|bag)/)
  const chests = n(/(\d+|uno|un|a|one)\s+(?:forziere|chest)/)
  return handfuls + bags + chests === 0 ? { handfuls: 1, bags: 0, chests: 0 } : { handfuls, bags, chests }
}

function itemOf(text: string): InventoryItem {
  const [name, ...rest] = text.split(/\s*[(:]\s*/)
  return {
    id: uid('item'),
    kind: /(pozion|potion|elisir|tonic|consumabil)/i.test(text) ? 'consumable' : 'item',
    name: name.trim(),
    text: rest.join(' ').replace(/\)\s*$/, '').trim(),
    quantity: 1,
  }
}

export function pregenToPc(p: AdventurePregen, mode: PregenMode, lib: PregenLibrary, adventureTitle: string): PregenConversion {
  const fromManual: string[] = []
  const fromDocument: string[] = []
  const pc = newPc()
  pc.coreRules = 'manual' // i valori della scheda del documento includono già i suoi bonus
  const classId = p.classId ?? pc.classId
  const cls = classInfo(classId)

  pc.name = p.name
  pc.pronouns = p.pronouns
  pc.classId = classId
  pc.subclass = mode === 'manual' ? officialSubclass(p) : p.subclass || cls.subclasses[0]
  if (p.ancestry) pc.ancestry = p.ancestry
  if (p.community) pc.community = p.community
  pc.level = p.level
  pc.proficiency = p.proficiency
  pc.traits = { ...pc.traits, ...p.traits }
  pc.spellcastTrait = p.spellcastTrait
  pc.hpMax = p.hp ?? cls.hp
  pc.stressMax = p.stress ?? BASE_STRESS
  pc.hope = p.hope ?? START_HOPE
  if (p.experiences.length) pc.experiences = p.experiences
  pc.gold = goldOf(p.gold)
  pc.items = p.inventory.map(itemOf)

  // armatura
  if (p.armor) {
    const found = mode === 'manual' ? findArmor(lib.armors, p.armor) : undefined
    if (found) {
      pc.armor = { ...found, id: uid('armor') }
      fromManual.push(`armatura ${found.name}`)
    } else {
      pc.armor = {
        id: uid('armor'),
        name: p.armor.name || 'Armatura',
        tier: 1,
        baseMajor: p.armor.baseMajor ?? 5,
        baseSevere: p.armor.baseSevere ?? 11,
        baseScore: p.armor.baseScore ?? p.armorScore ?? 3,
        feature: p.armor.feature,
        source: 'custom',
      }
      fromDocument.push(`armatura ${pc.armor.name}`)
    }
  }

  // armi
  for (const w of p.weapons) {
    const found = mode === 'manual' ? findWeapon(lib.weapons, w) : undefined
    const weapon: Weapon = found
      ? { ...found, id: uid('wpn') }
      : {
          id: uid('wpn'),
          name: w.name,
          category: w.slot,
          tier: 1,
          trait: w.trait,
          range: w.range || 'Melee',
          damage: w.damage,
          damageType: w.damageType,
          burden: /(due mani|two-handed)/i.test(w.feature) ? 2 : 1,
          feature: w.feature,
          source: 'custom',
        }
    ;(found ? fromManual : fromDocument).push(`arma ${weapon.name}`)
    if (w.slot === 'primary' && !pc.primaryWeapon) pc.primaryWeapon = weapon
    else if (w.slot === 'secondary' && !pc.secondaryWeapon) pc.secondaryWeapon = weapon
    else pc.inventoryWeapons = [...pc.inventoryWeapons, weapon].slice(0, 2)
  }

  // carte dominio (fino a 5 nella dotazione)
  const cards: PcDomainCard[] = []
  for (const c of p.cards.filter((x) => x.kind === 'domain')) {
    const found = findCard(lib.domainCards, c.name, c.altName)
    const card: DomainCard =
      mode === 'manual' && found
        ? found
        : {
            id: uid('card'),
            name: c.name,
            domain: found?.domain ?? '',
            level: c.level ?? found?.level ?? 1,
            type: c.cardType ?? found?.type ?? 'Ability',
            recallCost: c.recallCost ?? found?.recallCost ?? 0,
            text: c.text,
            source: 'custom',
          }
    ;(mode === 'manual' && found ? fromManual : fromDocument).push(`carta ${card.name}`)
    cards.push({ id: uid('pcc'), card, inLoadout: cards.length < 5, exhausted: false, tokens: 0 })
  }
  pc.domainCards = cards

  // statistiche finali come sulla scheda: Evasione e soglie (bonus di sottoclasse o oggetti non modellati)
  pc.evasionBonus = 0
  if (p.evasion !== null) pc.evasionBonus = p.evasion - pcStats(pc).evasion
  const notes: string[] = []
  if (p.thresholds && pc.armor) {
    const stats = pcStats(pc)
    const dMajor = p.thresholds.major - stats.major
    const dSevere = p.thresholds.severe - stats.severe
    if (dMajor || dSevere) {
      pc.armor = { ...pc.armor, baseMajor: pc.armor.baseMajor + dMajor, baseSevere: pc.armor.baseSevere + dSevere }
      notes.push(`Soglie della scheda ${p.thresholds.major}/${p.thresholds.severe}: basi dell’armatura adattate (${dMajor >= 0 ? '+' : ''}${dMajor}/${dSevere >= 0 ? '+' : ''}${dSevere}, da privilegi di sottoclasse o oggetti).`)
    }
  }

  // testo del personaggio: presentazione, privilegi, carte non prese dal manuale
  const section = (title: string, body: string) => (body.trim() ? `## ${title}\n${body.trim()}` : '')
  const cardText = (kind: 'ancestry' | 'community' | 'subclass', label: string) => {
    const c = p.cards.find((x) => x.kind === kind)
    return c ? section(`${label}: ${c.name}${c.altName ? ` (${c.altName})` : ''}`, c.text) : ''
  }
  const extraCards =
    mode === 'document'
      ? []
      : p.cards
          .filter((c) => c.kind === 'domain' && !findCard(lib.domainCards, c.name, c.altName))
          .map((c) => section(`Carta ${c.name}${c.altName ? ` (${c.altName})` : ''} — dal documento`, c.text))
  pc.notes = [
    `Pregenerato dell’avventura «${adventureTitle}»${p.summary ? ` — ${p.summary}` : ''}.`,
    section('Presentazione', p.intro),
    section('Privilegi di classe', p.features.map((f) => `• ${f.name}${f.tag ? ` (${f.tag})` : ''}: ${f.text}`).join('\n')),
    cardText('subclass', 'Sottoclasse'),
    cardText('ancestry', 'Ascendenza'),
    cardText('community', 'Comunità'),
    ...extraCards,
    notes.join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n')
  pc.hooks = [p.question && `Domanda: ${p.question}`, p.connections && `Legami: ${p.connections}`].filter(Boolean).join('\n')
  return { pc, fromManual, fromDocument }
}
