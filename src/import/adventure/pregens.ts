import { ANCESTRY_NAMES, CLASSES, COMMUNITY_NAMES, TRAITS } from '../../rules/constants.ts'
import type { AdventurePregen, AdventurePregenCard, ClassId, DomainCardType, Experience, TraitKey } from '../../types.ts'
import { canonicalDomain } from '../vocab.ts'
import { looseRange } from './looseStatBlock.ts'
import { type DocBlock, splitLeadIn, splitRole } from './docBlocks.ts'

/**
 * Personaggi pregenerati di un'avventura: nome, riga di presentazione, tabella della
 * scheda ("Campo | Valore"), privilegi di classe e carte della dotazione.
 * Riconosce le etichette in italiano e in inglese; ciò che manca resta vuoto.
 */

type Subsection = 'intro' | 'sheet' | 'features' | 'cards' | 'skip'

const SUBSECTIONS: [Subsection, RegExp][] = [
  ['sheet', /(scheda|sheet|statistic|caratteristiche del personaggio)/i],
  ['features', /(privileg|class features|capacità di classe|abilità di classe|features)/i],
  ['cards', /(carte|cards|dotazione|loadout)/i],
  ['intro', /(presentazione|introduzione|introduction|overview|background|chi è)/i],
  ['skip', /(uso delle pagine|pagine fisiche|standee|pedin|legenda)/i],
]

/** Titolo di una sottosezione della scheda di un pregenerato, o null */
export function pregenSubsection(heading: string): Subsection | null {
  for (const [kind, re] of SUBSECTIONS) if (re.test(heading)) return kind
  return null
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** Varianti al femminile dei nomi italiani ("Stregone" → "stregona", "Mago" → "maga") */
function variants(name: string): string[] {
  const n = fold(name)
  const out = [n]
  if (/o$/.test(n)) out.push(n.replace(/o$/, 'a'))
  if (/e$/.test(n)) out.push(n.replace(/e$/, 'a'))
  return out
}

function wordIn(text: string, word: string): boolean {
  return new RegExp(`(?<![\\p{L}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(text)
}

export function classFromText(text: string): ClassId | null {
  const t = fold(text)
  for (const c of Object.values(CLASSES)) {
    if ([...variants(c.name), fold(c.nameEn)].some((v) => wordIn(t, v))) return c.id
  }
  return null
}

/** Nome italiano dell'ascendenza citata (anche al femminile o in inglese) */
export function ancestryFromText(text: string): string {
  const t = fold(text)
  const hit = ANCESTRY_NAMES.find(([it, en]) => [...variants(it), fold(en)].some((v) => wordIn(t, v)))
  return hit ? hit[0] : ''
}

/** Nome italiano della comunità citata (anche col nome inglese, "Loreborne") */
export function communityFromText(text: string): string {
  const t = fold(text)
  const hit = COMMUNITY_NAMES.find(([it, en]) => [...variants(it), fold(en)].some((v) => wordIn(t, v)))
  return hit ? hit[0] : ''
}

export function traitFromText(text: string): TraitKey | null {
  const t = fold(text)
  const hit = TRAITS.find((tr) => wordIn(t, fold(tr.name)) || wordIn(t, fold(tr.nameEn)))
  return hit ? hit.key : null
}

const num = (s: string): number | null => {
  const m = s.replace(/−/g, '-').match(/[+-]?\d+/)
  return m ? parseInt(m[0], 10) : null
}

function damageType(s: string): string {
  return /(magic|magico|magici|magica|\bmag\b)/i.test(s) ? 'mag' : 'phy'
}

/** "Bastone doppio: Istinto, Lontana, 1d6+3 magico" → arma */
export function parseWeaponLine(text: string, slot: 'primary' | 'secondary'): AdventurePregen['weapons'][number] | null {
  const m = text.match(/^(.+?)\s*[:—–]\s*(.+)$/)
  if (!m) return null
  const rest = m[2]
  const parts = rest.split(/\s*[,;]\s*/)
  const damage = rest.match(/(\d*d\d+(?:\s*[+−-]\s*\d+)?)/)
  const trait = traitFromText(rest)
  const range = parts.map((p) => looseRange(p)).find((p) => /^(Melee|Very Close|Close|Far|Very Far)$/.test(p)) ?? ''
  const feature = parts.filter((p) => !damage || !p.includes(damage[1])).filter((p) => !traitFromText(p) && !/^(Melee|Very Close|Close|Far|Very Far)$/.test(looseRange(p))).join(', ')
  return {
    slot,
    name: m[1].trim(),
    trait: trait ? (TRAITS.find((t) => t.key === trait)?.nameEn ?? '') : '',
    range,
    // la Competenza si applica al tavolo: il dado dell'arma senza numero di dadi
    damage: damage ? damage[1].replace(/\s+/g, '').replace(/−/g, '-').replace(/^\d+d/, 'd') : '',
    damageType: damageType(rest),
    feature,
  }
}

function parseExperiences(value: string): Experience[] {
  return value
    .split(/\s*[;,]\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^[«"“]?(.+?)[»"”]?\s*([+−-]\s*\d+)$/)
      return m ? { name: m[1].trim(), bonus: num(m[2]) ?? 0 } : { name: p.replace(/[«»"“”]/g, '').trim(), bonus: 2 }
    })
}

// (?!\p{L}) al posto di \b: "Comunità" finisce con una lettera accentata
const CARD_KIND: [AdventurePregenCard['kind'], RegExp][] = [
  ['ancestry', /^(ascendenza|origine|ancestry|stirpe)(?!\p{L})/iu],
  ['community', /^(comunit[aà]|community)(?!\p{L})/iu],
  ['subclass', /^(sottoclasse|subclass)(?!\p{L})/iu],
  ['domain', /^(dominio|domain|carta dominio|domain card)(?!\p{L})/iu],
]

function cardTypeOf(text: string): DomainCardType | null {
  if (/(?<!\p{L})(incantesimo|spell)(?!\p{L})/iu.test(text)) return 'Spell'
  if (/(?<!\p{L})(grimorio|grimoire)(?!\p{L})/iu.test(text)) return 'Grimoire'
  if (/(?<!\p{L})(abilit[aà]|ability)(?!\p{L})/iu.test(text)) return 'Ability'
  return null
}

/** "Dominio — Scatenare il caos (Unleash Chaos)" + testo → carta */
export function parseCard(lead: string, text: string): AdventurePregenCard | null {
  const kind = CARD_KIND.find(([, re]) => re.test(lead.trim()))?.[0]
  if (!kind) return null
  const { tag } = splitRole(lead)
  const title = tag || lead.replace(CARD_KIND.find(([k]) => k === kind)![1], '').trim()
  // "Richiamo dell'Audace (Call of the Brave), Fondamento": nome, originale tra parentesi, resto
  const first = title.split(/[,;]/)[0].trim()
  const alt = first.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
  const name = (alt ? alt[1] : first).trim()
  const level = text.match(/(?:di\s+livello|level)\s+(\d+)|livello\s+(\d+)/i)
  const recall = text.match(/(?:costo di recupero|recall cost|recall)\s*:?\s*(\d+)/i)
  return {
    kind,
    name,
    altName: alt ? alt[2].trim() : '',
    level: level ? parseInt(level[1] ?? level[2], 10) : null,
    recallCost: recall ? parseInt(recall[1], 10) : null,
    cardType: kind === 'domain' ? cardTypeOf(text) : null,
    text: `${title.includes(';') ? `${title.split(/;\s*/).slice(1).join('; ')}. ` : ''}${text}`.trim(),
  }
}

function emptyPregen(id: string, name: string): AdventurePregen {
  return {
    id,
    name,
    summary: '',
    intro: '',
    classId: null,
    subclass: '',
    ancestry: '',
    community: '',
    pronouns: '',
    level: 1,
    proficiency: 1,
    traits: {},
    evasion: null,
    armorScore: null,
    thresholds: null,
    hp: null,
    stress: null,
    hope: null,
    spellcastTrait: '',
    experiences: [],
    weapons: [],
    armor: null,
    inventory: [],
    gold: '',
    domains: [],
    features: [],
    cards: [],
    question: '',
    connections: '',
  }
}

/** Applica una riga "Campo | Valore" della scheda */
function applySheetRow(p: AdventurePregen, key: string, value: string) {
  const k = fold(key)
  const v = value.trim()
  const trait = TRAITS.find((t) => [fold(t.name), fold(t.nameEn)].includes(k))
  if (trait) {
    const n = num(v)
    if (n !== null) p.traits[trait.key] = n
    return
  }
  const keys = k.split(/\s*\/\s*/)
  const values = v.split(/\s*\/\s*/)
  // tratti su più colonne: "Agilità / Forza / Astuzia" → "0 / −1 / +1"
  if (keys.length > 1 && keys.every((x) => traitFromText(x))) {
    keys.forEach((x, i) => {
      const t = traitFromText(x)
      const n = num(values[i] ?? '')
      if (t && n !== null) p.traits[t] = n
    })
    return
  }
  const one = (re: RegExp) => keys.findIndex((x) => re.test(x))
  const level = one(/^(livello|level)$/)
  if (level >= 0) p.level = num(values[level] ?? '') ?? p.level
  const prof = one(/^(competenza|proficiency)$/)
  if (prof >= 0) p.proficiency = num(values[prof] ?? '') ?? p.proficiency
  const eva = one(/^(evasione|evasion)$/)
  if (eva >= 0) p.evasion = num(values[eva] ?? '')
  const armorScore = one(/(punteggio armatura|armor score)/)
  if (armorScore >= 0) p.armorScore = num(values[armorScore] ?? '')
  const hp = one(/^(pf|hp|punti ferita|hit points)$/)
  if (hp >= 0) p.hp = num(values[hp] ?? '')
  const stress = one(/^stress$/)
  if (stress >= 0) p.stress = num(values[stress] ?? '')
  const hope = one(/^(speranza|hope)$/)
  if (hope >= 0) p.hope = num(values[hope] ?? '')

  if (/^(nome(?: del personaggio)?|(?:character )?name)$/.test(k)) p.name = v
  else if (/^(classe|class)$/.test(k)) p.classId = classFromText(v)
  else if (/^(sottoclasse|subclass)$/.test(k)) p.subclass = v
  else if (/^(ascendenza|ancestry)$/.test(k)) p.ancestry = ancestryFromText(v) || v
  else if (/^(comunita|community)$/.test(k)) p.community = communityFromText(v) || v
  else if (/^(pronomi|pronouns)/.test(k)) p.pronouns = v
  else if (/soglie base|base thresholds/.test(k)) {
    const [a, b] = values.map((x) => num(x))
    p.armor = { ...(p.armor ?? { name: '', baseScore: null, feature: '' }), baseMajor: a ?? null, baseSevere: b ?? null }
  } else if (/^(soglie|thresholds|damage thresholds)/.test(k)) {
    const [a, b] = v.split(/\s*[/|]\s*/).map((x) => num(x))
    if (a !== null && a !== undefined && b !== null && b !== undefined) p.thresholds = { major: a, severe: b }
  } else if (/^(esperienz|experience)/.test(k)) p.experiences = parseExperiences(v)
  else if (/(arma primaria|primary weapon)/.test(k)) {
    const w = parseWeaponLine(v, 'primary')
    if (w) p.weapons.push(w)
  } else if (/(arma secondaria|secondary weapon)/.test(k)) {
    const w = parseWeaponLine(v, 'secondary')
    if (w) p.weapons.push(w)
  } else if (/^(armatura|armor)$/.test(k)) {
    const [name, ...rest] = v.split(/\s*[,;:]\s*/)
    const score = v.match(/(?:punteggio base|base score|punteggio)\s*:?\s*(\d+)/i)
    p.armor = { ...(p.armor ?? { baseMajor: null, baseSevere: null }), name: name.trim(), baseScore: score ? parseInt(score[1], 10) : null, feature: rest.filter((r) => !/punteggio|score/i.test(r)).join(', ') }
  } else if (/^(inventario|inventory|equipaggiamento|equipment)/.test(k)) p.inventory = v.split(/\s*;\s*/).filter(Boolean)
  else if (/(risorse iniziali|starting resources|risorse)/.test(k)) {
    const hopeN = v.match(/(\d+)\s+(?:speranz|hope)/i)
    if (hopeN) p.hope = parseInt(hopeN[1], 10)
    const gold = v.split(/\s*;\s*/).find((x) => /(oro|gold|manciat|handful|borsa|bag)/i.test(x))
    if (gold) p.gold = gold.trim()
  } else if (/^(domini|domains)/.test(k)) {
    p.domains = v
      .split(/\s*(?:,|\be\b|\band\b|&)\s*/i)
      .map((d) => canonicalDomain(d) ?? (d.trim() ? d.trim().charAt(0).toUpperCase() + d.trim().slice(1) : ''))
      .filter(Boolean)
  } else if (/(tratto da incantatore|spellcast)/.test(k)) {
    p.spellcastTrait = traitFromText(v) ?? ''
  }
}

/** Fuori dalla sezione Scheda si accettano solo etichette esplicite, non prosa con due punti. */
const SHEET_FIELD = /^(?:nome(?: del personaggio)?|(?:character )?name|classe|class|sottoclasse|subclass|ascendenza|ancestry|comunità|community|pronomi|pronouns|livello|level|competenza|proficiency|evasione|evasion|punteggio armatura|armor score|pf|hp|punti ferita|hit points|stress|speranza|hope|soglie(?: base)?|(?:base |damage )?thresholds|esperienze|experiences|arma primaria|primary weapon|arma secondaria|secondary weapon|armatura|armor|inventario|inventory|equipaggiamento|equipment|risorse(?: iniziali)?|starting resources|domini|domains|tratto da incantatore|spellcast(?: trait)?|agilità|agility|forza|strength|astuzia|finesse|istinto|instinct|presenza|presence|conoscenza|knowledge)$/iu

/**
 * Blocchi di un pregenerato (dal titolo col nome fino al successivo) → scheda.
 * Restituisce null se non c'è una scheda riconoscibile: non era un personaggio.
 */
export function parsePregen(id: string, name: string, blocks: DocBlock[]): AdventurePregen | null {
  const p = emptyPregen(id, name.trim())
  let sub: Subsection = 'intro'
  const intro: string[] = []

  for (const b of blocks) {
    if (b.kind === 'heading') {
      sub = pregenSubsection(b.text) ?? 'intro'
      continue
    }
    if (b.kind === 'table') {
      for (const row of b.rows) {
        if (row.length < 2 || /^(campo|field|voce)$/i.test(row[0].trim())) continue
        applySheetRow(p, row[0], row.slice(1).join(' / '))
      }
      continue
    }
    const split = splitLeadIn(b.text, b.leadIn)
    // la riga di presentazione in grassetto subito sotto il nome
    if (!p.summary && split && !split.rest && sub === 'intro') {
      p.summary = split.lead
      continue
    }
    if (sub === 'skip') continue
    if (sub === 'features' && split) {
      const { name: featureName, tag } = splitRole(split.lead)
      p.features.push({ name: featureName, tag, text: split.rest })
      continue
    }
    if (sub === 'cards' && split) {
      const card = parseCard(split.lead, split.rest)
      if (card) p.cards.push(card)
      continue
    }
    if (split && /^(domanda|question|background question)/i.test(split.lead)) {
      p.question = split.rest.replace(/\s*Risposta:\s*_+\s*$/i, '').trim()
      continue
    }
    if (split && /^(legami|connections|connessioni)/i.test(split.lead)) {
      p.connections = split.rest
      continue
    }
    // righe "Etichetta: valore" fuori dalla tabella (schede in elenco)
    const labelled = b.text.match(/^([\p{L} /']{2,40}):\s*(.+)$/u)
    if (labelled && (sub === 'sheet' || (sub === 'intro' && SHEET_FIELD.test(labelled[1])))) {
      applySheetRow(p, labelled[1], labelled[2])
      continue
    }
    if (sub === 'intro' || sub === 'sheet') intro.push(b.text)
  }
  p.intro = intro.join('\n\n')

  // classe, sottoclasse, ascendenza e comunità dalla presentazione e dalle carte
  const cardOf = (kind: AdventurePregenCard['kind']) => p.cards.find((c) => c.kind === kind)
  p.classId ??= classFromText(p.summary) ?? classFromText(`${p.intro}`)
  const subclassCard = cardOf('subclass')
  p.subclass ||= subclassCard?.name ?? p.summary.split(/\s+[—–-]\s+/)[1]?.replace(/\.$/, '').trim() ?? ''
  if (!p.spellcastTrait && subclassCard) {
    const trait = subclassCard.text.match(/(?:tratto da incantatore|spellcast(?: trait)?)\s*:?\s*([\p{L}]+)/iu)
    if (trait) p.spellcastTrait = traitFromText(trait[1]) ?? ''
  }
  p.ancestry ||= ancestryFromText(cardOf('ancestry')?.name ?? '') || ancestryFromText(p.summary)
  p.community ||= communityFromText(cardOf('community')?.name ?? '') || communityFromText(p.summary)

  const hasSheet = Object.keys(p.traits).length > 0 || p.evasion !== null || p.weapons.length > 0 || p.cards.length > 0
  return hasSheet && (p.classId || p.cards.length > 0 || Object.keys(p.traits).length >= 3) ? p : null
}
