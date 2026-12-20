import type { PC, Weapon } from '../types.ts'
import { signed } from '../utils.ts'
import { domainLabel, RANGE_IT, TRAITS } from './constants.ts'
import { goldLabel, pcStats, weaponAttack } from './equipment.ts'
import { classInfo, isCustomClassId } from './classes.ts'
import { ancestryFeatureEnabled, ancestryFeatureIndex, shapeshifterMask } from './heritage.ts'
import { pcClassFeatures, subclassFeatures } from './classFeatures.ts'
import { SUBCLASS_STAGE_LABEL, SUBCLASS_STAGES, subclassStage } from './leveling.ts'
import type { BookIndex } from '../import/book.ts'
import { backgroundForExport, bondAddress } from './background.ts'

export interface MarkdownOptions {
  /** Senza i testi presi dal manuale (carte, armi, armature, privilegi) */
  shareable: boolean
  includeNotes: boolean
  /** Manuali importati: testo dei privilegi di classe (omesso nella copia da condividere) */
  book?: BookIndex | null
  /** Nomi correnti dei destinatari dei Legami; in assenza si usa il nome salvato. */
  pcs?: Pick<PC, 'id' | 'name'>[]
}

const DAMAGE: Record<string, string> = { phy: 'fisici', mag: 'magici', 'phy/mag': 'fisici o magici' }
const CARD_TYPE: Record<string, string> = { Ability: 'Abilità', Spell: 'Incantesimo', Grimoire: 'Grimorio' }

const traitName = (key: string) => TRAITS.find((t) => t.key === key)?.name ?? ''
const cell = (s: string) => s.replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ').trim()

/** «Spada lunga: Forza, Mischia, d10+3 fisici, a due mani, Pregio» — il formato che l'import rilegge */
function weaponLine(pc: PC, w: Weapon, shareable: boolean): string {
  const trait = w.trait.toLowerCase() === 'spellcast' ? traitName(pc.spellcastTrait) : (TRAITS.find((t) => t.nameEn.toLowerCase() === w.trait.toLowerCase())?.name ?? w.trait)
  const parts = [trait, RANGE_IT[w.range] ?? w.range, `${w.damage} ${DAMAGE[w.damageType] ?? ''}`.trim()]
  if (w.burden === 2) parts.push('a due mani')
  if (w.feature && !(shareable && w.source === 'import')) parts.push(w.feature)
  return `${w.name}: ${parts.filter(Boolean).join(', ')}`
}

/**
 * Scheda in Markdown con le etichette che l'import delle schede riconosce: si legge, si modifica
 * in qualunque editor e si reimporta. Stato al tavolo, avanzamenti ed espansioni restano solo nel file JSON.
 */
export function pcToMarkdown(pc: PC, options: MarkdownOptions): string {
  const cls = classInfo(pc.classId)
  const stats = pcStats(pc)
  const rows: [string, string][] = [
    ['Livello', String(pc.level)],
    ...(pc.pronouns ? ([['Pronomi', pc.pronouns]] as [string, string][]) : []),
    [TRAITS.map((t) => t.name).join(' / '), TRAITS.map((t) => signed(pc.traits[t.key])).join(' / ')],
    ['Evasione', String(stats.evasion)],
    ['Soglie', `${stats.major} / ${stats.severe}`],
    ['Punti Ferita', String(pc.hpMax)],
    ['Stress', String(pc.stressMax)],
    ['Speranza', String(pc.hope)],
    ['Competenza', String(pc.proficiency)],
  ]
  if (pc.spellcastTrait) rows.push(['Tratto da incantatore', traitName(pc.spellcastTrait)])
  if (pc.experiences.length) rows.push(['Esperienze', pc.experiences.map((e) => `${e.name || 'Esperienza'} ${signed(e.bonus)}`).join('; ')])
  if (pc.primaryWeapon) rows.push(['Arma primaria', weaponLine(pc, pc.primaryWeapon, options.shareable)])
  if (pc.secondaryWeapon) rows.push(['Arma secondaria', weaponLine(pc, pc.secondaryWeapon, options.shareable)])
  // le armi nello zaino si rileggono come armi in più: finiscono di nuovo nello zaino
  for (const w of pc.inventoryWeapons) rows.push([w.category === 'secondary' ? 'Arma secondaria' : 'Arma primaria', weaponLine(pc, w, options.shareable)])
  if (pc.armor) {
    const feature = pc.armor.feature && !(options.shareable && pc.armor.source === 'import') ? `, ${pc.armor.feature}` : ''
    rows.push(['Armatura', `${pc.armor.name}, punteggio base ${pc.armor.baseScore}${feature}`])
  }
  if (pc.items.length) rows.push(['Inventario', pc.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}${i.text ? ` (${i.text})` : ''}`).join('; ')])
  rows.push(['Risorse', `oro: ${goldLabel(pc.gold)}`])
  rows.push(['Domini', [...cls.domains, pc.multiclassDomain].filter(Boolean).map(domainLabel).join(', ')])

  const lines = [`# ${pc.name}`, '', `**${cls.name} — ${pc.subclass}.**`, '', '## Scheda', '', '| Campo | Valore |', '| --- | --- |', ...rows.map(([k, v]) => `| ${cell(k)} | ${cell(v)} |`), '', '## Carte', '']

  const hideText = (fromBook: boolean) => options.shareable && fromBook
  const classSets = pcClassFeatures(pc, options.book ?? null)
  const classLine = (label: string, name: string, text: string, fromBook: boolean) => `**${label} — ${name}.** ${hideText(fromBook) || !text ? '' : text}`.trim()
  const custom = pc.classId.startsWith('custom-')
  if (classSets.primary.hope.name) lines.push(classLine('Privilegio della Speranza', classSets.primary.hope.name, classSets.primary.hope.text, !custom), '')
  for (const f of classSets.primary.features) lines.push(classLine('Privilegio di classe', f.name, f.text, !custom), '')
  for (const f of classSets.secondary?.features ?? []) lines.push(classLine('Privilegio di multiclasse', f.name, f.text, !isCustomClassId(pc.multiclass!.classId)), '')
  const ancestryFeatures = pc.heritage?.ancestry.features ?? []
  const ancestryText = ancestryFeatures
    .filter((_, index) => ancestryFeatureEnabled(pc, index === 0 ? 0 : 1))
    .filter((f) => f.name)
    .map((f) => `${f.name}${hideText(!!f.source) || !f.text ? '' : `: ${f.text}`}`)
    .join(' ')
  lines.push(`**Origine — ${pc.ancestry}.** ${ancestryText}`.trim(), '')
  if (pc.hf?.transformation === 'shapeshifter') {
    const mask = shapeshifterMask(pc)
    lines.push(`**Solo una Maschera.** ${mask ? `Attivo il ${mask.feature === 0 ? 'primo' : 'secondo'} privilegio (${(pc.heritage ? ancestryFeatureIndex(pc.heritage.ancestry, mask.feature) : mask.feature) === 0 ? 'superiore' : 'inferiore'}).` : 'Scelta iniziale da registrare.'}`, '')
  }
  const community = pc.heritage?.community.feature
  lines.push(`**Comunità — ${pc.community}.** ${community?.name ? `${community.name}${hideText(!!community.source) || !community.text ? '' : `: ${community.text}`}` : ''}`.trim(), '')
  lines.push(`**Sottoclasse — ${pc.subclass}.**`, '')
  // tappe raggiunte; il testo del manuale resta fuori dalla copia da condividere, quello della classe della casa no
  const sub = subclassFeatures(pc.classId, pc.subclass, { book: options.book ?? null })
  const reached = SUBCLASS_STAGES.indexOf(subclassStage(pc))
  for (const stage of SUBCLASS_STAGES.filter((_, i) => i <= reached)) {
    for (const f of sub.stages[stage]) lines.push(classLine(SUBCLASS_STAGE_LABEL[stage], f.name || pc.subclass, f.text, sub.source !== 'custom'), '')
  }
  for (const d of pc.domainCards) {
    const c = d.card
    const intro = `${CARD_TYPE[c.type] ?? 'Abilità'} del dominio ${domainLabel(c.domain) || '—'}, livello ${c.level}, costo di recupero ${c.recallCost}${d.inLoadout ? '' : ' (in riserva)'}.`
    const text = hideText(c.source === 'import') ? '' : ` ${c.text}`
    lines.push(`**Dominio — ${c.name}.** ${intro}${text}`.trim(), '')
  }

  const background = options.includeNotes ? backgroundForExport(pc, options.book ?? null, options.shareable) : []
  if (background.length) {
    lines.push('## Background', '')
    for (const entry of background) lines.push(`**${entry.kind === 'background' ? 'Background personale' : entry.kind === 'bond' ? `Legami · ${classInfo(entry.classId).name}` : classInfo(entry.classId).name} — ${entry.question || (entry.kind === 'bond' ? 'Domanda di Legame' : 'Domanda di background')}**`, '', ...(entry.kind === 'bond' ? [bondAddress(entry, pc, options.pcs), ''] : []), entry.answer || '—', '')
  }
  if (options.includeNotes && pc.hooks.trim()) lines.push('## Agganci', '', `**Legami:** ${pc.hooks.trim().replace(/\s*\n\s*/g, '; ')}`, '')
  if (options.includeNotes && pc.notes.trim()) lines.push('## Note', '', pc.notes.trim(), '')
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/** Riassunto breve da incollare in una chat (Discord, WhatsApp) */
export function pcToChatText(pc: PC): string {
  const cls = classInfo(pc.classId)
  const stats = pcStats(pc)
  const weapons = [pc.primaryWeapon, pc.secondaryWeapon]
    .filter((w): w is Weapon => !!w)
    .map((w) => {
      const a = weaponAttack(pc, w, stats)
      return `${w.name} ${signed(a.modifier)} · ${RANGE_IT[w.range] ?? w.range} · ${a.damage}`
    })
  return [
    `${pc.name} — ${cls.name} (${pc.subclass}), livello ${pc.level}${pc.pronouns ? ` · ${pc.pronouns}` : ''}`,
    `${pc.ancestry} · ${pc.community}`,
    TRAITS.map((t) => `${t.name} ${signed(stats.traits[t.key])}`).join(' · '),
    `Evasione ${stats.evasion} · Armatura ${stats.armorScore} · Soglie ${stats.major}/${stats.severe} · PF ${pc.hpMax} · Stress ${pc.stressMax} · Speranza ${pc.hope}`,
    ...(weapons.length ? [`Armi: ${weapons.join('; ')}`] : []),
    ...(pc.experiences.length ? [`Esperienze: ${pc.experiences.map((e) => `${e.name} ${signed(e.bonus)}`).join(', ')}`] : []),
  ].join('\n')
}
