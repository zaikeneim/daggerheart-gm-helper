import type { AdversaryTemplate, AdversaryType, CampaignLocation, CampaignNpc, EnvironmentTemplate, EnvironmentType, Feature, FeatureKind, RandomTable, Tier } from '../types.ts'
import { ADVERSARY_TYPES } from './constants.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Luoghi in Markdown: un formato semplice da scrivere a mano o da importare (.md).
 *
 *   # Nome del luogo
 *   > Sottotitolo facoltativo
 *   - Rango: 1
 *   - Temi: Rigoglioso, Antico
 *   Paragrafi di presentazione…
 *
 *   ## Sezione            (Tratti distintivi, Principi del GM, Punti di riferimento, Insediamenti,
 *                          Fazioni, Momenti di Speranza, Momenti di Paura, Voci, Bottino,
 *                          Avversari, Ambienti, o qualsiasi altro titolo)
 *   ### Voce
 *   - Etichetta: valore    (subito dopo il titolo: dati brevi)
 *   Testo, > citazioni, elenchi «- …» (un paragrafo che finisce con «:» li intitola)
 *   #### Sottovoce         (dettagli, PNG, caratteristiche degli avversari)
 *
 * Un elenco numerato «1. …» diventa una tabella da tirare (d4, d6, d8, d10, d12, d20).
 * Una voce con «Motivazione» è un PNG; nelle sezioni Avversari e Ambienti le voci diventano
 * schede per il compendio.
 */

export type LocationSectionKind =
  | 'distinctions'
  | 'principles'
  | 'landmarks'
  | 'settlements'
  | 'factions'
  | 'hope'
  | 'fear'
  | 'rumors'
  | 'loot'
  | 'adversaries'
  | 'environments'
  | 'other'

export interface LocationFact {
  label: string
  value: string
}

export type LocationBlock = { type: 'p'; text: string } | { type: 'quote'; text: string } | { type: 'list'; label?: string; items: string[] } | { type: 'table'; label?: string; items: string[] }

export interface LocationEntry {
  title: string
  facts: LocationFact[]
  blocks: LocationBlock[]
  children: LocationEntry[]
}

export interface LocationSection {
  title: string
  kind: LocationSectionKind
  blocks: LocationBlock[]
  entries: LocationEntry[]
}

export interface LocationDoc {
  name: string
  tagline: string
  facts: LocationFact[]
  blocks: LocationBlock[]
  sections: LocationSection[]
}

/** Minuscole senza accenti, per riconoscere titoli ed etichette */
export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .trim()
}

const SECTION_KINDS: [LocationSectionKind, RegExp][] = [
  ['distinctions', /^(tratti distintivi|distinzioni|caratteristiche|distinctions)/],
  ['principles', /^(principi del gm|principi|gm principles)/],
  ['landmarks', /^(punti di riferimento|luoghi notevoli|luoghi d'interesse|landmarks)/],
  ['settlements', /^(insediamenti|centri abitati|settlements)/],
  ['factions', /^(fazioni|factions)/],
  ['hope', /^(momenti di speranza|moments of hope)/],
  ['fear', /^(momenti di paura|moments of fear)/],
  ['rumors', /^(voci|dicerie|rumors)/],
  ['loot', /^(bottino|loot)/],
  ['adversaries', /^(avversari|adversaries)/],
  ['environments', /^(ambienti|environments)/],
]

export function sectionKind(title: string): LocationSectionKind {
  const folded = foldText(title)
  return SECTION_KINDS.find(([, re]) => re.test(folded))?.[0] ?? 'other'
}

/** Un dato breve: «Etichetta: valore» con un'etichetta corta */
const FACT_RE = /^[-*]\s+(?:\*\*)?([^:*]{1,40}?)(?:\*\*)?:\s*(.+)$/

interface Builder {
  blocks: LocationBlock[]
  /** I dati si leggono solo in testa, prima del testo */
  facts?: LocationFact[]
}

/** Divide il testo di un livello in blocchi (paragrafi, citazioni, elenchi, tabelle) */
function readBlocks(lines: string[], target: Builder): void {
  let para: string[] = []
  let list: { kind: 'list' | 'table'; items: string[]; label?: string } | null = null
  let factsOpen = target.facts !== undefined
  const flushPara = () => {
    if (!para.length) return
    const text = para.join(' ').trim()
    para = []
    if (!text) return
    if (text.startsWith('>')) target.blocks.push({ type: 'quote', text: text.replace(/^>\s?/, '').replace(/\s>\s?/g, ' ') })
    else target.blocks.push({ type: 'p', text })
  }
  const flushList = () => {
    if (!list) return
    target.blocks.push(list.kind === 'list' ? { type: 'list', label: list.label, items: list.items } : { type: 'table', label: list.label, items: list.items })
    list = null
  }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) {
      flushPara()
      // una riga vuota chiude l'elenco solo se poi non riprende
      continue
    }
    const fact = factsOpen ? FACT_RE.exec(line) : null
    if (fact && target.facts) {
      target.facts.push({ label: fact[1].trim(), value: fact[2].trim() })
      continue
    }
    factsOpen = false
    const bullet = /^[-*•]\s+(.*)$/.exec(line)
    const numbered = /^(\d{1,2})[.)]\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      const kind = numbered ? 'table' : 'list'
      const text = (bullet?.[1] ?? numbered?.[2] ?? '').trim()
      if (!list || list.kind !== kind) {
        flushList()
        // «Potreste trovare:» prima dell'elenco ne diventa il titolo
        let label: string | undefined
        if (!para.length) {
          const last = target.blocks[target.blocks.length - 1]
          if (last?.type === 'p' && last.text.endsWith(':') && last.text.length <= 60) {
            target.blocks.pop()
            label = last.text.slice(0, -1).trim()
          }
        } else if (para.length === 1 && para[0].trim().endsWith(':') && para[0].length <= 60) {
          label = para[0].trim().slice(0, -1)
          para = []
        }
        flushPara()
        list = { kind, items: [], label }
      }
      list.items.push(text)
      continue
    }
    // continuazione di una voce d'elenco su più righe (rientrata)
    if (list && /^\s{2,}\S/.test(raw) && list.items.length) {
      list.items[list.items.length - 1] += ` ${line}`
      continue
    }
    flushList()
    if (line.startsWith('>') && para.length && !para[0].startsWith('>')) flushPara()
    if (!line.startsWith('>') && para.length && para[0].startsWith('>')) flushPara()
    para.push(line)
  }
  flushPara()
  flushList()
}

interface RawNode {
  level: number
  title: string
  lines: string[]
  children: RawNode[]
}

/** Albero dei titoli: # → ## → ### → #### */
function outline(md: string): RawNode {
  const root: RawNode = { level: 0, title: '', lines: [], children: [] }
  const stack: RawNode[] = [root]
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(raw.trim())
    if (h) {
      const node: RawNode = { level: h[1].length, title: h[2], lines: [], children: [] }
      while (stack.length > 1 && stack[stack.length - 1].level >= node.level) stack.pop()
      stack[stack.length - 1].children.push(node)
      stack.push(node)
    } else {
      stack[stack.length - 1].lines.push(raw)
    }
  }
  return root
}

function toEntry(node: RawNode): LocationEntry {
  const b: Builder = { blocks: [], facts: [] }
  readBlocks(node.lines, b)
  return { title: node.title, facts: b.facts ?? [], blocks: b.blocks, children: node.children.map(toEntry) }
}

export function parseLocationMarkdown(md: string): LocationDoc {
  const root = outline(md)
  // il primo «#» è il nome; senza, i «##» stanno direttamente sotto la radice
  const top = root.children.find((c) => c.level === 1)
  const head = top ?? root
  const sectionsNodes = top ? [...top.children, ...root.children.filter((c) => c !== top)] : root.children
  const intro: Builder = { blocks: [], facts: [] }
  const headLines = [...(top ? [] : root.lines), ...head.lines]
  // il sottotitolo è la prima citazione in testa
  let tagline = ''
  const firstQuote = headLines.findIndex((l) => l.trim().startsWith('>'))
  const firstText = headLines.findIndex((l) => l.trim() && !l.trim().startsWith('>'))
  if (firstQuote >= 0 && (firstText < 0 || firstQuote < firstText)) {
    tagline = headLines[firstQuote].trim().replace(/^>\s?/, '')
    headLines.splice(firstQuote, 1)
  }
  readBlocks(headLines, intro)
  const sections: LocationSection[] = sectionsNodes.map((node) => {
    const b: Builder = { blocks: [] }
    readBlocks(node.lines, b)
    return { title: node.title, kind: sectionKind(node.title), blocks: b.blocks, entries: node.children.map(toEntry) }
  })
  return { name: top?.title.trim() ?? '', tagline, facts: intro.facts ?? [], blocks: intro.blocks, sections }
}

/** Un Markdown con un titolo e almeno due sezioni tipiche dei luoghi */
export function looksLikeLocation(md: string): boolean {
  if (!/^#\s+\S/m.test(md)) return false
  const kinds = new Set([...md.matchAll(/^##\s+(.+)$/gm)].map((m) => sectionKind(m[1])).filter((k) => k !== 'other'))
  return kinds.size >= 2
}

/** Luogo nuovo dal suo testo: il nome viene dal titolo, altrimenti dal nome del file */
export function newLocation(id: string, markdown: string, fileName?: string, now = Date.now()): CampaignLocation {
  const name = parseLocationMarkdown(markdown).name || fileName?.replace(/\.(md|markdown|txt)$/i, '') || t('Luogo senza nome')
  return { id, name, markdown, fileName, notes: '', createdAt: now }
}

export function factValue(facts: LocationFact[], ...labels: string[]): string | undefined {
  const wanted = labels.map(foldText)
  return facts.find((f) => wanted.includes(foldText(f.label)))?.value
}

export function locationTier(doc: LocationDoc): Tier | null {
  const n = Number(/\d/.exec(factValue(doc.facts, 'rango', 'tier') ?? '')?.[0])
  return n >= 1 && n <= 4 ? (n as Tier) : null
}

/** Una voce è un PNG se dice cosa vuole e chi è (una fazione può avere una motivazione) */
export function isNpc(entry: LocationEntry): boolean {
  const wants = factValue(entry.facts, 'motivazione', 'motive', 'obiettivo') !== undefined
  return wants && factValue(entry.facts, 'difficolta', 'difficulty', 'chi', 'esperienze', 'esperienza', 'experience') !== undefined
}

/** Tutti i PNG del luogo, anche dentro fazioni e insediamenti */
export function locationNpcs(doc: LocationDoc): { entry: LocationEntry; where: string }[] {
  const out: { entry: LocationEntry; where: string }[] = []
  const walk = (entries: LocationEntry[], where: string) => {
    for (const e of entries) {
      if (isNpc(e)) out.push({ entry: e, where })
      walk(e.children, isNpc(e) ? where : e.title)
    }
  }
  for (const s of doc.sections) if (s.kind !== 'adversaries' && s.kind !== 'environments') walk(s.entries, s.title)
  return out
}

/** Testo semplice dei blocchi (per descrizioni e note) */
export function blocksText(blocks: LocationBlock[]): string {
  return blocks
    .map((b) => (b.type === 'p' || b.type === 'quote' ? b.text : `${b.label ? `${b.label}: ` : ''}${b.items.join('; ')}`))
    .join('\n\n')
}

export function npcFromEntry(entry: LocationEntry, id: string, where: string): CampaignNpc {
  const difficulty = Number(/\d+/.exec(factValue(entry.facts, 'difficolta', 'difficulty') ?? '')?.[0])
  const who = factValue(entry.facts, 'chi', 'chi è', 'ascendenza', 'origine')
  const exp = factValue(entry.facts, 'esperienze', 'esperienza', 'experience')
  const other = entry.facts.filter((f) => !['motivazione', 'motive', 'obiettivo', 'difficolta', 'difficulty', 'chi', 'chi e', 'esperienze', 'esperienza', 'experience'].includes(foldText(f.label)))
  return {
    id,
    name: entry.title,
    description: [who, blocksText(entry.blocks)].filter(Boolean).join(' — '),
    motivation: factValue(entry.facts, 'motivazione', 'motive', 'obiettivo') ?? '',
    difficulty: Number.isFinite(difficulty) && difficulty > 0 ? difficulty : null,
    ally: false,
    shared: false,
    features: [],
    notes: [where && t('Luogo: {where}', { where }), exp && t('Esperienze: {exp}', { exp }), ...other.map((f) => `${f.label}: ${f.value}`)].filter(Boolean).join('\n'),
  }
}

/** Dadi validi per una tabella con n righe */
export function tableDie(n: number): number | null {
  return [4, 6, 8, 10, 12, 20].includes(n) ? n : null
}

/** Tabelle da tirare: elenchi numerati di tutto il luogo, con titolo */
export function locationTables(doc: LocationDoc): { title: string; items: string[] }[] {
  const out: { title: string; items: string[] }[] = []
  const add = (blocks: LocationBlock[], title: string) => {
    for (const b of blocks) if (b.type === 'table' && b.items.length > 1) out.push({ title: b.label || title, items: b.items })
  }
  add(doc.blocks, doc.name)
  const walk = (entries: LocationEntry[]) => {
    for (const e of entries) {
      add(e.blocks, e.title)
      walk(e.children)
    }
  }
  for (const s of doc.sections) {
    add(s.blocks, s.title)
    walk(s.entries)
  }
  return out
}

export function randomTableFrom(title: string, items: string[], id: string, place: string): RandomTable {
  return {
    id,
    name: `${place}: ${title}`,
    die: items.length,
    entries: items.map((text, i) => ({ from: i + 1, to: i + 1, text })),
    afterRest: false,
    note: t('Dal luogo «{place}»', { place }),
  }
}

// --- Avversari e ambienti -----------------------------------------------------

const RANGE_IT: [RegExp, string][] = [
  [/^(mischia|melee)/, 'Melee'],
  [/^(prossima|molto vicin|very close)/, 'Very Close'],
  [/^(ravvicinata|vicin|close)/, 'Close'],
  [/^(lontana|far)/, 'Far'],
  [/^(remota|molto lontana|very far)/, 'Very Far'],
]

function rangeOf(s: string): string {
  const folded = foldText(s)
  return RANGE_IT.find(([re]) => re.test(folded))?.[1] ?? s.trim()
}

function featureKind(s: string): FeatureKind {
  const folded = foldText(s)
  if (/^(azione|action)/.test(folded)) return 'Action'
  if (/^(reazione|reaction)/.test(folded)) return 'Reaction'
  return 'Passive'
}

/** «Nome — Azione · 1 Paura» */
function parseFeature(entry: LocationEntry): Feature {
  const [name, rest = ''] = entry.title.split(/\s+[—–-]\s+/, 2)
  const fear = /(\d+)\s*paur|fear\s*(\d+)|paura\s*(\d+)/i.exec(rest)
  const prompts = entry.blocks.filter((b) => b.type === 'quote').map((b) => (b as { text: string }).text)
  const text = blocksText(entry.blocks.filter((b) => b.type !== 'quote'))
  const f: Feature = { name: name.trim(), kind: featureKind(rest), text }
  const cost = Number(fear?.[1] ?? fear?.[2] ?? fear?.[3])
  if (cost > 0) f.fearCost = cost
  if (prompts.length) f.prompts = prompts.join(' ')
  return f
}

const slug = (s: string) =>
  foldText(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export function locationAdversaries(doc: LocationDoc, locationId: string): AdversaryTemplate[] {
  const tier = locationTier(doc) ?? 1
  return doc.sections
    .filter((s) => s.kind === 'adversaries')
    .flatMap((s) => s.entries)
    .map((e): AdversaryTemplate => {
      const f = (...l: string[]) => factValue(e.facts, ...l) ?? ''
      const num = (...l: string[]) => Number(/-?\d+/.exec(f(...l))?.[0] ?? NaN)
      const typeText = foldText(f('tipo', 'type'))
      const type = (ADVERSARY_TYPES.find((entry) => foldText(entry.name) === typeText || entry.type.toLowerCase() === typeText)?.type ?? 'Standard') as AdversaryType
      const [major, severe] = (f('soglie', 'thresholds').match(/\d+/g) ?? []).map(Number)
      // «Corna · Mischia · 1d8+6 fis»
      const weapon = f('arma', 'attacco base', 'weapon').split(/\s*[·|,]\s*/)
      const dmg = weapon.find((w) => /\d*d\d/.test(w)) ?? ''
      const tierN = Number(/\d/.exec(f('rango', 'tier'))?.[0])
      return {
        id: `loc~${locationId}~adv-${slug(e.title)}`,
        name: e.title,
        tier: (tierN >= 1 && tierN <= 4 ? tierN : tier) as Tier,
        type,
        description: blocksText(e.blocks),
        motives: f('motivazioni e tattiche', 'motivazioni', 'motives & tactics', 'tattiche'),
        difficulty: num('difficolta', 'difficulty') || 10,
        major: Number.isFinite(major) ? major : null,
        severe: Number.isFinite(severe) ? severe : null,
        hp: num('pf', 'punti ferita', 'hp') || 1,
        stress: num('stress') || 0,
        atk: num('attacco', 'atk', 'modificatore') || 0,
        attackName: weapon[0] && !/\d*d\d/.test(weapon[0]) ? weapon[0] : t('Attacco'),
        range: rangeOf(weapon.find((w) => RANGE_IT.some(([re]) => re.test(foldText(w)))) ?? 'Mischia'),
        damage: dmg.replace(/\s*(fis\w*|mag\w*|phy|physical|magic)\s*$/i, '').trim(),
        damageType: /mag/i.test(dmg) ? 'mag' : 'phy',
        experiences: f('esperienze', 'esperienza', 'experience')
          .split(/\s*[,;]\s*/)
          .map((x) => /^(.*?)\s*([+-]\d+)$/.exec(x))
          .filter((m): m is RegExpExecArray => !!m)
          .map((m) => ({ name: m[1], bonus: Number(m[2]) })),
        features: e.children.map(parseFeature),
        source: 'custom',
      }
    })
}

const ENV_TYPES: [RegExp, EnvironmentType][] = [
  [/^(esplorazione|exploration)/, 'Exploration'],
  [/^(sociale|contesto sociale|social)/, 'Social'],
  [/^(attraversamento|traversal)/, 'Traversal'],
  [/^(evento|event)/, 'Event'],
]

export function locationEnvironments(doc: LocationDoc, locationId: string): EnvironmentTemplate[] {
  const tier = locationTier(doc) ?? 1
  return doc.sections
    .filter((s) => s.kind === 'environments')
    .flatMap((s) => s.entries)
    .map((e): EnvironmentTemplate => {
      const f = (...l: string[]) => factValue(e.facts, ...l) ?? ''
      const tierN = Number(/\d/.exec(f('rango', 'tier'))?.[0])
      const d = Number(/\d+/.exec(f('difficolta', 'difficulty'))?.[0])
      return {
        id: `loc~${locationId}~env-${slug(e.title)}`,
        name: e.title,
        tier: (tierN >= 1 && tierN <= 4 ? tierN : tier) as Tier,
        type: ENV_TYPES.find(([re]) => re.test(foldText(f('tipo', 'type'))))?.[1] ?? 'Exploration',
        description: blocksText(e.blocks),
        impulses: f('impulsi', 'impulses'),
        difficulty: d > 0 ? d : null,
        potentialAdversaries: f('avversari potenziali', 'potential adversaries', 'avversari'),
        features: e.children.map(parseFeature),
        source: 'custom',
      }
    })
}

/** Modello vuoto per un luogo nuovo */
export function locationTemplate(name: string): string {
  return `# ${name}
> Una frase che riassume il luogo

- Rango: 1
- Temi: …
- Concetto: …

Presentazione del luogo per il GM.

## Tratti distintivi
### Primo tratto
Cosa rende unico il luogo.

Potreste trovare:
- un'immagine
- un suono
- un odore

## Principi del GM
### Un principio
Come condurre le scene qui.

## Punti di riferimento
### Un luogo notevole
- Dato curioso: …

Descrizione.

## Fazioni
### Una fazione
Chi sono e cosa vogliono.

#### Nome del PNG
- Chi: origine, comunità, pronomi — tre aggettivi
- Esperienze: Qualcosa +2
- Difficoltà: 12
- Motivazione: cosa vuole

Aspetto e modi.

## Momenti di Speranza
1. …
2. …
3. …
4. …
5. …
6. …

## Momenti di Paura
1. …
2. …
3. …
4. …
5. …
6. …

## Voci
- …
`
}
