import { DOMAIN_IT, DOMAINS } from '../rules/constants.ts'
import {
  blocksText,
  factValue,
  foldText,
  locationAdversaries,
  locationEnvironments,
  locationTables,
  newLocation,
  npcFromEntry,
  parseLocationMarkdown,
  randomTableFrom,
  type LocationBlock,
  type LocationEntry,
  type LocationFact,
} from '../rules/locations.ts'
import type { AdversaryTemplate, Armor, CampaignFrame, CampaignLocation, CampaignNpc, DomainCard, EnvironmentTemplate, Faction, FrameSectionKey, LootEntry, RandomTable, Tier, Weapon } from '../types.ts'
import { type DocBlock, splitLeadIn } from './adventure/docBlocks.ts'
import { canonicalDamageType, canonicalDomain, canonicalRange, canonicalTrait, IT_CARD_TYPES } from './vocab.ts'

/**
 * Campagna in un solo documento (Markdown, Word o PDF): i titoli principali dividono le parti
 * («Campagna: Nome», «Luogo: …», «Avventura: …», «Personaggi», «PNG», «Fazioni», «Avversari»,
 * «Ambienti», «Carte dominio», «Oggetti», «Armi», «Armature», «Tabelle»). Ogni parte va al
 * lettore che l'app usa già per quel contenuto; la musica non viaggia nei documenti.
 */

export type BundlePartKind =
  | 'campaign'
  | 'location'
  | 'adventure'
  | 'pcs'
  | 'npcs'
  | 'factions'
  | 'adversaries'
  | 'environments'
  | 'cards'
  | 'loot'
  | 'weapons'
  | 'armors'
  | 'tables'
  | 'notes'

/** L'ordine conta: «Personaggi non giocanti» prima di «Personaggi» */
const PART_PATTERNS: [BundlePartKind, RegExp][] = [
  ['npcs', /^(png|personaggi non giocanti|npcs?|non-player characters)\b/],
  ['campaign', /^(campagna|campaign|modello di campagna|campaign frame)\b/],
  ['location', /^(luogo|luoghi|location|locations|regione|region)\b/],
  ['adventure', /^(avventur[ae]|adventures?|crisi|crisis)\b/],
  ['pcs', /^(personaggi|pg|schede|characters|player characters)\b/],
  ['factions', /^(fazioni|factions)\b/],
  ['adversaries', /^(avversari|bestiario|adversaries|bestiary)\b/],
  ['environments', /^(ambienti|environments)\b/],
  ['cards', /^(carte dominio|carte|domain cards|cards)\b/],
  ['loot', /^(oggetti|bottino|consumabili|loot|items|consumables)\b/],
  ['weapons', /^(armi|weapons)\b/],
  ['armors', /^(armature|armor|armour)\b/],
  ['tables', /^(tabelle|tabelle casuali|tables|random tables)\b/],
]

export function partKind(title: string): BundlePartKind | null {
  const t = foldText(title)
  return PART_PATTERNS.find(([, re]) => re.test(t))?.[0] ?? null
}

/** «Luogo: Sablewood» → «Sablewood»; senza nome resta il titolo */
function partName(title: string): string {
  if (!partKind(title)) return title.trim()
  const m = /^[^:—–]+[:—–]\s*(.+)$/.exec(title.trim())
  return (m ? m[1] : title).trim()
}

export interface BundlePart {
  kind: BundlePartKind
  /** Titolo come scritto nel documento */
  title: string
  name: string
  /** La parte come documento a sé: il suo titolo è «# nome», i sottotitoli salgono di livello */
  markdown: string
  /** La gerarchia della crisi è narrativa: le sezioni restano consultabili come scene. */
  sectionScenes?: true
}

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/

/** Divide il documento nelle sue parti. Il livello delle parti è il primo che ne contiene una riconosciuta. */
export function splitCampaignParts(md: string): BundlePart[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const headings = lines.map((l) => HEADING_RE.exec(l.trim())).map((m) => (m ? { level: m[1].length, text: m[2] } : null))
  const partLevel = [1, 2].find((lv) => headings.some((h) => h?.level === lv && partKind(h.text))) ?? 1
  const narrative = narrativeCampaign(md)
  const parts: { kind: BundlePartKind | null; title: string; lines: string[] }[] = []
  let current: (typeof parts)[number] | null = null
  const intro: string[] = []
  lines.forEach((line, i) => {
    const h = headings[i]
    if (h && h.level <= partLevel) {
      current = { kind: h.level === partLevel ? partKind(h.text) : null, title: h.text, lines: [] }
      parts.push(current)
      return
    }
    // i sottotitoli salgono: le voci della parte diventano «##», «###»…
    const shifted = h ? `${'#'.repeat(Math.max(2, h.level - partLevel + 1))} ${h.text}` : line
    if (current) current.lines.push(shifted)
    else intro.push(line)
  })
  // un titolo non riconosciuto prima delle altre parti è il nome della campagna
  let campaignSeen = parts.some((p) => p.kind === 'campaign')
  return parts.map((p, i) => {
    let kind: BundlePartKind = p.kind ?? 'notes'
    if (!p.kind && !campaignSeen && parts.slice(0, i).every((x) => !x.kind)) {
      kind = 'campaign'
      campaignSeen = true
    }
    const name = kind === 'campaign' || kind === 'location' || kind === 'adventure' ? partName(p.title) : p.title
    const body = i === 0 && intro.some((l) => l.trim()) ? [...intro, ...p.lines] : p.lines
    return { kind, title: p.title, name, markdown: [`# ${name}`, ...body].join('\n').trim(), ...(narrative && kind === 'adventure' ? { sectionScenes: true as const } : {}) }
  })
}

/** Sessione zero e più crisi distinguono una campagna aperta da un singolo scenario. */
function narrativeCampaign(md: string): boolean {
  const top = [...md.matchAll(/^#{1,2}\s+(.+)$/gm)].map((m) => foldText(m[1]))
  return top.some((h) => /^(?:sessione|session)\s+zero\b/.test(h))
    && (top.filter((h) => /^(crisi|crisis)\s*[:—–-]/.test(h)).length >= 2 || top.some((h) => /\bbibbia (?:della )?campagna\b|\bcampaign bible\b/.test(h)))
}

/**
 * Un documento è una campagna se dichiara «Campagna: …» accanto ad altre parti, o se ha almeno tre
 * parti diverse ai titoli di primo livello. Un'avventura con le sue sezioni «## PNG», «## Luoghi» non lo è.
 */
export function looksLikeCampaign(md: string): boolean {
  const headings = md
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => HEADING_RE.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ level: m[1].length, text: m[2], kind: partKind(m[2]) }))
  const top = new Set(headings.filter((h) => h.level === 1 && h.kind).map((h) => h.kind))
  const declared = headings.some((h) => h.level <= 2 && h.kind === 'campaign')
  const all = new Set(headings.filter((h) => h.level <= 2 && h.kind).map((h) => h.kind))
  return (declared && all.size >= 2) || top.size >= 3 || narrativeCampaign(md)
}

// --- Dal documento al Markdown ---------------------------------------------------------

/** Blocchi di Word o PDF → Markdown, per usare gli stessi lettori dei file .md */
export function blocksToMarkdown(blocks: DocBlock[]): string {
  return blocks
    .map((b) => {
      if (b.kind === 'heading') return `${'#'.repeat(b.level)} ${b.text}`
      if (b.kind === 'table') return b.rows.map((r) => `| ${r.join(' | ')} |`).join('\n')
      const split = splitLeadIn(b.text, b.leadIn)
      const text = split ? `**${split.lead}.** ${split.rest}` : b.text
      return b.style === 'readAloud' ? text.split('\n').map((l) => `> ${l}`).join('\n') : text
    })
    .join('\n\n')
}

// --- Voci con dati ------------------------------------------------------------------------

/** Le voci («## Nome» con «- Etichetta: valore») di una parte */
export function partEntries(part: BundlePart): LocationEntry[] {
  const body = part.markdown.split('\n').slice(1)
  // le voci vanno al terzo livello, sotto una sezione fittizia, come nei luoghi
  const shifted = body.map((l) => {
    const h = HEADING_RE.exec(l.trim())
    return h ? `${'#'.repeat(Math.min(6, h[1].length + 1))} ${h[2]}` : l
  })
  return parseLocationMarkdown(['# _', `## ${part.title}`, ...shifted].join('\n')).sections[0]?.entries ?? []
}

const num = (s: string | undefined) => {
  const m = /-?\d+/.exec(s ?? '')
  return m ? Number(m[0]) : NaN
}

const tierOf = (s: string | undefined, fallback: Tier = 1): Tier => {
  const n = num(s)
  return (n >= 1 && n <= 4 ? n : fallback) as Tier
}

const slug = (s: string) =>
  foldText(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'x'

function domainOf(s: string): string {
  // chiave interna («Arcana»), nome italiano dell'app («Terrore») o forma del manuale («della Mezzanotte»)
  const exact = DOMAINS.find((d) => foldText(d) === foldText(s) || foldText(DOMAIN_IT[d] ?? '') === foldText(s))
  return exact ?? canonicalDomain(s) ?? s.trim()
}

export function cardFromEntry(e: LocationEntry, idBase: string): DomainCard {
  const f = (...l: string[]) => factValue(e.facts, ...l) ?? ''
  const typeText = foldText(f('tipo', 'type'))
  const type = IT_CARD_TYPES[typeText] ?? (/spell|incant/.test(typeText) ? 'Spell' : /grim/.test(typeText) ? 'Grimoire' : 'Ability')
  const level = num(f('livello', 'level'))
  const recall = num(f('richiamo', 'costo di richiamo', 'recall', 'recall cost'))
  return {
    id: `${idBase}~card-${slug(e.title)}`,
    name: e.title,
    domain: domainOf(f('dominio', 'domain')),
    level: Number.isFinite(level) ? level : 1,
    type,
    recallCost: Number.isFinite(recall) ? recall : 0,
    text: blocksText(e.blocks),
    source: 'custom',
  }
}

export function lootFromEntry(e: LocationEntry, idBase: string): LootEntry {
  const f = (...l: string[]) => factValue(e.facts, ...l) ?? ''
  const consumable = /consum/.test(foldText(f('tipo', 'type'))) || /^consumabile/i.test(blocksText(e.blocks))
  const roll = num(f('tiro', 'roll', 'risultato'))
  return {
    id: `${idBase}~loot-${slug(e.title)}`,
    kind: consumable ? 'consumable' : 'item',
    roll: Number.isFinite(roll) ? roll : 0,
    name: e.title,
    text: blocksText(e.blocks).replace(/^(Oggetto|Consumabile)\.\s*/i, ''),
    source: 'custom',
  }
}

/** «Agilità · Mischia · d10+1 fis · una mano» oppure i singoli dati */
export function weaponFromEntry(e: LocationEntry, idBase: string): Weapon {
  const f = (...l: string[]) => factValue(e.facts, ...l) ?? ''
  const stats = f('statistiche', 'stats')
    .split(/\s*[·|]\s*/)
    .filter(Boolean)
  const damageStat = stats.find((s) => /\d*d\d/.test(s)) ?? ''
  const damage = (f('danno', 'damage') || damageStat).replace(/\s*(fis\w*|mag\w*|phy|physical|magic)\s*$/i, '').trim()
  const typeWord = f('tipo di danno', 'damage type') || /(fis|mag|phy)\w*\s*(o\s*mag\w*)?$/i.exec(damageStat)?.[0] || 'fis'
  const hands = foldText(f('impugnatura', 'mani', 'burden') || stats.find((s) => /man[oi]|hand/i.test(s)) || '')
  const category = foldText(f('categoria', 'tipo', 'category'))
  return {
    id: `${idBase}~weapon-${slug(e.title)}`,
    name: e.title,
    category: /second/.test(category) ? 'secondary' : 'primary',
    tier: tierOf(f('rango', 'tier') || /rango\s*(\d)/i.exec(category)?.[1]),
    trait: canonicalTrait(f('tratto', 'trait') || stats[0] || 'Agility'),
    range: canonicalRange(f('portata', 'range') || stats[1] || 'Melee'),
    damage,
    damageType: canonicalDamageType(typeWord),
    burden: /due|two|2/.test(hands) ? 2 : 1,
    feature: blocksText(e.blocks),
    source: 'custom',
  }
}

export function armorFromEntry(e: LocationEntry, idBase: string): Armor {
  const f = (...l: string[]) => factValue(e.facts, ...l) ?? ''
  const [major, severe] = (f('soglie base', 'soglie', 'thresholds', 'base thresholds').match(/\d+/g) ?? []).map(Number)
  const score = num(f('punteggio base', 'punteggio', 'base score', 'armatura'))
  return {
    id: `${idBase}~armor-${slug(e.title)}`,
    name: e.title,
    tier: tierOf(f('rango', 'tier') || /rango\s*(\d)/i.exec(f('tipo', 'type'))?.[1]),
    baseMajor: major || 0,
    baseSevere: severe || 0,
    baseScore: Number.isFinite(score) ? score : 0,
    feature: blocksText(e.blocks),
    source: 'custom',
  }
}

// --- Modello di campagna --------------------------------------------------------------------

const FRAME_TITLES: [FrameSectionKey, RegExp][] = [
  ['pitch', /^(presentazione|pitch|la proposta)/],
  ['overview', /^(panoramica|overview|il mondo|ambientazione)/],
  ['communities', /^(comunita|communities)/],
  ['ancestries', /^(discendenze|origini|ancestries)/],
  ['classes', /^(classi|classes)/],
  ['playerPrinciples', /^(principi dei giocatori|principi del giocatore|player principles)/],
  ['gmPrinciples', /^(principi del gm|gm principles)/],
  ['distinctions', /^(elementi distintivi|tratti distintivi|distinctions)/],
  ['incitingIncident', /^(evento scatenante|incidente scatenante|inciting incident)/],
  ['mechanics', /^(meccaniche|special mechanics|mechanics)/],
]

const listOf = (s: string | undefined) =>
  (s ?? '')
    .split(/\s*[,;]\s*/)
    .map((x) => x.trim())
    .filter(Boolean)

/** Etichette dei dati in testa al modello (senza accenti, minuscole) */
const FRAME_FACT_LABELS = new Set([
  'tono', 'tono e atmosfera', 'tone', 'tone & feel',
  'temi', 'themes',
  'pietre di paragone', 'ispirazioni', 'touchstones',
  'complessita', 'livello di complessita', 'complexity', 'complexity rating',
  'autori', 'autore', 'designers',
  'sottotitolo', 'tagline',
])

/**
 * «Complessità: 2; Autori: …; Sottotitolo: …» → un dato per ogni etichetta nota, anche senza «- »
 * e anche se i dati stanno sulla stessa riga. Null se il testo non comincia con un'etichetta nota.
 */
export function inlineFrameFacts(text: string): LocationFact[] | null {
  const clean = text.replace(/\*\*/g, '').replace(/^[-*•]\s+/, '').trim()
  const cuts: { at: number; end: number; label: string }[] = []
  for (const m of clean.matchAll(/(\p{L}[\p{L} &']*):/gu)) {
    const head = m[1].trimEnd()
    const words = head.split(/\s+/)
    // «Il GM del tavolo Sottotitolo:» → l'etichetta è la coda più lunga riconosciuta
    for (let k = 0; k < words.length; k++) {
      const label = words.slice(k).join(' ')
      if (!FRAME_FACT_LABELS.has(foldText(label))) continue
      cuts.push({ at: m.index + head.length - label.length, end: m.index + m[0].length, label })
      break
    }
  }
  if (!cuts.length || cuts[0].at !== 0) return null
  return cuts
    .map((c, i) => ({ label: c.label, value: clean.slice(c.end, cuts[i + 1]?.at ?? clean.length).replace(/[;\s]+$/, '').trim() }))
    .filter((f) => f.value)
}

/** Complessità come numero («2») o come pallini («••») */
function complexityOf(s: string | undefined): number {
  const n = num(s)
  return Number.isFinite(n) ? n : ((s ?? '').match(/[•●]/g) ?? []).length
}

/**
 * Il modello di campagna dalla parte «Campagna»: dati in testa (Tono, Temi, Pietre di paragone,
 * Complessità, Autori, Sottotitolo) e sezioni con i titoli del manuale. Null se non c'è nulla oltre al nome.
 * I dati si riconoscono anche scritti come testo semplice o uniti su una riga con «;».
 */
export function frameFromPart(part: BundlePart, id: string): { frame: CampaignFrame | null; notes: string } {
  const doc = parseLocationMarkdown(part.markdown)
  const facts: LocationFact[] = doc.facts.flatMap((f) => inlineFrameFacts(`${f.label}: ${f.value}`) ?? [f])
  // paragrafi ed elenchi in testa fatti solo di dati: sono dati, non presentazione
  const introBlocks = doc.blocks.filter((b: LocationBlock) => {
    const lines = b.type === 'p' ? [b.text] : b.type === 'list' ? b.items : []
    const found = lines.map(inlineFrameFacts)
    if (!lines.length || found.some((f) => !f)) return true
    facts.push(...found.flatMap((f) => f ?? []))
    return false
  })
  const fact = (...l: string[]) => factValue(facts, ...l)
  const sections: Partial<Record<FrameSectionKey, string>> = {}
  const questions: string[] = []
  const notes: string[] = []
  const sectionText = (s: (typeof doc.sections)[number]) => {
    const own = blocksText(s.blocks)
    const entries = s.entries.map((e) => `### ${e.title}\n\n${blocksText(e.blocks)}`)
    return [own, ...entries].filter(Boolean).join('\n\n')
  }
  for (const s of doc.sections) {
    const t = foldText(s.title)
    if (/^(domande|sessione zero|session zero)/.test(t)) {
      questions.push(...s.blocks.flatMap((b) => (b.type === 'list' || b.type === 'table' ? b.items : [])), ...s.entries.map((e) => e.title))
      continue
    }
    const key = FRAME_TITLES.find(([, re]) => re.test(t))?.[0]
    if (key) sections[key] = sectionText(s)
    else notes.push(`## ${s.title}\n\n${sectionText(s)}`)
  }
  const intro = blocksText(introBlocks)
  if (intro && !sections.pitch) sections.pitch = intro
  const tone = listOf(fact('tono', 'tono e atmosfera', 'tone', 'tone & feel'))
  const themes = listOf(fact('temi', 'themes'))
  const touchstones = listOf(fact('pietre di paragone', 'ispirazioni', 'touchstones'))
  const hasFrame = Object.keys(sections).length > 0 || tone.length + themes.length + touchstones.length + questions.length > 0
  if (!hasFrame) return { frame: null, notes: notes.join('\n\n') }
  const complexity = complexityOf(fact('complessita', 'livello di complessita', 'complexity', 'complexity rating'))
  return {
    frame: {
      id,
      name: doc.name || part.name,
      tagline: doc.tagline || fact('sottotitolo', 'tagline') || '',
      designers: fact('autori', 'autore', 'designers') ?? '',
      complexity: complexity >= 1 && complexity <= 4 ? complexity : 1,
      toneFeel: tone,
      themes,
      touchstones,
      sections,
      sessionZeroQuestions: questions,
      source: 'custom',
    },
    notes: notes.join('\n\n'),
  }
}

// --- Tutto il documento -----------------------------------------------------------------------

export interface CampaignBundle {
  name: string
  frame: CampaignFrame | null
  notes: string
  locations: CampaignLocation[]
  /** Parti «Avventura» come Markdown: le struttura il lettore delle avventure */
  adventures: { name: string; markdown: string; sectionScenes?: true }[]
  /** Parti «Personaggi» come Markdown: le legge il lettore delle schede */
  pcSheets: string[]
  npcs: CampaignNpc[]
  factions: Faction[]
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
  cards: DomainCard[]
  loot: LootEntry[]
  weapons: Weapon[]
  armors: Armor[]
  tables: RandomTable[]
}

export function parseCampaignBundle(md: string, opts: { fileName: string; makeId: (prefix: string) => string; now?: number }): CampaignBundle {
  const parts = splitCampaignParts(md)
  const campaignPart = parts.find((p) => p.kind === 'campaign')
  const name = campaignPart?.name || opts.fileName.replace(/\.(md|markdown|txt|docx|pdf)$/i, '') || 'Campagna importata'
  const idBase = `camp~${slug(name)}`
  const bundle: CampaignBundle = {
    name,
    frame: null,
    notes: '',
    locations: [],
    adventures: [],
    pcSheets: [],
    npcs: [],
    factions: [],
    adversaries: [],
    environments: [],
    cards: [],
    loot: [],
    weapons: [],
    armors: [],
    tables: [],
  }
  const notes: string[] = []
  const narrative = narrativeCampaign(md)
  // schede di avversari e ambienti: si leggono come nella sezione di un luogo
  const asLocationSection = (part: BundlePart, section: string) =>
    parseLocationMarkdown(['# _', `## ${section}`, ...part.markdown.split('\n').slice(1).map((l) => {
      const h = HEADING_RE.exec(l.trim())
      return h ? `${'#'.repeat(Math.min(6, h[1].length + 1))} ${h[2]}` : l
    })].join('\n'))

  for (const part of parts) {
    // Le schede strutturate hanno campi limitati: la fonte narrativa resta disponibile anche oltre quei limiti.
    if (narrative && !['campaign', 'adventure', 'notes'].includes(part.kind)) notes.push(part.markdown)
    switch (part.kind) {
      case 'campaign': {
        const { frame, notes: extra } = frameFromPart(part, opts.makeId('frame'))
        bundle.frame = frame
        if (extra) notes.push(extra)
        break
      }
      case 'location':
        bundle.locations.push(newLocation(opts.makeId('loc'), part.markdown, opts.fileName, opts.now))
        break
      case 'adventure':
        bundle.adventures.push({ name: part.name, markdown: part.markdown, ...(part.sectionScenes ? { sectionScenes: true } : {}) })
        break
      case 'pcs':
        bundle.pcSheets.push(part.markdown)
        break
      case 'npcs':
        bundle.npcs.push(...partEntries(part).map((e) => npcFromEntry(e, opts.makeId('npc'), '')))
        break
      case 'factions':
        bundle.factions.push(...partEntries(part)
          .filter((e) => !narrative || !/^(?:come|fare|usare|gestire|how to|using)\b/i.test(e.title))
          .map((e) => ({ id: opts.makeId('fac'), name: e.title, note: blocksText(e.blocks).slice(0, 1200) })))
        break
      case 'adversaries':
        bundle.adversaries.push(...locationAdversaries(asLocationSection(part, 'Avversari'), idBase.replace(/^camp~/, 'camp-')))
        break
      case 'environments':
        bundle.environments.push(...locationEnvironments(asLocationSection(part, 'Ambienti'), idBase.replace(/^camp~/, 'camp-')))
        break
      case 'cards':
        bundle.cards.push(...partEntries(part).map((e) => cardFromEntry(e, idBase)))
        break
      case 'loot':
        bundle.loot.push(...partEntries(part).map((e) => lootFromEntry(e, idBase)))
        break
      case 'weapons':
        bundle.weapons.push(...partEntries(part).map((e) => weaponFromEntry(e, idBase)))
        break
      case 'armors':
        bundle.armors.push(...partEntries(part).map((e) => armorFromEntry(e, idBase)))
        break
      case 'tables':
        bundle.tables.push(...locationTables(parseLocationMarkdown(part.markdown)).map((t) => ({ ...randomTableFrom(t.title, t.items, opts.makeId('tab'), name), name: t.title, note: `Dalla campagna «${name}»` })))
        break
      case 'notes':
        notes.push(part.markdown.replace(/^# /, '## '))
        break
    }
  }
  bundle.notes = notes.join('\n\n').trim()
  return bundle
}

/** Quanto contiene il documento, per il riepilogo prima di importare */
export function bundleCounts(b: CampaignBundle): { key: keyof CampaignBundle; label: string; count: number }[] {
  const rows: { key: keyof CampaignBundle; label: string; count: number }[] = [
    { key: 'frame', label: 'Modello di campagna', count: b.frame ? 1 : 0 },
    { key: 'locations', label: 'Luoghi', count: b.locations.length },
    { key: 'adventures', label: 'Avventure', count: b.adventures.length },
    { key: 'pcSheets', label: 'Documenti di schede dei PG', count: b.pcSheets.length },
    { key: 'npcs', label: 'PNG', count: b.npcs.length },
    { key: 'factions', label: 'Fazioni', count: b.factions.length },
    { key: 'adversaries', label: 'Avversari', count: b.adversaries.length },
    { key: 'environments', label: 'Ambienti', count: b.environments.length },
    { key: 'cards', label: 'Carte dominio', count: b.cards.length },
    { key: 'loot', label: 'Oggetti e consumabili', count: b.loot.length },
    { key: 'weapons', label: 'Armi', count: b.weapons.length },
    { key: 'armors', label: 'Armature', count: b.armors.length },
    { key: 'tables', label: 'Tabelle casuali', count: b.tables.length },
    { key: 'notes', label: 'Note di campagna', count: b.notes ? 1 : 0 },
  ]
  return rows.filter((r) => r.count > 0)
}


/**
 * Voci di bottino (di un luogo o di un documento): arma se ha statistiche o danno, armatura se ha
 * punteggio o soglie base, altrimenti oggetto o consumabile.
 */
export function gearFromEntries(entries: LocationEntry[], idBase: string): { loot: LootEntry[]; weapons: Weapon[]; armors: Armor[] } {
  const out = { loot: [] as LootEntry[], weapons: [] as Weapon[], armors: [] as Armor[] }
  for (const e of entries) {
    const has = (...l: string[]) => factValue(e.facts, ...l) !== undefined
    if (has('statistiche', 'stats', 'danno', 'damage')) out.weapons.push(weaponFromEntry(e, idBase))
    else if (has('punteggio base', 'base score', 'soglie base', 'base thresholds')) out.armors.push(armorFromEntry(e, idBase))
    else out.loot.push(lootFromEntry(e, idBase))
  }
  return out
}
