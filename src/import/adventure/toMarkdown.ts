import { ADVERSARY_TYPE_INFO, ENVIRONMENT_TYPE_NAME, RANGE_IT, TRAITS } from '../../rules/constants.ts'
import type { Adventure, AdventureEntry, AdventurePregen, AdventureScene, AdversaryTemplate, EnvironmentTemplate, Feature } from '../../types.ts'
import type { AdventureBestiary } from '../../rules/adventure.ts'
import { signed } from '../../utils.ts'
import { extractCountdowns, isPartHeading, isReservedHeading } from './structure.ts'

/**
 * Avventura → Markdown nel formato che l'import riconosce: si rilegge con la stessa struttura
 * (atti, scene, testo da leggere, PNG, luoghi, schede, pregenerati).
 */

const FEATURE_KIND: Record<Feature['kind'], string> = { Action: 'Azione', Reaction: 'Reazione', Passive: 'Passiva' }
const DAMAGE: Record<string, string> = { phy: 'fisici', mag: 'magici', 'phy/mag': 'fisici', direct: 'diretti' }
const CARD_KIND: Record<AdventurePregen['cards'][number]['kind'], string> = { ancestry: 'Origine', community: 'Comunità', subclass: 'Sottoclasse', domain: 'Dominio', other: '' }
const CARD_TYPE: Record<string, string> = { Ability: 'Abilità', Spell: 'Incantesimo', Grimoire: 'Grimorio' }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim()
const cell = (s: string) => oneLine(s).replace(/\|/g, '/')

function features(list: Feature[]): string[] {
  return list.map((f) => `${cap(f.name)}, ${FEATURE_KIND[f.kind]}: ${oneLine(f.text)}`)
}

/** Scheda compatta che la lettura delle avventure riconosce */
export function adversaryToMarkdown(a: AdversaryTemplate): string {
  const lines = [
    `### Scheda: ${a.name}`,
    `Rango ${a.tier} ${ADVERSARY_TYPE_INFO[a.type].name}`,
    ...(a.motives ? [`Motivazioni: ${oneLine(a.motives)}`] : []),
    `Difficoltà: ${a.difficulty}`,
    `Soglie: ${a.major ?? '—'} / ${a.severe ?? '—'}`,
    `PF: ${a.hp}`,
    `Stress: ${a.stress}`,
    `ATK: ${signed(a.atk)}`,
    `Attacco: ${cap(a.attackName || 'Attacco')}, ${RANGE_IT[a.range] ?? a.range}, ${a.damage} danni ${DAMAGE[a.damageType] ?? 'fisici'}`,
    ...(a.experiences.length ? [`Esperienze: ${a.experiences.map((e) => `${e.name} ${signed(e.bonus)}`).join(', ')}`] : []),
    ...(a.minionThreshold ? [`Seguace (${a.minionThreshold})`] : []),
    ...(a.hordePerHp ? [`Orda (${a.hordePerHp}/PF)`] : []),
    ...features(a.features),
  ]
  return lines.join('\n')
}

export function environmentToMarkdown(e: EnvironmentTemplate): string {
  const lines = [
    `### Scheda ambiente: ${e.name}`,
    `Rango ${e.tier} ${ENVIRONMENT_TYPE_NAME[e.type]}`,
    ...(e.difficulty !== null ? [`Difficoltà: ${e.difficulty}`] : []),
    ...(e.impulses ? [`Impeti: ${oneLine(e.impulses)}`] : []),
    ...(e.potentialAdversaries ? [`Potenziali avversari: ${oneLine(e.potentialAdversaries)}`] : []),
    ...features(e.features),
  ]
  return lines.join('\n')
}

function pregenToMarkdown(p: AdventurePregen): string {
  const rows: [string, string][] = [['Livello', String(p.level)]]
  if (p.pronouns) rows.push(['Pronomi', p.pronouns])
  const traits = TRAITS.filter((t) => p.traits[t.key] !== undefined)
  if (traits.length) rows.push([traits.map((t) => t.name).join(' / '), traits.map((t) => signed(p.traits[t.key]!)).join(' / ')])
  if (p.evasion !== null) rows.push(['Evasione', String(p.evasion)])
  if (p.armorScore !== null) rows.push(['Punteggio armatura', String(p.armorScore)])
  if (p.thresholds) rows.push(['Soglie', `${p.thresholds.major} / ${p.thresholds.severe}`])
  if (p.hp !== null) rows.push(['Punti Ferita', String(p.hp)])
  if (p.stress !== null) rows.push(['Stress', String(p.stress)])
  if (p.hope !== null) rows.push(['Speranza', String(p.hope)])
  rows.push(['Competenza', String(p.proficiency)])
  if (p.spellcastTrait) rows.push(['Tratto da incantatore', TRAITS.find((t) => t.key === p.spellcastTrait)?.name ?? ''])
  if (p.experiences.length) rows.push(['Esperienze', p.experiences.map((e) => `${e.name} ${signed(e.bonus)}`).join('; ')])
  for (const w of p.weapons) {
    const trait = TRAITS.find((t) => t.nameEn.toLowerCase() === w.trait.toLowerCase())?.name ?? w.trait
    const parts = [trait, RANGE_IT[w.range] ?? w.range, `${w.damage} ${DAMAGE[w.damageType] ?? 'fisici'}`, w.feature].filter(Boolean)
    rows.push([w.slot === 'secondary' ? 'Arma secondaria' : 'Arma primaria', `${w.name}: ${parts.join(', ')}`])
  }
  if (p.armor) {
    rows.push(['Armatura', [p.armor.name, p.armor.baseScore !== null ? `punteggio base ${p.armor.baseScore}` : '', p.armor.feature].filter(Boolean).join(', ')])
    if (p.armor.baseMajor !== null && p.armor.baseSevere !== null) rows.push(['Soglie base', `${p.armor.baseMajor} / ${p.armor.baseSevere}`])
  }
  if (p.inventory.length) rows.push(['Inventario', p.inventory.join('; ')])
  if (p.gold) rows.push(['Risorse', p.gold])
  if (p.domains.length) rows.push(['Domini', p.domains.join(', ')])

  const out = [`### ${p.name}`, '']
  if (p.summary) out.push(`**${p.summary}**`, '')
  if (p.intro) out.push(p.intro, '')
  out.push('#### Scheda', '', '| Campo | Valore |', '| --- | --- |', ...rows.map(([k, v]) => `| ${cell(k)} | ${cell(v)} |`), '')
  if (p.features.length) out.push('#### Privilegi', '', ...p.features.flatMap((f) => [`**${f.name}${f.tag ? ` — ${f.tag}` : ''}.** ${oneLine(f.text)}`, '']))
  if (p.cards.length) {
    out.push('#### Carte', '')
    for (const c of p.cards) {
      const intro = c.kind === 'domain' && c.level !== null && !/livello\s+\d/i.test(c.text) ? `${CARD_TYPE[c.cardType ?? 'Ability']} di livello ${c.level}${c.recallCost !== null ? `, costo di recupero ${c.recallCost}` : ''}. ` : ''
      const lead = CARD_KIND[c.kind] ? `${CARD_KIND[c.kind]} — ${c.name}` : c.name
      out.push(`**${lead}${c.altName ? ` (${c.altName})` : ''}.** ${intro}${oneLine(c.text)}`.trim(), '')
    }
  }
  if (p.question) out.push(`**Domanda:** ${oneLine(p.question)}`, '')
  if (p.connections) out.push(`**Legami:** ${oneLine(p.connections)}`, '')
  return out.join('\n')
}

function entries(title: string, list: AdventureEntry[]): string[] {
  if (list.length === 0) return []
  const out = [`## ${title}`, '']
  for (const e of list) {
    if (e.name) out.push(`### ${e.name}${e.tag ? ` — ${e.tag}` : ''}`, '')
    if (e.text.trim()) out.push(e.text.trim(), '')
  }
  return out
}

function sceneToMarkdown(scene: AdventureScene, bestiary: AdventureBestiary): string[] {
  const heading = isReservedHeading(scene.title) ? `Scena — ${scene.title}` : scene.title
  const out = [`### ${heading}`, '']
  if (scene.readAloud.length) out.push(scene.readAloud.map((p) => `> ${oneLine(p)}`).join('\n>\n'), '')
  if (scene.gmText.trim()) out.push(scene.gmText.trim(), '')
  const name = (id: string) => bestiary.adversaries.find((a) => a.id === id)?.name
  const who = scene.encounter
    ? scene.encounter.entries.map((e) => (name(e.adversaryId) ? `${e.count} ${name(e.adversaryId)}` : '')).filter(Boolean)
    : scene.adversaryIds.map(name).filter((n): n is string => !!n)
  if (who.length) out.push(`Avversari: ${who.join(', ')}.`, '')
  const env = bestiary.environments.find((e) => e.id === scene.environmentId)
  if (env) out.push(`Ambiente: ${env.name}.`, '')
  // i conti alla rovescia già scritti nel testo si rileggono da soli
  const written = extractCountdowns([...scene.readAloud, scene.gmText].join('\n'), scene.title).map((c) => c.name)
  for (const c of scene.countdowns.filter((x) => !written.includes(x.name))) {
    const kind = c.kind === 'progress' ? ' di progresso' : c.kind === 'consequence' ? ' di conseguenza' : ''
    out.push(`Conto alla rovescia${kind} «${c.name}» (${c.start}).`, '')
  }
  return out
}

export function adventureToMarkdown(adventure: Adventure, bestiary: AdventureBestiary): string {
  const out: string[] = [`# ${adventure.title}`, '']
  if (adventure.subtitle && !isReservedHeading(adventure.subtitle)) out.push(`## ${adventure.subtitle}`, '')
  const m = adventure.meta
  const meta = [
    m.partySize && `${m.partySize} personaggi`,
    m.level && `livello ${m.level}`,
    m.tier && `Tier ${m.tier}`,
    m.sessions && `${m.sessions} ${m.sessions === 1 ? 'sessione' : 'sessioni'}`,
    m.tone,
  ].filter(Boolean)
  if (meta.length >= 2) out.push(meta.join(' · '), '')

  if (adventure.premise.trim() || adventure.gmTruth.trim()) {
    out.push('## Premessa', '')
    if (adventure.premise.trim()) out.push(adventure.premise.trim(), '')
    for (const p of adventure.gmTruth.split(/\n\s*\n/).filter((x) => x.trim())) out.push(`**Verità del GM.** ${oneLine(p)}`, '')
  }
  if (adventure.safety.contentNotes.trim()) out.push('## Sicurezza', '', adventure.safety.contentNotes.trim(), '')
  if (adventure.rules.length) {
    out.push('## Regole', '')
    for (const r of adventure.rules) out.push(`### ${r.title}`, '', r.text.trim(), '')
  }
  adventure.parts.forEach((part, i) => {
    out.push(`## ${isPartHeading(part.title) ? part.title : `Parte ${i + 1} — ${part.title}`}`, '')
    if (part.summary.trim()) out.push(part.summary.trim(), '')
    for (const scene of part.scenes) out.push(...sceneToMarkdown(scene, bestiary))
  })
  out.push(...entries('PNG', adventure.cast))
  out.push(...entries('Luoghi', adventure.locations))
  out.push(...entries('Fazioni', adventure.factions ?? []))
  out.push(...entries('Epiloghi', adventure.epilogues))
  out.push(...entries('Ricompense', adventure.rewards))
  if (adventure.pregens?.length) out.push('## Personaggi pregenerati', '', ...adventure.pregens.map(pregenToMarkdown))

  // Restano i nomi nei riferimenti di scena, non i testi delle schede del manuale.
  const adversaries = bestiary.adversaries.filter((a) => adventure.adversaryIds.includes(a.id) && a.source !== 'import')
  const environments = bestiary.environments.filter((e) => adventure.environmentIds.includes(e.id) && e.source !== 'import')
  if (adventure.appendix.length || adversaries.length || environments.length) {
    out.push(...(adventure.appendix.length ? entries('Appendice', adventure.appendix) : ['## Appendice', '']))
    for (const a of adversaries) out.push(adversaryToMarkdown(a), '')
    for (const e of environments) out.push(environmentToMarkdown(e), '')
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/** Appunti del GM sull'avventura in questa campagna: avanzamento e note di scena */
export function sceneNotesToMarkdown(adventure: Adventure, notes: Record<string, string>, played: string[], current: string | null): string {
  const out = [`# ${adventure.title} — appunti del GM`, '']
  for (const part of adventure.parts) {
    const scenes = part.scenes.filter((s) => notes[s.id]?.trim() || played.includes(s.id) || s.id === current)
    if (scenes.length === 0) continue
    out.push(`## ${part.title}`, '')
    for (const s of scenes) {
      const mark = s.id === current ? ' (scena corrente)' : played.includes(s.id) ? ' (giocata)' : ''
      out.push(`### ${s.title}${mark}`, '')
      if (notes[s.id]?.trim()) out.push(notes[s.id].trim(), '')
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}
