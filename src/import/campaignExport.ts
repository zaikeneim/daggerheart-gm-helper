import { FRAME_SECTIONS } from '../rules/campaign.ts'
import { ADVERSARY_TYPE_INFO, DOMAIN_IT, ENVIRONMENT_TYPE_NAME, RANGE_IT, TRAITS } from '../rules/constants.ts'
import { pcToMarkdown } from '../rules/pcMarkdown.ts'
import type { Adventure, AdversaryTemplate, Armor, Campaign, DomainCard, EnvironmentTemplate, Feature, LootEntry, PC, RandomTable, Weapon } from '../types.ts'
import { adventureToMarkdown } from './adventure/toMarkdown.ts'
import type { AdventureBestiary } from '../rules/adventure.ts'

/**
 * La campagna in un solo documento Markdown, nello stesso formato che «Importa campagna» rilegge.
 * Restano fuori i testi dei manuali: compendio solo della casa, avventure solo condivisibili, modello
 * importato dal manuale solo con nome e dati brevi, schede dei PG senza i testi delle carte.
 */

export interface CampaignExportInput {
  campaign: Campaign
  pcs: PC[]
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
  domainCards: DomainCard[]
  loot: LootEntry[]
  weapons: Weapon[]
  armors: Armor[]
  /** Avventure già caricate dall'archivio, con le schede del loro bestiario */
  adventures: { adventure: Adventure; bestiary: AdventureBestiary }[]
}

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim()
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`)
const KIND_IT: Record<Feature['kind'], string> = { Passive: 'Passiva', Action: 'Azione', Reaction: 'Reazione' }
const CARD_TYPE_IT: Record<DomainCard['type'], string> = { Spell: 'Incantesimo', Ability: 'Abilità', Grimoire: 'Grimorio' }
const damageIt = (t: string) => (t === 'mag' ? 'mag' : t === 'phy/mag' ? 'fis o mag' : 'fis')
const traitIt = (en: string) => TRAITS.find((t) => t.nameEn.toLowerCase() === en.toLowerCase())?.name ?? en

/** I titoli di un documento scendono di `by` livelli (il documento diventa una voce della parte) */
function shiftHeadings(md: string, by: number): string {
  return md.replace(/^(#{1,6})(\s)/gm, (_m, h: string, sp: string) => `${'#'.repeat(Math.min(6, h.length + by))}${sp}`)
}

/** «# Nome» del documento → «# Luogo: Nome» */
function asPart(md: string, prefix: string): string {
  return md.replace(/^#\s+(.+)$/m, (_m, title: string) => `# ${prefix}: ${title.trim()}`)
}

function featureLines(features: Feature[]): string[] {
  return features.flatMap((f) => [
    `### ${f.name} — ${KIND_IT[f.kind]}${f.fearCost ? ` · ${f.fearCost} Paura` : ''}`,
    oneLine(f.text),
    ...(f.prompts ? [`> ${oneLine(f.prompts)}`] : []),
    '',
  ])
}

function adversaryEntry(a: AdversaryTemplate): string[] {
  return [
    `## ${a.name}`,
    `- Rango: ${a.tier}`,
    `- Tipo: ${ADVERSARY_TYPE_INFO[a.type].name}`,
    `- Difficoltà: ${a.difficulty}`,
    ...(a.major !== null && a.severe !== null ? [`- Soglie: ${a.major}/${a.severe}`] : []),
    `- PF: ${a.hp}`,
    `- Stress: ${a.stress}`,
    `- Attacco: ${signed(a.atk)}`,
    `- Arma: ${a.attackName || 'Attacco'} · ${RANGE_IT[a.range] ?? a.range} · ${a.damage} ${damageIt(a.damageType)}`,
    ...(a.experiences.length ? [`- Esperienze: ${a.experiences.map((e) => `${e.name} ${signed(e.bonus)}`).join(', ')}`] : []),
    ...(a.motives ? [`- Motivazioni e tattiche: ${oneLine(a.motives)}`] : []),
    '',
    ...(a.description ? [a.description.trim(), ''] : []),
    ...featureLines(a.features),
  ]
}

function environmentEntry(e: EnvironmentTemplate): string[] {
  return [
    `## ${e.name}`,
    `- Rango: ${e.tier}`,
    `- Tipo: ${ENVIRONMENT_TYPE_NAME[e.type]}`,
    ...(e.difficulty !== null ? [`- Difficoltà: ${e.difficulty}`] : []),
    ...(e.impulses ? [`- Impulsi: ${oneLine(e.impulses)}`] : []),
    ...(e.potentialAdversaries ? [`- Avversari potenziali: ${oneLine(e.potentialAdversaries)}`] : []),
    '',
    ...(e.description ? [e.description.trim(), ''] : []),
    ...featureLines(e.features),
  ]
}

function tableEntry(t: RandomTable): string[] {
  // un intervallo («3–5») si ripete per ogni valore: la tabella riletta ha lo stesso dado
  const items = [...t.entries].sort((a, b) => a.from - b.from).flatMap((e) => Array.from({ length: Math.max(1, e.to - e.from + 1) }, () => oneLine(e.text)))
  return [`## ${t.name}`, ...items.map((text, i) => `${i + 1}. ${text}`), '']
}

function section(title: string, body: string[]): string[] {
  return body.length ? [`# ${title}`, '', ...body, ''] : []
}

export function campaignToMarkdown(input: CampaignExportInput): string {
  const { campaign } = input
  const frame = campaign.frame
  const fromBook = frame?.source === 'import'
  const head: string[] = [`# Campagna: ${campaign.name}`, '']
  if (frame) {
    if (frame.tagline) head.push(`> ${oneLine(frame.tagline)}`, '')
    const facts = [
      frame.toneFeel.length && `- Tono: ${frame.toneFeel.join(', ')}`,
      frame.themes.length && `- Temi: ${frame.themes.join(', ')}`,
      frame.touchstones.length && `- Pietre di paragone: ${frame.touchstones.join(', ')}`,
      `- Complessità: ${frame.complexity}`,
      frame.designers && `- Autori: ${frame.designers}`,
      fromBook && `- Modello: ${frame.name} (dal manuale: il testo resta nel manuale importato)`,
    ].filter((x): x is string => !!x)
    head.push(...facts, '')
    if (!fromBook) {
      for (const s of FRAME_SECTIONS) {
        const text = frame.sections[s.key]?.trim()
        if (text) head.push(`## ${s.label}`, '', shiftHeadings(text, 0), '')
      }
      if (frame.sessionZeroQuestions.length) head.push('## Domande per la sessione zero', '', ...frame.sessionZeroQuestions.map((q) => `- ${oneLine(q)}`), '')
    }
  }

  const locations = (campaign.locations ?? []).flatMap((l) => [asPart(l.markdown.trim(), 'Luogo'), ''])
  const adventures = input.adventures
    .filter((a) => a.adventure.shareable)
    .flatMap((a) => [asPart(adventureToMarkdown(a.adventure, a.bestiary).trim(), 'Avventura'), ''])
  const pcs = input.pcs.flatMap((pc) => [shiftHeadings(pcToMarkdown(pc, { shareable: true, includeNotes: true }).trim(), 1), ''])
  const npcs = (campaign.npcs ?? []).flatMap((n) => [
    `## ${n.name}`,
    ...(n.difficulty !== null ? [`- Difficoltà: ${n.difficulty}`] : []),
    `- Motivazione: ${oneLine(n.motivation) || '—'}`,
    ...(n.notes.trim() ? [`- Note: ${oneLine(n.notes)}`] : []),
    '',
    ...(n.description.trim() ? [n.description.trim(), ''] : []),
  ])
  const factions = campaign.factions.flatMap((f) => [`## ${f.name}`, '', ...(f.note.trim() ? [f.note.trim(), ''] : [])])
  const custom = <T extends { source: string }>(list: T[]) => list.filter((x) => x.source === 'custom')
  const cards = custom(input.domainCards).flatMap((c) => [
    `## ${c.name}`,
    `- Dominio: ${DOMAIN_IT[c.domain] ?? c.domain}`,
    `- Livello: ${c.level}`,
    `- Tipo: ${CARD_TYPE_IT[c.type]}`,
    `- Richiamo: ${c.recallCost}`,
    '',
    c.text.trim(),
    '',
  ])
  const loot = custom(input.loot).flatMap((l) => [`## ${l.name}`, `- Tipo: ${l.kind === 'consumable' ? 'Consumabile' : 'Oggetto'}`, ...(l.roll ? [`- Tiro: ${l.roll}`] : []), '', l.text.trim(), ''])
  const weapons = custom(input.weapons).flatMap((w) => [
    `## ${w.name}`,
    `- Categoria: ${w.category === 'secondary' ? 'Secondaria' : 'Primaria'}`,
    `- Rango: ${w.tier}`,
    `- Statistiche: ${traitIt(w.trait)} · ${RANGE_IT[w.range] ?? w.range} · ${w.damage} ${damageIt(w.damageType)} · ${w.burden === 2 ? 'due mani' : 'una mano'}`,
    '',
    ...(w.feature.trim() ? [w.feature.trim(), ''] : []),
  ])
  const armors = custom(input.armors).flatMap((a) => [
    `## ${a.name}`,
    `- Rango: ${a.tier}`,
    `- Punteggio base: ${a.baseScore}`,
    `- Soglie base: ${a.baseMajor}/${a.baseSevere}`,
    '',
    ...(a.feature.trim() ? [a.feature.trim(), ''] : []),
  ])

  const out = [
    ...head,
    ...locations,
    ...adventures,
    ...section('Personaggi', pcs),
    ...section('PNG', npcs),
    ...section('Fazioni', factions),
    ...section('Avversari', custom(input.adversaries).flatMap(adversaryEntry)),
    ...section('Ambienti', custom(input.environments).flatMap(environmentEntry)),
    ...section('Carte dominio', cards),
    ...section('Oggetti', loot),
    ...section('Armi', weapons),
    ...section('Armature', armors),
    ...section('Tabelle', campaign.tables.flatMap(tableEntry)),
    ...section('Note di campagna', campaign.notes.trim() ? [campaign.notes.trim(), ''] : []),
  ]
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`
}
