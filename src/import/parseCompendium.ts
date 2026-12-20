import type { Armor, DomainCard, DomainCardType, LootEntry, LootKind, Tier, Weapon, WeaponCategory } from '../types.ts'
import { cleanLine, slug, type PageText } from './parseStatBlocks.ts'
import { canonicalDamageType, canonicalDomain, canonicalRange, canonicalTrait, IT_CARD_TYPES, titleCaseName, UPPER, type BookLang } from './vocab.ts'

/**
 * Parser del resto del compendio: carte dominio (appendice) e tabelle di
 * armi, armature e bottino (cap. 2). Lavora sul testo estratto pagina per pagina.
 * Le tabulazioni nel testo segnano un cambio di font (es. nome in grassetto → descrizione).
 */

const CAPS_ONLY_RE = new RegExp(`^[${UPPER}0-9 '’:,()&.!\\-–]+$`)
const HAS_CAPS_RE = new RegExp(`[${UPPER}]`)
const FOOTER_RE = /^\d*\s*(Chapter\s+\d+|Appendix|Capitolo\s+\d+|Appendice)\b/
// Didascalie delle illustrazioni incollate a fine riga: "…attack rollsBROADSWORDLONGSWORD"
const GLUED_CAPS_RE = new RegExp(`([a-zà-ù.)\\d])[${UPPER}]{2}[${UPPER} '’-]*$`)

interface Line {
  /** Testo pulito, tabulazioni comprese */
  tabbed: string
  text: string
}

function toLines(pages: PageText[]): Line[] {
  const out: Line[] = []
  for (const p of pages) {
    for (const raw of p.text.split(/\r?\n/)) {
      const tabbed = raw
        .split('\t')
        .map(cleanLine)
        .join('\t')
        .replace(/\t+/g, '\t')
        .replace(GLUED_CAPS_RE, '$1')
        .replace(/\t$/, '')
      const text = tabbed.replace(/\t/g, ' ').replace(/\s+/g, ' ').trim()
      if (!text || FOOTER_RE.test(text)) continue
      out.push({ tabbed, text })
    }
  }
  return out
}

const STARTS_PARAGRAPH = new RegExp(`^[${UPPER}]`)

/** Unisce righe spezzate: a capo dopo fine frase seguita da maiuscola, elenchi puntati su riga propria */
function joinText(lines: string[]): string {
  let out = ''
  for (const line of lines) {
    if (!out) out = line
    else if (line.startsWith('•') || (/[.:!?]$/.test(out) && STARTS_PARAGRAPH.test(line))) out += `\n${line}`
    else out += ` ${line}`
  }
  return out
}

// --- Carte dominio ----------------------------------------------------------

interface CardHeader {
  level: number
  domain: string
  type: DomainCardType
}

interface CardVocab {
  header: (line: string) => CardHeader | null
  /** Prima riga di un'intestazione spezzata su due righe */
  headerStart?: RegExp
  recall: RegExp
  domainHeader: RegExp
  skip: RegExp
}

const CARD_VOCAB: Record<BookLang, CardVocab> = {
  en: {
    header: (line) => {
      const m = line.match(/^Level\s+(\d+)\s+([A-Za-z]+)\s+(Spell|Ability|Grimoire)$/)
      return m ? { level: parseInt(m[1], 10), domain: m[2], type: m[3] as DomainCardType } : null
    },
    recall: /^Recall Cost:\s*(\d+)/,
    domainHeader: /^[A-Z]+ DOMAIN$/,
    skip: /^(APPENDIX|Domain Card reference)$/i,
  },
  it: {
    // "Incantesimo Arcano di Livello 1", "Abilità delle Lame di Livello 3"
    header: (line) => {
      const m = line.match(/^(Incantesimo|Abilità|Grimorio)\s+(.+?)\s+di Livello\s+(\d+)$/i)
      const domain = m && canonicalDomain(m[2])
      return m && domain ? { level: parseInt(m[3], 10), domain, type: IT_CARD_TYPES[m[1].toLowerCase()] } : null
    },
    // niente \b: "à" non è una lettera per le regex senza flag u
    headerStart: /^(Incantesimo|Abilità|Grimorio)(?=\s)/i,
    recall: /^Costo di Richiamo:\s*(\d+)/i,
    // i titoli dei domini; "DOMINIO VEGETALE" è invece il nome di una carta
    domainHeader: /^DOMINIO (DELL['’]ARCANO|DELLE LAME|DELLE OSSA|DEL CODICE|DELLA GRAZIA|DELLA MEZZANOTTE|DELLA SAGGEZZA|DELLO SPLENDORE|DEL VALORE|DEL T\s*ERRORE)$/,
    skip: /^(APPENDICE|Carte Dominio|Questa sezione contiene.*)$/i,
  },
}

export function parseDomainCards(pages: PageText[], lang: BookLang = 'en'): DomainCard[] {
  const v = CARD_VOCAB[lang]
  const lines: string[] = []
  for (const { text } of toLines(pages)) {
    if (v.domainHeader.test(text) || v.skip.test(text)) continue
    const prev = lines[lines.length - 1]
    // intestazione spezzata: "Incantesimo della" / "Mezzanotte di Livello 5", "Grimorio del Codice di" / "Livello 3"
    if (prev && v.headerStart?.test(prev) && !v.header(prev) && v.header(`${prev} ${text}`)) {
      lines[lines.length - 1] = `${prev} ${text}`
      continue
    }
    lines.push(text)
  }

  const starts: { nameStart: number; header: number; parsed: CardHeader }[] = []
  for (let i = 1; i < lines.length; i++) {
    const parsed = v.header(lines[i])
    if (!parsed || !CAPS_ONLY_RE.test(lines[i - 1])) continue
    // un numero di pagina isolato («338») non è la prima riga del nome della carta
    const twoLineName = i >= 2 && CAPS_ONLY_RE.test(lines[i - 2]) && /\p{L}/u.test(lines[i - 2]) && !v.header(lines[i - 2]) && !v.recall.test(lines[i - 2])
    starts.push({ nameStart: twoLineName ? i - 2 : i - 1, header: i, parsed })
  }

  const cards: DomainCard[] = []
  starts.forEach((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1].nameStart : lines.length
    // trattini iniziali: refuso dell'SRD 2.0 («--FOREST SPRITES»)
    const name = titleCaseName(lines.slice(s.nameStart, s.header).join(' ').replace(/^[-–—\s]+/, ''), lang)
    const { level, domain, type } = s.parsed
    let bodyStart = s.header + 1
    let recallCost = 0
    const recall = lines[bodyStart]?.match(v.recall)
    if (recall) {
      recallCost = parseInt(recall[1], 10)
      bodyStart++
    }
    // righe tutte maiuscole residue (intestazioni di pagina) fuori dal testo
    const body = lines.slice(bodyStart, end).filter((l) => !CAPS_ONLY_RE.test(l) || l.length <= 3)
    cards.push({
      id: `imp-card-${slug(domain)}-${slug(name)}`,
      name,
      domain,
      level,
      type,
      recallCost,
      text: joinText(body),
      source: 'import',
    })
  })
  return cards
}

// --- Armi, armature, bottino -----------------------------------------------

type Section = 'none' | 'primary' | 'secondary' | 'armor' | 'items' | 'consumables'

interface EquipmentVocab {
  sections: [RegExp, Section][]
  tier: RegExp
  weaponRow: RegExp
  twoHanded: RegExp
  /** Frammento di nome su riga propria (es. "Improved", "Hammer of", "da Guerra") */
  nameFragment: RegExp
  skip: RegExp
  /** Parola finale di una caratteristica andata a capo da sola (es. "…alla soglia di danno" / "Grave") */
  danglingFeature?: [RegExp, RegExp]
}

const EQUIPMENT_VOCAB: Record<BookLang, EquipmentVocab> = {
  en: {
    sections: [
      [/^primary weapon tables$/i, 'primary'],
      [/^secondary weapon tables$/i, 'secondary'],
      [/^armor tables$/i, 'armor'],
      // "Items"/"Consumables" nei supplementi (Hope & Fear)
      [/^(ITEMS|Items)$/, 'items'],
      [/^(CONSUMABLES|Consumables)$/, 'consumables'],
      [/^(Loot|FULL EXAMPLE OF PLAY)$/, 'none'],
      [/^Using a consumable/, 'none'],
    ],
    tier: /^TIER\s+(\d)\b/,
    weaponRow:
      /^(.*?)\s*(?:\b([1-4])\s+)?\b(Agility|Strength|Finesse|Instinct|Presence|Knowledge|Spellcast)\s+(Melee|Very Close|Close|Far|Very Far)\s+(d\d+(?:\s*[+\-−]\s*\d+)?)\s+(phy(?:\s*(?:or|\/)\s*mag)?|mag(?:\s*(?:or|\/)\s*phy)?)\s+(One-Handed|Two-Handed)\s*(.*)$/i,
    twoHanded: /two/i,
    // lettere accentate nei nomi su due righe ("Ethereal" / "Zweihänder" nell'SRD)
    nameFragment: /^[A-Z][\p{L}\p{N}_'’-]*(?: (?:of|the|and|[A-Z][\p{L}\p{N}_'’-]*))*$/u,
    skip: /^(Name( Tier)?( Trait Range Damage Burden Feature)?|.* Models|Physical Weapons|Magic Weapons|All magic weapons require a Spellcast trait|Base|Thresholds|Score Feature|ROLL LOOT description|Players can choose.*|The GM can make.*|armor available.*)$/i,
  },
  it: {
    sections: [
      [/^tabelle delle armi primarie$/i, 'primary'],
      [/^tabelle delle armi secondarie$/i, 'secondary'],
      [/^tabelle delle armature$/i, 'armor'],
      [/^OGGETTI$/i, 'items'],
      [/^(LE )?SCORTE$/, 'consumables'],
      [/^(Il Bottino|ESEMPIO COMPLETO DI GIOCO)$/i, 'none'],
      [/^USARE UNA SCORTA/, 'none'],
    ],
    tier: /^RANGO\s+(\d)\b/,
    weaponRow:
      /^(.*?)\s*(?:\b([1-4])\s+)?(?<![\p{L}])(Agilità|Forza|Astuzia|Istinto|Presenza|Conoscenza|Tratto da Incantatore|Incantatore)\s+(Mischia|Prossima|Ravvicinata|Lontana|Remota)\s+(d\d+(?:\s*[+\-−]\s*\d+)?)\s+(fis(?:\s*(?:o|\/)\s*mag)?|mag(?:\s*(?:o|\/)\s*fis)?)\s+(A una mano|A due mani)\s*(.*)$/iu,
    twoHanded: /due/i,
    nameFragment: new RegExp(
      `^(?:(?:[${UPPER}][\\p{L}'’-]*|da|di|del|della|delle|dei|degli|dello|a|e|d['’][\\p{L}]+|dell['’][\\p{L}]+)(?: |$))+$`,
      'u',
    ),
    skip: /^(NOME( RANGO)?( TRATTO PORTATA DANNO IMPUGNATURA CARATTERISTICA)?|Modelli con .*|Armi Fisiche|Armi Magiche|Tutte le armi magiche richiedono.*|NOME SOGLIE|BASE|PUNTEGGIO|BASE CARATTERISTICA|TIRO BOTTINO DESCRIZIONE|I giocatori possono scegliere.*|Il GM può rendere.*|.*durante la campagna man mano che i PG salgono di livello\.)$/i,
    danglingFeature: [/sogli[ae] di danno$/i, /^(Grave|Maggiore)\b/],
  },
}

export interface EquipmentResult {
  weapons: Weapon[]
  armors: Armor[]
  loot: LootEntry[]
}

const CONNECTORS = new Set(['of', 'the', 'and'])

/** "Premium Bedroll During downtime…" -> nome "Premium Bedroll", testo "During downtime…" (senza indicazioni di font) */
export function splitLootName(text: string): { name: string; text: string } {
  const words = text.split(/\s+/)
  const isCap = (w: string) => /^[A-Z]/.test(w)
  let i = 0
  for (; i < words.length; i++) {
    const w = words[i]
    if (CONNECTORS.has(w) && i > 0) continue
    if (!isCap(w)) break
    const next = words[i + 1]
    if (i > 0 && next && /^[a-z0-9]/.test(next) && !CONNECTORS.has(next)) break
  }
  const name = words.slice(0, i).join(' ')
  return { name, text: words.slice(i).join(' ') }
}

/**
 * Righe di tabella spezzate: dopo il dado ("Ghostblade Presence Melee d10+7" / "phy or mag One-Handed …",
 * "Lama Spettrale … d10+7 fis o" / "mag A una mano …") o nel tratto ("… 1 Tratto da" / "Incantatore Lontana …")
 */
function mergeSplitRows(lines: Line[]): Line[] {
  const out: Line[] = []
  for (const line of lines) {
    const prev = out[out.length - 1]
    const afterDice = !!prev && /\bd\d+(?:\s*[+\-−]\s*\d+)?(?:\s+(?:phy|fis|mag)\s*(?:or|o|\/))?$/.test(prev.text) && /^(phy|mag|fis)\b/i.test(line.text)
    const inTrait = !!prev && /\bTratto da$/.test(prev.text) && /^Incantatore\b/.test(line.text)
    if (prev && (afterDice || inTrait)) {
      out[out.length - 1] = { tabbed: `${prev.tabbed} ${line.tabbed}`, text: `${prev.text} ${line.text}` }
    } else out.push(line)
  }
  return out
}

export function parseEquipment(pages: PageText[], lang: BookLang = 'en'): EquipmentResult {
  const v = EQUIPMENT_VOCAB[lang]
  const lines = mergeSplitRows(toLines(pages))
  const weapons: Weapon[] = []
  const armors: Armor[] = []
  const loot: LootEntry[] = []

  let section: Section = 'none'
  let tier: Tier = 1
  let pending: string[] = []
  // ultima voce a cui accodare le righe di continuazione
  let appendTo: ((line: string) => void) | null = null
  let lastFeature: (() => string) | null = null
  let lootEntry: { kind: LootKind; roll: number; lines: string[] } | null = null
  let lastRoll = 0

  const flushPending = () => {
    if (pending.length && appendTo) pending.forEach((p) => appendTo!(p))
    pending = []
  }
  const flushLoot = () => {
    if (!lootEntry) return
    const joined = lootEntry.lines.join(' ').replace(/ +/g, ' ').trim()
    // il cambio di font separa il nome dalla descrizione; senza, si deduce dalle maiuscole
    const tab = joined.indexOf('\t')
    const { name, text } =
      tab > 0 ? { name: joined.slice(0, tab).trim(), text: joined.slice(tab + 1).replace(/\s+/g, ' ').trim() } : splitLootName(joined.replace(/\s+/g, ' '))
    if (name) {
      loot.push({ id: `imp-loot-${lootEntry.kind}-${lootEntry.roll}`, kind: lootEntry.kind, roll: lootEntry.roll, name, text, source: 'import' })
    }
    lootEntry = null
  }
  const setSection = (s: Section) => {
    flushPending()
    flushLoot()
    section = s
    appendTo = null
    lastRoll = 0
    tier = 1
  }

  for (const { text: line, tabbed } of lines) {
    const next = v.sections.find(([re]) => re.test(line))
    if (next) {
      setSection(next[1])
      continue
    }
    if (section === 'none') continue

    const tierMatch = line.match(v.tier)
    if (tierMatch) {
      flushPending()
      tier = parseInt(tierMatch[1], 10) as Tier
      appendTo = null
      continue
    }
    // righe tutte maiuscole = didascalie delle illustrazioni (i numeri soli sono righe del bottino)
    if (v.skip.test(line)) continue
    if (CAPS_ONLY_RE.test(line) && HAS_CAPS_RE.test(line)) {
      // didascalia o titolo di riquadro: ciò che segue non continua la voce precedente
      if (section !== 'items' && section !== 'consumables') {
        pending = []
        appendTo = null
      }
      continue
    }

    if (section === 'primary' || section === 'secondary') {
      const m = line.match(v.weaponRow)
      if (m) {
        const name = [...pending, m[1]].join(' ').replace(/\s+/g, ' ').trim()
        pending = []
        // alcune tabelle (sedie a rotelle da combattimento) hanno una colonna Tier
        const rowTier = m[2] ? (parseInt(m[2], 10) as Tier) : tier
        const w: Weapon = {
          id: `imp-wpn-${section}-${rowTier}-${slug(name)}`,
          name,
          category: section as WeaponCategory,
          tier: rowTier,
          trait: canonicalTrait(m[3]),
          range: canonicalRange(m[4]).replace(/\b\w/g, (c) => c.toUpperCase()),
          damage: m[5].replace(/\s/g, '').replace(/[−–]/g, '-'),
          damageType: canonicalDamageType(m[6]),
          burden: v.twoHanded.test(m[7]) ? 2 : 1,
          feature: m[8] === '—' ? '' : m[8],
          source: 'import',
        }
        weapons.push(w)
        appendTo = (l) => (w.feature = w.feature ? `${w.feature} ${l}` : l)
        lastFeature = () => w.feature
      } else if (line.length > 90) {
        // paragrafo introduttivo: le note delle armi stanno in una colonna stretta
        pending = []
        appendTo = null
      } else if (v.danglingFeature && appendTo && pending.length === 0 && v.danglingFeature[0].test(lastFeature?.() ?? '') && v.danglingFeature[1].test(line)) {
        appendTo(line)
      } else if (v.nameFragment.test(line)) {
        // Una continuazione come «di Mischia» non apre un nome nuovo; i frammenti
        // minuscoli dei nomi hanno già il prefisso nella coda pending.
        if (appendTo && pending.length === 0 && /^\p{Ll}/u.test(line)) appendTo(line)
        else pending.push(line)
      } else {
        flushPending()
        appendTo?.(line)
      }
      continue
    }

    if (section === 'armor') {
      const m = line.match(/^(?:(.*?)\s+)?(\d+)\s*\/\s*(\d+)\s+(\d+)(?:\s+(.+))?$/)
      if (m) {
        const name = [...pending, m[1] ?? ''].join(' ').replace(/\s+/g, ' ').trim()
        pending = []
        if (!name) continue
        const a: Armor = {
          id: `imp-armor-${tier}-${slug(name)}`,
          name,
          tier,
          baseMajor: parseInt(m[2], 10),
          baseSevere: parseInt(m[3], 10),
          baseScore: parseInt(m[4], 10),
          feature: !m[5] || m[5] === '—' ? '' : m[5],
          source: 'import',
        }
        armors.push(a)
        appendTo = (l) => (a.feature = `${a.feature} ${l}`.trim())
        lastFeature = () => a.feature
      } else if (v.danglingFeature && appendTo && pending.length === 0 && v.danglingFeature[0].test(lastFeature?.() ?? '') && v.danglingFeature[1].test(line)) {
        appendTo(line)
      } else if (v.nameFragment.test(line)) {
        if (appendTo && pending.length === 0 && /^\p{Ll}/u.test(line)) appendTo(line)
        else pending.push(line)
      } else {
        flushPending()
        appendTo?.(line)
      }
      continue
    }

    // bottino: righe numerate in sequenza 01, 02, … o 1, 2, … nei supplementi (la sequenza evita falsi positivi come "24 hours")
    const row = tabbed.replace(/^\t/, '').match(/^(\d{1,2})(?:\s+([\s\S]*))?$/)
    if (row && parseInt(row[1], 10) === lastRoll + 1) {
      flushLoot()
      lastRoll = parseInt(row[1], 10)
      lootEntry = { kind: section === 'items' ? 'item' : 'consumable', roll: lastRoll, lines: row[2] ? [row[2]] : [] }
      continue
    }
    lootEntry?.lines.push(tabbed)
  }
  setSection('none')
  return { weapons, armors, loot }
}
