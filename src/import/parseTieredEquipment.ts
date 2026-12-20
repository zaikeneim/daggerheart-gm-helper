import type { Armor, Tier, Weapon } from '../types.ts'
import type { PageText } from './parseStatBlocks.ts'
import { cleanLine, slug } from './parseStatBlocks.ts'
import { canonicalRange, canonicalTrait, type BookLang } from './vocab.ts'

/**
 * Equipaggiamento dei modelli di campagna con valori per rango (Hope & Fear, Dark Heart of
 * Andaluria): «Tier 1: d8+1 mag … Tier 4: d8+10 mag». Ogni voce diventa quattro armi o armature,
 * una per rango, come nelle tabelle del manuale base. I nomi e le descrizioni restano nella lingua del PDF.
 */

const TRAIT = 'Agility|Strength|Finesse|Instinct|Presence|Knowledge|Spellcast'
const RANGE = 'Very Close|Very Far|Melee|Close|Far'
const NAME = `[A-ZÀ-Ù][A-Za-zÀ-ÿ0-9'’-]*(?: [A-Za-zÀ-ÿ0-9'’-]+)*?`

const WEAPON_RE = new RegExp(
  `(${NAME})\\s+(${TRAIT})\\s+(${RANGE})\\s+((?:Tier [1-4]:\\s*d\\d+(?:\\s*[+\\-−]\\s*\\d+)?\\s+(?:phy\\/mag|phy|mag)\\s*){4})(One-Handed|Two-Handed)\\s*(.*?)(?=\\s+${NAME}\\s+(?:${TRAIT})\\s+(?:${RANGE})\\s+Tier 1:|$)`,
  'g',
)
const WEAPON_TIER_RE = /Tier ([1-4]):\s*(d\d+(?:\s*[+\-−]\s*\d+)?)\s+(phy\/mag|phy|mag)/g

const ARMOR_RE = new RegExp(
  `(${NAME})\\s+((?:Tier [1-4]:\\s*\\d+\\s*\\/\\s*\\d+\\s*){4})((?:Tier [1-4]:\\s*\\d+\\s*){4})(.*?)(?=\\s+${NAME}\\s+Tier 1:\\s*\\d+\\s*\\/|$)`,
  'g',
)

const SECTION_START = /^The following (primary weapon|secondary weapon|armor) options are also available in this campaign\.?$/i
/** SRD 2.0, meccaniche supplementari ("WESTERN CAMPAIGNS"): tabelle con un titolo semplice, solo nelle pagine con valori per rango */
const SRD_START = /^(Primary Weapon|Secondary Weapon|Armor)s?$/i
const SRD_TIERED = /Tier 1:\s*(?:d\d|\d+\s*\/)/
const SRD_HEADING = /^([A-Z][A-Z &’'-]+ CAMPAIGNS)$/
/** Titolo in maiuscolo di un'altra sezione ("LOOT", "WEAPONS & LOOT") */
const CAPS_HEADING = /^[A-Z][A-Z0-9 &’'-]{3,}$/
/** Fine della tabella: titolo della sezione successiva, piè di pagina, didascalie delle illustrazioni */
const SECTION_END = /^(?:secondary weapons|transformations|\d+ chapter \d+:.*|chapter \d+:.*\d+)$/i
const FRAME_FOOTER = /(?:^\d+\s+)?Chapter \d+:\s*(.+?)(?:\s+\d+)?$/

export interface TieredEquipment {
  weapons: Weapon[]
  armors: Armor[]
}

function feature(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean === '—' || clean === '-' ? '' : clean
}

export function parseTieredEquipment(pages: PageText[], lang: BookLang = 'en'): TieredEquipment {
  const weapons: Weapon[] = []
  const armors: Armor[] = []
  for (const page of pages) {
    const lines = page.text
      .split(/\r?\n/)
      .map((l) => {
        const line = cleanLine(l.replace(/\t/g, ' '))
        if (lang !== 'it') return line
        const start = /^In questa campagna sono disponibili anche le seguenti (armi primarie|armi secondarie|armature)\.?$/i.exec(line)
        if (start) return `The following ${/primarie/i.test(start[1]) ? 'primary weapon' : /secondarie/i.test(start[1]) ? 'secondary weapon' : 'armor'} options are also available in this campaign.`
        if (/^Nome\b/i.test(line)) return 'Name Trait Range Damage Burden Feature'
        return line.replace(/Rango ([1-4]):/g, 'Tier $1:').replace(/\b(Agilità|Forza|Astuzia|Istinto|Presenza|Conoscenza)\s+(Mischia|Prossima|Ravvicinata|Lontana|Remota)\b/g, (_m, t: string, r: string) => `${canonicalTrait(t)} ${canonicalRange(r)}`)
          .replace(/\bf[ií]s\b/g, 'phy').replace(/A una mano/g, 'One-Handed').replace(/A due mani/g, 'Two-Handed').replace(/Capitolo (\d+):/g, 'Chapter $1:').replace(/^Trasformazioni$/i, 'Transformations').replace(/^ARMI SECONDARIE$/i, 'secondary weapons')
      })
      .filter(Boolean)
    // solo le pagine delle meccaniche supplementari dell'SRD, con il titolo "… CAMPAIGNS"
    const srd = !lines.some((l) => SECTION_START.test(l)) && lines.some((l) => SRD_TIERED.test(l)) && lines.some((l) => SRD_HEADING.test(l))
    if (!srd && !lines.some((l) => SECTION_START.test(l))) continue
    const heading = srd ? lines.map((l) => SRD_HEADING.exec(l)?.[1]).find(Boolean) : undefined
    const frame = heading ? heading.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : (lines.map((l) => FRAME_FOOTER.exec(l)?.[1]).find(Boolean) ?? '')
    let kind: 'primary' | 'secondary' | 'armor' | null = null
    let body: string[] = []
    const flush = () => {
      if (!kind) return
      const text = body.join(' ').replace(/\s+/g, ' ').replace(/^Name .*?Feature\s*/, '')
      if (kind === 'armor') {
        for (const m of text.matchAll(ARMOR_RE)) {
          const thresholds = [...m[2].matchAll(/Tier ([1-4]):\s*(\d+)\s*\/\s*(\d+)/g)]
          const scores = [...m[3].matchAll(/Tier ([1-4]):\s*(\d+)/g)]
          for (const t of thresholds) {
            const tier = Number(t[1]) as Tier
            const score = scores.find((s) => s[1] === t[1])
            armors.push({
              id: `imp-armor-${slug(frame || 'frame')}-${slug(m[1])}-t${tier}`,
              name: m[1].trim(),
              tier,
              baseMajor: Number(t[2]),
              baseSevere: Number(t[3]),
              baseScore: Number(score?.[2] ?? 0),
              feature: feature(m[4]),
              source: 'import',
              ...(frame ? { frame } : {}),
            })
          }
        }
      } else {
        for (const m of text.matchAll(WEAPON_RE)) {
          for (const t of m[4].matchAll(WEAPON_TIER_RE)) {
            const tier = Number(t[1]) as Tier
            weapons.push({
              id: `imp-weapon-${slug(frame || 'frame')}-${slug(m[1])}-t${tier}`,
              name: m[1].trim(),
              category: kind,
              tier,
              trait: m[2],
              range: m[3],
              damage: t[2].replace(/\s+/g, '').replace('−', '-'),
              damageType: t[3],
              burden: m[5] === 'Two-Handed' ? 2 : 1,
              feature: feature(m[6]),
              source: 'import',
              ...(frame ? { frame } : {}),
            })
          }
        }
      }
      kind = null
      body = []
    }
    for (const line of lines) {
      const start = SECTION_START.exec(line) ?? (srd ? SRD_START.exec(line) : null)
      if (start) {
        flush()
        const k = start[1].toLowerCase()
        kind = k.startsWith('primary') ? 'primary' : k.startsWith('secondary') ? 'secondary' : 'armor'
        continue
      }
      if (!kind) continue
      if (SECTION_END.test(line) || (srd && CAPS_HEADING.test(line))) flush()
      else body.push(line)
    }
    flush()
  }
  return { weapons, armors }
}
