import type { AdversaryType, DomainCardType, EnvironmentType, FeatureKind } from '../types.ts'

/**
 * Lingua del manuale da importare. I dati vengono sempre salvati con le chiavi
 * interne inglesi (tipi, tratti, portate, domini): l'interfaccia le traduce.
 * I testi (nomi, descrizioni, caratteristiche) restano nella lingua del manuale.
 */
export type BookLang = 'en' | 'it'

/** Maiuscole accentate e apostrofo tipografico, per le regex sui titoli in maiuscolo */
export const UPPER = 'A-ZÀÁÈÉÌÍÒÓÙÚ'

const lower = (s: string) => s.toLowerCase().trim()

export const IT_ADVERSARY_TYPES: Record<string, AdversaryType> = {
  bruto: 'Bruiser',
  orda: 'Horde',
  condottiero: 'Leader',
  seguace: 'Minion',
  tiratore: 'Ranged',
  sicario: 'Skulk',
  controparte: 'Social',
  solitario: 'Solo',
  'avversario base': 'Standard',
  supporto: 'Support',
}

export const IT_ENVIRONMENT_TYPES: Record<string, EnvironmentType> = {
  esplorazione: 'Exploration',
  'contesto sociale': 'Social',
  attraversamento: 'Traversal',
  evento: 'Event',
}

export const IT_FEATURE_KINDS: Record<string, FeatureKind> = { passiva: 'Passive', azione: 'Action', reazione: 'Reaction' }

const IT_RANGES: Record<string, string> = {
  mischia: 'Melee',
  prossima: 'Very Close',
  ravvicinata: 'Close',
  lontana: 'Far',
  remota: 'Very Far',
}

const IT_TRAITS: Record<string, string> = {
  agilità: 'Agility',
  forza: 'Strength',
  astuzia: 'Finesse',
  istinto: 'Instinct',
  presenza: 'Presence',
  conoscenza: 'Knowledge',
  incantatore: 'Spellcast',
  'tratto da incantatore': 'Spellcast',
}

export const IT_CARD_TYPES: Record<string, DomainCardType> = { incantesimo: 'Spell', abilità: 'Ability', grimorio: 'Grimoire' }

/** Portata del manuale → chiave interna ("Ravvicinata" → "Close"); le portate inglesi restano uguali */
export function canonicalRange(s: string): string {
  return IT_RANGES[lower(s)] ?? s
}

export function canonicalTrait(s: string): string {
  const t = IT_TRAITS[lower(s)]
  if (t) return t
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

/** "fis" → "phy", "fis o mag" → "phy/mag" */
export function canonicalDamageType(s: string): string {
  const t = lower(s).replace(/\bfis\b/g, 'phy')
  return /\b(o|or)\b/.test(t) || t.includes('/') ? 'phy/mag' : t
}

/**
 * Dominio dal testo italiano della carta ("della Mezzanotte", "delle Lame", "Arcano")
 * alla chiave interna. Restituisce null se non riconosciuto.
 */
export function canonicalDomain(s: string): string | null {
  const w = lower(s)
    .replace(/^(dell['’]|della|dello|delle|degli|dei|del|di)\s*/, '')
    .trim()
  const table: [RegExp, string][] = [
    [/^arcan/, 'Arcana'],
    [/^lam/, 'Blade'],
    [/^oss/, 'Bone'],
    [/^codic/, 'Codex'],
    [/^grazi/, 'Grace'],
    [/^mezzanott/, 'Midnight'],
    [/^saggezz/, 'Sage'],
    [/^splendor/, 'Splendor'],
    [/^valor/, 'Valor'],
    [/^t\s*error/, 'Dread'],
  ]
  return table.find(([re]) => re.test(w))?.[1] ?? null
}

// Parole minuscole nei titoli (nomi di avversari, carte, frame…)
const SMALL_WORDS: Record<BookLang, Set<string>> = {
  en: new Set(['of', 'the', 'and', 'a', 'an', 'to', 'in', 'on', 'for']),
  it: new Set([
    'di', 'del', 'della', 'dello', 'delle', 'dei', 'degli', 'da', 'dal', 'dalla', 'dalle', 'dai', 'dagli',
    'e', 'ed', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'in', 'nel', 'nella', 'nelle', 'nei',
    'con', 'per', 'su', 'sul', 'sulla', 'tra', 'fra', 'a', 'al', 'alla', 'alle', 'ai', 'agli', 'o',
  ]),
}

/** "LUOGOTENENTE DEI COLTELLI SEGHETTATI" → "Luogotenente dei Coltelli Seghettati"; "DELL’ABISSO" → "dell’Abisso" */
export function titleCaseName(caps: string, lang: BookLang): string {
  const small = SMALL_WORDS[lang]
  return caps
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      if (i > 0 && small.has(w)) return w
      // "dell’abisso" → "dell’Abisso", "l’era" → "L’Era", "d’ossidiana" → "d’Ossidiana"
      const elided = w.match(/^([a-z]+['’])(.+)$/)
      if (lang === 'it' && elided && /^(l|d|dell|nell|all|sull|dall|un|quest)['’]$/.test(elided[1])) {
        const head = i > 0 ? elided[1] : elided[1].charAt(0).toUpperCase() + elided[1].slice(1)
        return head + elided[2].charAt(0).toUpperCase() + elided[2].slice(1)
      }
      return (
        w
          .replace(/(^|[-(:])(\p{Ll})/gu, (_m, p: string, c: string) => p + c.toUpperCase())
          // dopo l'apostrofo solo se segue una parola ("O'Brien"), non il genitivo ("Nature's")
          .replace(/(['’])(\p{Ll})(?=\p{Ll})/gu, (_m, p: string, c: string) => p + c.toUpperCase())
      )
    })
    .join(' ')
}

/**
 * Pulizia del testo del manuale italiano, pagina per pagina:
 * - sillabazione a fine riga ("gioca-" / "tori le…" → "giocatori" / "le…")
 * - legature "ff" spezzate dall'estrazione ("Eff razione" → "Effrazione")
 */
export function normalizeItalianPage(text: string): string {
  return text
    .replace(/([\p{L}])-\n([\p{Ll}]+)[ \t]*/gu, '$1$2\n')
    .replace(/ff (?=\p{Ll})/gu, 'ff')
}

const IT_WORDS = new Set(['il', 'lo', 'la', 'gli', 'le', 'che', 'di', 'del', 'della', 'un', 'una', 'per', 'con', 'non', 'è', 'sono', 'chi', 'cosa', 'quale', 'quali', 'perché', 'come', 'dove', 'suo', 'sua', 'nel', 'nella'])
const EN_WORDS = new Set(['the', 'and', 'of', 'to', 'is', 'are', 'what', 'who', 'why', 'which', 'how', 'where', 'does', 'did', 'with', 'for', 'that', 'this', 'her', 'his', 'their', 'in', 'on'])

/** Lingua di un testo qualunque dalle parole più comuni; null se il testo è troppo corto per dirlo */
export function guessLang(text: string): BookLang | null {
  let it = 0
  let en = 0
  for (const word of text.toLocaleLowerCase().match(/\p{L}+/gu) ?? []) {
    if (IT_WORDS.has(word)) it++
    if (EN_WORDS.has(word)) en++
  }
  if (Math.max(it, en) < 3) return null
  return it >= en ? 'it' : 'en'
}
