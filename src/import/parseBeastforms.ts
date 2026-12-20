import type { Beastform, BeastformAttack, Tier, TraitKey } from '../types.ts'
import type { PageText } from './parseStatBlocks.ts'
import { cleanLine, slug } from './parseStatBlocks.ts'

/**
 * Forme Bestiali del Druido, dalle pagine della classe (edizione italiana e inglese):
 *
 *   RANGO 1 / TIER 1
 *   NOME DELLA FORMA
 *   (esempi di animali)
 *   Tratto +1 | Evasione +2            Trait +1 | Evasion +2
 *   Mischia, Tratto, d6+1 fisico       Melee Trait d6+1 phy
 *   Vantaggio: verbo, verbo            Gain advantage on: verb, verb
 *   Privilegio: testo…
 *
 * Le Bestie Leggendarie e Mitiche (privilegio «Evoluto»/«Evolved») e gli Ibridi hanno regole
 * proprie in `rules/beastform.ts`; qui se ne riconosce solo il tipo.
 */

const TRAITS: Record<string, TraitKey> = {
  agilità: 'agility',
  agility: 'agility',
  forza: 'strength',
  strength: 'strength',
  astuzia: 'finesse',
  finesse: 'finesse',
  istinto: 'instinct',
  instinct: 'instinct',
  presenza: 'presence',
  presence: 'presence',
  conoscenza: 'knowledge',
  knowledge: 'knowledge',
}
const RANGES: Record<string, string> = { mischia: 'Melee', prossima: 'Very Close', ravvicinata: 'Close', lontana: 'Far', remota: 'Very Far', melee: 'Melee', 'very close': 'Very Close', close: 'Close', far: 'Far', 'very far': 'Very Far' }

const START = /^(?:OPZIONI DI FORMA BESTIALE|BEASTFORM OPTIONS)$/i
const END = /^(?:DOMANDE SUL BACKGROUND|BACKGROUND QUESTIONS|SOTTOCLASSI\b.*|.*SUBCLASSES)$/i
const TIER = /^(?:RANGO|TIER)\s+([1-4])$/i
const FOOTER = /^(?:\d+\s*)?(?:Capitolo|Chapter)\s+\d+:\s*.+?(?:\s*\d+)?$/i
const NAME = /^[A-ZÀ-ÖØ-Ý][A-ZÀ-ÖØ-Ý’' -]{3,}$/
const STATS = /^(\p{L}+)\s*\+(\d+)\s*\|\s*(?:Evasione|Evasion)\s*\+(\d+)$/u
const ATTACK_IT = /^(Mischia|Prossima|Ravvicinata|Lontana|Remota),\s*(\p{L}+),\s*(d\d+(?:\s*[+−-]\s*\d+)?)\s*(fisico|magico)?$/iu
const ATTACK_EN = /^(Melee|Very Close|Close|Far|Very Far)\s+(\p{L}+)\s+(d\d+(?:\s*[+−-]\s*\d+)?)\s*(phy|mag)?$/iu
// a volte il tratto viene prima della portata: «Strength Melee d12+10 phy»
const ATTACK_EN_SWAPPED = /^(\p{L}+)\s+(Melee|Very Close|Close|Far|Very Far)\s+(d\d+(?:\s*[+−-]\s*\d+)?)\s*(phy|mag)?$/iu
const ADVANTAGE = /^(?:Vantaggio|Gain advantage on):\s*(.*)$/i
const FEATURE = /^([A-ZÀ-ÖØ-Ý][\p{L}’' -]{1,40}):\s*(.*)$/u
const EVOLVED = /^(?:Evoluto|Evolved)$/i
const HYBRID = /^(?:Privilegio dell[’']ibrido|Hybrid Features?)$/i

const SMALL = new Set(['di', 'del', 'della', 'dei', 'degli', 'delle', 'in', 'a', 'e', 'da', 'dal', 'of', 'the', 'and', 'in'])

/** «CACCIATORE IN BRANCO» → «Cacciatore in Branco» */
export function titleCase(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

/** Unisce una riga al testo: le parole spezzate con il trattino si ricompongono */
function append(text: string, line: string): string {
  if (!text) return line
  if (/[\p{L}]-$/u.test(text) && /^\p{Ll}/u.test(line)) return text.slice(0, -1) + line
  return `${text} ${line}`
}

interface Draft {
  name: string
  tier: Tier
  examples: string
  trait: TraitKey | null
  traitBonus: number
  evasion: number
  attack: BeastformAttack | null
  advantages: string
  features: { name: string; text: string }[]
  /** Dove va la prossima riga di continuazione */
  into: 'examples' | 'advantages' | 'feature' | null
}

function finish(d: Draft): Beastform {
  const kind = d.features.some((f) => EVOLVED.test(f.name)) ? 'evolved' : d.features.some((f) => HYBRID.test(f.name)) ? 'hybrid' : 'standard'
  const name = titleCase(d.name)
  return {
    id: `imp-beastform-${slug(name)}`,
    source: 'import',
    name,
    tier: d.tier,
    examples: d.examples.replace(/^\(|\)$/g, '').replace(/,?\s*(?:ecc|etc)\.?$/i, '').trim(),
    trait: d.trait,
    traitBonus: d.traitBonus,
    evasion: d.evasion,
    attack: d.attack,
    advantages: d.advantages
      .split(',')
      .map((a) => a.trim().replace(/\.$/, ''))
      .filter(Boolean),
    features: d.features.map((f) => ({ name: f.name, text: f.text.trim() })),
    kind,
  }
}

export function parseBeastforms(pages: PageText[]): Beastform[] {
  const lines = pages.flatMap((p) => p.text.split('\n').map(cleanLine)).filter(Boolean)
  const start = lines.findIndex((l) => START.test(l))
  if (start < 0) return []
  const out: Beastform[] = []
  let tier: Tier | null = null
  let draft: Draft | null = null
  const close = () => {
    if (draft) out.push(finish(draft))
    draft = null
  }

  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]
    if (FOOTER.test(line)) continue
    if (END.test(line)) break
    const t = TIER.exec(line)
    if (t) {
      close()
      tier = Number(t[1]) as Tier
      continue
    }
    if (!tier) continue
    if (NAME.test(line) && lines[i + 1]?.startsWith('(')) {
      close()
      draft = { name: line, tier, examples: '', trait: null, traitBonus: 0, evasion: 0, attack: null, advantages: '', features: [], into: 'examples' }
      continue
    }
    const d = draft as Draft | null
    if (!d) continue
    if (d.into === 'examples' && !d.examples.endsWith(')')) {
      d.examples = append(d.examples, line)
      if (d.examples.endsWith(')')) d.into = null
      continue
    }
    const stats = STATS.exec(line)
    if (stats && TRAITS[stats[1].toLowerCase()]) {
      d.trait = TRAITS[stats[1].toLowerCase()]
      d.traitBonus = Number(stats[2])
      d.evasion = Number(stats[3])
      d.into = null
      continue
    }
    const straight = ATTACK_IT.exec(line) ?? ATTACK_EN.exec(line)
    const swapped = straight ? null : ATTACK_EN_SWAPPED.exec(line)
    const attack = straight
      ? { range: straight[1], trait: straight[2], damage: straight[3], type: straight[4] }
      : swapped
        ? { range: swapped[2], trait: swapped[1], damage: swapped[3], type: swapped[4] }
        : null
    if (attack && TRAITS[attack.trait.toLowerCase()]) {
      d.attack = {
        range: RANGES[attack.range.toLowerCase()],
        trait: TRAITS[attack.trait.toLowerCase()],
        damage: attack.damage.replace(/\s+/g, '').replace('−', '-'),
        damageType: attack.type && /^mag/i.test(attack.type) ? 'mag' : 'phy',
      }
      d.into = null
      continue
    }
    const adv = ADVANTAGE.exec(line)
    if (adv) {
      d.advantages = adv[1]
      d.into = 'advantages'
      continue
    }
    const feature = FEATURE.exec(line)
    if (feature) {
      d.features.push({ name: feature[1].trim(), text: feature[2] })
      d.into = 'feature'
      continue
    }
    if (line.startsWith('•') && d.features.length) {
      const f = d.features[d.features.length - 1]
      f.text = `${f.text}\n${line}`
      continue
    }
    if (d.into === 'advantages') d.advantages = append(d.advantages, line)
    else if (d.into === 'feature' && d.features.length) {
      const f = d.features[d.features.length - 1]
      f.text = append(f.text, line)
    }
  }
  close()
  return out
}
