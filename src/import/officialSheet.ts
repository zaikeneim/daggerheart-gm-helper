import { DOMAINS, SUBCLASS_EN_TO_IT, TRAITS } from '../rules/constants.ts'
import type { AdventurePregen, Experience, TraitKey } from '../types.ts'
import { ancestryFromText, classFromText, communityFromText } from './adventure/pregens.ts'
import { looseRange } from './adventure/looseStatBlock.ts'
import { canonicalDomain, canonicalTrait } from './vocab.ts'

/**
 * Schede ufficiali compilate (i pregenerati di Darrington Press, come in *The Wish Thief*): il modulo
 * del personaggio con i valori scritti sopra. Il testo esce nell'ordine del modulo, non di lettura:
 * i valori si riconoscono dalla posizione rispetto alle etichette stampate («name», «heritage», i tratti…).
 */

/** Un pezzo di testo della pagina; y cresce verso il basso */
export interface SheetItem {
  x: number
  y: number
  size: number
  text: string
}

const SKILLS = 'sprint leap maneuver lift smash grapple control hide tinker perceive sense navigate charm perform deceive recall analyze comprehend'.split(' ')
/** Etichette delle edizioni italiane Base e Hope & Fear; i valori scritti dal giocatore restano intatti. */
const LABELS_IT: Readonly<Record<string, string>> = {
  nome: 'name', retaggio: 'heritage', pronomi: 'pronouns', sottoclasse: 'subclass', 'classe e sottoclasse': 'subclass',
  livello: 'level', evasione: 'evasion', armatura: 'armor', competenza: 'proficiency', speranza: 'hope', esperienze: 'experience',
  'armatura indossata': 'active armor', 'armi equipaggiate': 'active weapons', 'privilegi di classe': 'class feature',
  'danno e salute': 'damage & health', minore: 'minor', maggiore: 'major', grave: 'severe', 'danno minore': 'minor',
  'danno maggiore': 'major', 'danno grave': 'severe', danno: 'damage', pf: 'hp', oro: 'gold', manciate: 'handfuls',
  sacchi: 'bags', forzieri: 'chest', inventario: 'inventory', 'arma in inventario': 'inventory weapon',
  primaria: 'primary', secondaria: 'secondary', caratteristica: 'feature', 'tratto e portata': 'trait & range',
  'dadi e tipo di danno': 'damage dice & type', 'soglie di base': 'base thresholds', 'punteggio di base': 'base score',
  agilità: 'agility', forza: 'strength', astuzia: 'finesse', istinto: 'instinct', presenza: 'presence', conoscenza: 'knowledge',
}
const sheetLabel = (text: string) => {
  const key = text.trim().toLowerCase().replace(/\s+/g, ' ')
  return Object.hasOwn(LABELS_IT, key) ? LABELS_IT[key] : key
}
/** Scritte del modulo vuoto: non sono valori */
const TEMPLATE = new Set([
  'name', 'heritage', 'pronouns', 'subclass', 'level', 'evasion', 'armor', 'proficiency', 'hope', 'experience', 'active armor', 'active weapons',
  'class feature', 'damage & health', 'minor', 'major', 'severe', 'damage', 'stress', 'hp', 'gold', 'handfuls', 'bags', 'chest', 'inventory',
  'inventory weapon', 'primary', 'secondary', 'feature', 'trait & range', 'damage dice & type', 'base thresholds', 'base score',
  'mark 1 hp', 'mark 2 hp', 'mark 3 hp', 'start at 10', 'spend a hope to utilize an experience or help an ally.', 'add your current level to your damage thresholds.',
  ...TRAITS.map((t) => t.nameEn.toLowerCase()),
  ...SKILLS,
  'scattare', 'saltare', 'destreggiarsi', 'sollevare', 'colpire', 'afferrare', 'mantenere il', 'sangue freddo',
  'mantenere il sangue freddo', 'nascondersi', 'usare uno strumento', 'percepire', 'intuire', 'orientarsi',
  'affascinare', 'esibirsi', 'ingannare', 'ricordare', 'analizzare', 'comprendere',
  'marcate 1 pf', 'marcate 2 pf', 'marcate 3 pf', 'inizia a 10', 'inizia a 12',
  'spendete una speranza per usare un’esperienza o aiutare un alleato',
  'aggiungete il vostro livello attuale alle soglie di danno.',
])
const isTemplate = (text: string) => TEMPLATE.has(sheetLabel(text)) || /^daggerheart\s*©/i.test(text.trim())

/** Le etichette che rendono una pagina una scheda del personaggio */
const SHEET_LABELS = ['damage & health', 'active weapons', 'class feature', 'experience', 'heritage', 'evasion']

export function isOfficialSheet(items: SheetItem[]): boolean {
  const texts = new Set(items.map((i) => sheetLabel(i.text)))
  return SHEET_LABELS.every((l) => texts.has(l))
}

interface Line {
  x: number
  y: number
  text: string
}

/** Pezzi di testo in righe (stessa altezza), da sinistra a destra */
function toLines(items: SheetItem[]): Line[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: { y: number; items: SheetItem[] }[] = []
  for (const it of sorted) {
    const last = lines[lines.length - 1]
    if (last && Math.abs(it.y - last.y) <= 3) last.items.push(it)
    else lines.push({ y: it.y, items: [it] })
  }
  return lines.map((l) => {
    const parts = l.items.sort((a, b) => a.x - b.x)
    return { x: parts[0].x, y: l.y, text: parts.map((p) => p.text.trim()).join(' ').replace(/\s+/g, ' ').trim() }
  })
}

/** "Rally: Once per session…" e le righe che seguono → privilegi con nome */
function featuresOf(lines: Line[]): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = []
  for (const l of lines) {
    const m = l.text.match(/^([A-Z][^:]{1,40}):\s*(.*)$/)
    if (m) out.push({ name: m[1].trim(), text: m[2].trim() })
    else if (/^[\p{Lu}][\p{Lu}\s&’'-]+$/u.test(l.text)) out.push({ name: l.text, text: '' })
    else if (out.length) out[out.length - 1].text = `${out[out.length - 1].text} ${l.text}`.trim()
  }
  return out
}

const NUMBER = /^[+\-−]?\d+$/
const num = (s: string) => parseInt(s.replace('−', '-'), 10)

/** Le schede ufficiali compilate nelle pagine di un PDF (le pagine delle carte, solo immagini, si saltano) */
export function officialSheetsInPages(pages: SheetItem[][]): AdventurePregen[] {
  return pages.flatMap((items, i) => {
    const p = parseOfficialSheet(items, `sheet-${i + 1}`)
    return p ? [p] : []
  })
}

export function parseOfficialSheet(items: SheetItem[], id: string): AdventurePregen | null {
  if (!isOfficialSheet(items)) return null
  // l'etichetta più in alto con quel testo (le sezioni delle armi ripetono «NAME» e «PRIMARY» più piccoli)
  const label = (text: string, minSize = 0) =>
    items.filter((i) => sheetLabel(i.text) === text && i.size >= minSize).sort((a, b) => a.y - b.y)[0] as SheetItem | undefined
  const values = items.filter((i) => i.text.trim() && !isTemplate(i.text))
  const within = (pred: (i: SheetItem) => boolean) => values.filter(pred).sort((a, b) => a.y - b.y || a.x - b.x)
  const joined = (list: SheetItem[]) => list.map((i) => i.text.trim()).join(' ').replace(/\s+/g, ' ').trim()

  const nameL = label('name')
  const pronounsL = label('pronouns')
  const heritageL = label('heritage')
  const subclassL = label('subclass')
  const levelL = label('level')
  const right = levelL ? levelL.x - 10 : Infinity
  const band = (l: SheetItem | undefined, from: number, to: number) => (l ? within((i) => i.y >= l.y && i.y <= l.y + 14 && i.x >= from && i.x < to) : [])

  const name = nameL ? joined(band(nameL, nameL.x, pronounsL?.x ?? right)) : ''
  if (!name) return null
  const pronouns = pronounsL ? joined(band(pronounsL, pronounsL.x, right)) : ''
  const heritage = heritageL ? joined(band(heritageL, heritageL.x, subclassL?.x ?? right)) : ''
  const subclass = subclassL ? joined(band(subclassL, subclassL.x, right)) : ''
  const levelValue = levelL ? within((i) => NUMBER.test(i.text.trim()) && Math.abs(i.x - levelL.x) <= 25 && i.y >= levelL.y - 25 && i.y <= levelL.y + 5)[0] : undefined

  // classe in grande in alto a sinistra, i domini subito sotto
  const classItem = within((i) => i.size >= 14 && i.y < 70 && i.x < 200)[0]
  const domainsItem = classItem ? within((i) => i.y > classItem.y + 4 && i.y < classItem.y + 25 && i.x < 200)[0] : undefined
  // "GRACE & CODEX", "Valor & BLADE": nomi inglesi in maiuscole qualsiasi
  const domainKey = (d: string) => DOMAINS.find((x) => x.toLowerCase() === d.trim().toLowerCase()) ?? canonicalDomain(d) ?? d.trim()
  const domains = domainsItem ? domainsItem.text.split(/\s*(?:&|,|\be\b)\s*/i).map(domainKey).filter(Boolean) : []

  // tratti: un numero sotto ogni etichetta, assegnato alla colonna più vicina
  const traitLabels = TRAITS.map((t) => ({ key: t.key, l: label(t.nameEn.toLowerCase()) })).filter((t): t is { key: TraitKey; l: SheetItem } => !!t.l)
  const traits: Partial<Record<TraitKey, number>> = {}
  if (traitLabels.length) {
    const rowY = traitLabels[0].l.y
    for (const v of within((i) => NUMBER.test(i.text.trim()) && i.y > rowY + 8 && i.y < rowY + 45)) {
      const nearest = [...traitLabels].sort((a, b) => Math.abs(v.x - a.l.x - 16) - Math.abs(v.x - b.l.x - 16))[0]
      if (traits[nearest.key] === undefined) traits[nearest.key] = num(v.text.trim())
    }
  }

  // Evasione e Armatura: il numero sopra l'etichetta
  const above = (l: SheetItem | undefined) => (l ? within((i) => NUMBER.test(i.text.trim()) && Math.abs(i.x - l.x - 10) <= 20 && i.y >= l.y - 25 && i.y < l.y)[0] : undefined)
  const evasion = above(label('evasion'))
  const armorScore = above(label('armor'))
  // soglie: il numero a sinistra di «major» e di «severe» (già con il livello)
  const leftOf = (l: SheetItem | undefined) => (l ? within((i) => NUMBER.test(i.text.trim()) && i.y >= l.y && i.y <= l.y + 15 && i.x >= l.x - 55 && i.x < l.x)[0] : undefined)
  const major = leftOf(label('major'))
  const severe = leftOf(label('severe'))

  const hopeL = label('hope')
  const experienceL = label('experience')
  const classFeatureL = label('class feature')
  const goldL = label('gold')
  const leftColumn = (from: number, to: number) => toLines(within((i) => i.x < 280 && i.y > from && i.y < to))

  const experiences: Experience[] = experienceL
    ? leftColumn(experienceL.y + 4, goldL?.y ?? experienceL.y + 120).flatMap((l) => {
        const m = l.text.match(/^(.+?)\s*([+\-−]\s*\d+)$/)
        return m ? [{ name: m[1].trim(), bonus: num(m[2].replace(/\s+/g, '')) }] : []
      })
    : []
  const hopeFeatures = hopeL && experienceL ? featuresOf(leftColumn(hopeL.y + 4, experienceL.y - 4)) : []
  const classFeatures = classFeatureL ? featuresOf(leftColumn(classFeatureL.y + 4, Infinity)) : []

  // colonna di destra: armi, armatura, inventario
  const primaryL = label('primary', 7.5)
  const secondaryL = label('secondary', 7.5)
  const armorL = label('active armor')
  const inventoryL = label('inventory')
  const inventoryWeaponL = label('inventory weapon')
  const rightColumn = (from: number, to: number) => within((i) => i.x >= 280 && i.y > from && i.y < to)
  const weapon = (slot: 'primary' | 'secondary', from: SheetItem | undefined, to: number): AdventurePregen['weapons'][number] | null => {
    if (!from) return null
    const zone = rightColumn(from.y + 4, to)
    const first = zone[0]
    if (!first) return null
    const row = zone.filter((i) => Math.abs(i.y - first.y) <= 3)
    const nameItem = row.find((i) => i.x < 390)
    const traitRange = row.find((i) => i.x >= 390 && i.x < 480)?.text ?? ''
    const damage = row.find((i) => i.x >= 480)?.text ?? ''
    if (!nameItem) return null
    const [trait = '', range = ''] = traitRange.split('/').map((s) => s.trim())
    const dmg = damage.match(/(\d*d\d+(?:\s*[+\-−]\s*\d+)?)\s*(phy|mag)?/i)
    return {
      slot,
      name: nameItem.text.trim(),
      trait: canonicalTrait(trait),
      range: looseRange(range),
      damage: dmg ? dmg[1].replace(/\s+/g, '').replace('−', '-').replace(/^\d+d/, 'd') : '',
      damageType: /mag/i.test(dmg?.[2] ?? '') ? 'mag' : 'phy',
      feature: toLines(zone.filter((i) => i.y > first.y + 3)).map((l) => l.text).join(' '),
    }
  }
  const weapons = [weapon('primary', primaryL, secondaryL?.y ?? Infinity), weapon('secondary', secondaryL, armorL?.y ?? Infinity)].filter((w): w is NonNullable<typeof w> => !!w)

  let armor: AdventurePregen['armor'] = null
  if (armorL) {
    const zone = rightColumn(armorL.y + 4, inventoryL?.y ?? armorL.y + 90)
    const first = zone[0]
    if (first) {
      const row = zone.filter((i) => Math.abs(i.y - first.y) <= 3)
      const th = row.map((i) => i.text.match(/^(\d+)\s*\/\s*(\d+)$/)).find(Boolean)
      const score = row.find((i) => i.x > first.x + 150 && NUMBER.test(i.text.trim()) && !/\//.test(i.text))
      armor = {
        // "None": senza armatura, ma con le soglie e il punteggio scritti sul modulo
        name: /^(none|nessuna)$/i.test(first.text.trim()) ? 'Senza armatura' : first.text.trim(),
        baseMajor: th ? parseInt(th[1], 10) : null,
        baseSevere: th ? parseInt(th[2], 10) : null,
        baseScore: score ? num(score.text.trim()) : null,
        feature: toLines(zone.filter((i) => i.y > first.y + 3)).map((l) => l.text).join(' '),
      }
    }
  }
  const inventory = inventoryL ? toLines(rightColumn(inventoryL.y + 4, inventoryWeaponL?.y ?? Infinity)).map((l) => l.text) : []

  const level = levelValue ? num(levelValue.text.trim()) : 1
  return {
    id,
    name,
    summary: [heritage, classItem?.text ? `${classItem.text.trim().charAt(0)}${classItem.text.trim().slice(1).toLowerCase()}` : '', subclass].filter(Boolean).join(' · '),
    intro: '',
    classId: classItem ? classFromText(classItem.text) : null,
    // nomi ufficiali italiani, come nel resto dell'app ("Troubadour" → "Trovatore")
    subclass: SUBCLASS_EN_TO_IT[subclass] ?? subclass,
    ancestry: ancestryFromText(heritage),
    community: communityFromText(heritage),
    pronouns,
    level,
    // la Competenza sul modulo è fatta di cerchi da annerire: al livello 1 vale 1
    proficiency: level >= 8 ? 4 : level >= 5 ? 3 : level >= 2 ? 2 : 1,
    traits,
    evasion: evasion ? num(evasion.text.trim()) : null,
    armorScore: armorScore ? num(armorScore.text.trim()) : null,
    thresholds: major && severe ? { major: num(major.text.trim()), severe: num(severe.text.trim()) } : null,
    hp: null,
    stress: null,
    hope: null,
    spellcastTrait: '',
    experiences,
    weapons,
    armor,
    inventory,
    gold: '',
    domains,
    features: [...hopeFeatures.map((f) => ({ name: f.name, tag: 'Speranza', text: f.text })), ...classFeatures.map((f) => ({ name: f.name, tag: '', text: f.text }))],
    cards: [],
    question: '',
    connections: '',
  }
}
