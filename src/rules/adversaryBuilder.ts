/**
 * Avversari costruiti con le regole: per rango e tipo l'app propone i valori dai blocchi ufficiali che l'utente ha
 * importato (mediana dello stesso rango e tipo) e, se mancano, dalla tabella dei valori improvvisati. I controlli
 * spiegano gli scostamenti ma non bloccano: il bilanciamento resta una scelta del GM.
 */
import type { AdversaryTemplate, AdversaryType, Tier } from '../types.ts'
import { IMPROVISED_STATS } from './constants.ts'
import { parseDice } from './dice.ts'
import { t, tn } from '../i18n/i18n.ts'

export interface ProposedValue<T> {
  value: T
  /** Da dove viene il valore, da mostrare accanto alla proposta */
  origin: string
}

export interface AdversaryProposal {
  /** Blocchi ufficiali dello stesso rango e tipo su cui si basa la proposta */
  samples: number
  difficulty: ProposedValue<number>
  major: ProposedValue<number | null>
  severe: ProposedValue<number | null>
  hp: ProposedValue<number>
  stress: ProposedValue<number>
  atk: ProposedValue<number>
  damage: ProposedValue<string>
  damageType: ProposedValue<string>
  range: ProposedValue<string>
  /** Solo Seguaci e Orde: valori da completare se il compendio non ne ha */
  minionThreshold?: ProposedValue<number | undefined>
  hordePerHp?: ProposedValue<number | undefined>
  hordeDamage?: ProposedValue<string | undefined>
}

/** Valori di partenza dell'app quando il compendio non ha blocchi dello stesso rango e tipo (come «+ Nuovo») */
const START_HP = (type: AdversaryType) => (type === 'Minion' ? 1 : type === 'Solo' ? 8 : 5)
const START_STRESS = (type: AdversaryType) => (type === 'Minion' ? 1 : 3)
/** Tipi che nei blocchi colpiscono più forte: dalla tabella prendono la fascia alta del danno */
const HEAVY: AdversaryType[] = ['Bruiser', 'Solo', 'Leader']

export function median(values: number[]): number | undefined {
  if (!values.length) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/** Danno medio di un'espressione di dadi (2d8+3 → 12); null se non è un'espressione */
export function averageDamage(expr: string | undefined): number | null {
  const parsed = expr ? parseDice(expr) : null
  return parsed ? parsed.dice.reduce((sum, d) => sum + (d.count * (d.sides + 1)) / 2, parsed.modifier) : null
}

/** L'espressione vera che sta a metà per danno medio: una proposta leggibile, non un numero inventato */
function medianExpression(values: (string | undefined)[]): string | undefined {
  const parsed = values.flatMap((v) => {
    const avg = averageDamage(v)
    return avg === null || !v ? [] : [{ v: v.trim(), avg }]
  })
  if (!parsed.length) return undefined
  parsed.sort((a, b) => a.avg - b.avg)
  return parsed[Math.floor((parsed.length - 1) / 2)].v
}

function mostCommon(values: string[]): string | undefined {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
}

/** Blocchi ufficiali importati dello stesso rango e tipo */
export function officialPeers(library: AdversaryTemplate[], tier: Tier, type: AdversaryType): AdversaryTemplate[] {
  return library.filter((a) => a.source === 'import' && a.tier === tier && a.type === type)
}

export function proposeAdversary(tier: Tier, type: AdversaryType, library: AdversaryTemplate[]): AdversaryProposal {
  const peers = officialPeers(library, tier, type)
  const n = peers.length
  const table = IMPROVISED_STATS[tier]
  const fromPeers = tn(n, 'mediana di {n} blocco del compendio', 'mediana di {n} blocchi del compendio')
  const fromTable = t('tabella dei valori improvvisati, rango {tier}', { tier })
  const fromApp = t('valore di partenza dell’app')
  const num = (pick: (a: AdversaryTemplate) => number | null | undefined, fallback: number, fallbackOrigin: string): ProposedValue<number> => {
    const m = median(peers.map(pick).filter((v): v is number => typeof v === 'number'))
    return m === undefined ? { value: fallback, origin: fallbackOrigin } : { value: m, origin: fromPeers }
  }
  const minion = type === 'Minion'
  const threshold = (pick: (a: AdversaryTemplate) => number | null, fallback: number): ProposedValue<number | null> =>
    minion ? { value: null, origin: t('i Seguaci non hanno soglie') } : num(pick, fallback, fromTable)
  const damage = medianExpression(peers.map((a) => a.damage))
  const proposal: AdversaryProposal = {
    samples: n,
    difficulty: num((a) => a.difficulty, table.difficulty, fromTable),
    major: threshold((a) => a.major, table.major),
    severe: threshold((a) => a.severe, table.severe),
    hp: num((a) => a.hp, START_HP(type), fromApp),
    stress: num((a) => a.stress, START_STRESS(type), fromApp),
    atk: num((a) => a.atk, table.atk, fromTable),
    damage: damage
      ? { value: damage, origin: fromPeers }
      : minion
        ? { value: '3', origin: fromApp }
        : HEAVY.includes(type)
          ? { value: table.damageHigh, origin: t('{fromTable}, fascia alta', { fromTable }) }
          : { value: table.damageLow, origin: t('{fromTable}, fascia bassa', { fromTable }) },
    damageType: { value: mostCommon(peers.map((a) => a.damageType)) ?? 'phy', origin: n ? fromPeers : fromApp },
    range: { value: mostCommon(peers.map((a) => a.range)) ?? (type === 'Ranged' ? 'Far' : 'Melee'), origin: n ? tn(n, 'più frequente in {n} blocco', 'più frequente in {n} blocchi') : fromApp },
  }
  if (minion) {
    const m = median(peers.map((a) => a.minionThreshold).filter((v): v is number => typeof v === 'number'))
    proposal.minionThreshold = m === undefined ? { value: undefined, origin: t('da completare: nessun Seguace di questo rango nel compendio') } : { value: m, origin: fromPeers }
  }
  if (type === 'Horde') {
    const perHp = median(peers.map((a) => a.hordePerHp).filter((v): v is number => typeof v === 'number'))
    const reduced = medianExpression(peers.map((a) => a.hordeDamage))
    proposal.hordePerHp = perHp === undefined ? { value: undefined, origin: t('da completare') } : { value: perHp, origin: fromPeers }
    proposal.hordeDamage = reduced === undefined ? { value: undefined, origin: t('da completare') } : { value: reduced, origin: fromPeers }
  }
  return proposal
}

/** Il blocco proposto, pronto per l'editor: i campi già scritti (nome, ritratto, descrizione) restano */
export function adversaryFromProposal(base: AdversaryTemplate, p: AdversaryProposal): AdversaryTemplate {
  const a: AdversaryTemplate = {
    ...base,
    difficulty: p.difficulty.value,
    major: p.major.value,
    severe: p.severe.value,
    hp: p.hp.value,
    stress: p.stress.value,
    atk: p.atk.value,
    damage: p.damage.value,
    damageType: p.damageType.value,
    range: p.range.value,
    source: 'custom',
    homebrew: true,
  }
  if (p.minionThreshold) a.minionThreshold = p.minionThreshold.value
  if (p.hordePerHp) a.hordePerHp = p.hordePerHp.value
  if (p.hordeDamage) a.hordeDamage = p.hordeDamage.value
  // i Seguaci agiscono in gruppo: la caratteristica resta da scrivere con le parole del GM
  if (base.type === 'Minion' && !a.features.some((f) => /gruppo|group/i.test(f.name))) a.features = [...a.features, { name: t('Attacco di gruppo'), kind: 'Action', text: '' }]
  return a
}

export interface AdversaryWarning {
  field: 'difficulty' | 'thresholds' | 'hp' | 'stress' | 'atk' | 'damage' | 'type' | 'features'
  text: string
}

/** Controlli non bloccanti: scostamenti dai blocchi dello stesso rango e tipo e caratteristiche di tipo mancanti */
export function adversaryWarnings(a: AdversaryTemplate, library: AdversaryTemplate[]): AdversaryWarning[] {
  const out: AdversaryWarning[] = []
  const peers = officialPeers(library, a.tier, a.type).filter((p) => p.id !== a.id)
  const table = IMPROVISED_STATS[a.tier]
  const enough = peers.length >= 3
  const ref = (pick: (x: AdversaryTemplate) => number | null | undefined, fallback: number) =>
    enough ? median(peers.map(pick).filter((v): v is number => typeof v === 'number')) ?? fallback : fallback
  const basis = enough ? t('la mediana di {peersCount} blocchi dello stesso rango e tipo', { peersCount: peers.length }) : t('la tabella del rango {tier}', { tier: a.tier })
  const far = (value: number, reference: number, tolerance: number) => Math.abs(value - reference) > tolerance

  const difficulty = ref((x) => x.difficulty, table.difficulty)
  if (far(a.difficulty, difficulty, 3)) out.push({ field: 'difficulty', text: t('Difficoltà {difficulty}: {basis} è {difficulty2}.', { difficulty: a.difficulty, basis, difficulty2: difficulty }) })
  const atk = ref((x) => x.atk, table.atk)
  if (far(a.atk, atk, 2)) out.push({ field: 'atk', text: t('Attacco {atk}: {basis} è +{median}.', { atk: `${a.atk >= 0 ? '+' : ''}${a.atk}`, basis, median: atk }) })
  if (a.type !== 'Minion' && a.major !== null && a.severe !== null) {
    const major = ref((x) => x.major, table.major)
    if (a.severe <= a.major) out.push({ field: 'thresholds', text: t('La soglia Grave ({severe}) deve superare la Maggiore ({major}).', { severe: a.severe, major: a.major }) })
    else if (a.major < major * 0.6 || a.major > major * 1.6) out.push({ field: 'thresholds', text: t('Soglia Maggiore {major}: {basis} è {major2}.', { major: a.major, basis, major2: major }) })
  }
  if (enough) {
    const hp = median(peers.map((x) => x.hp))!
    if (a.type !== 'Minion' && (a.hp < hp * 0.5 || a.hp > hp * 1.75)) out.push({ field: 'hp', text: t('PF {hp}: {basis} è {median}.', { hp: a.hp, basis, median: hp }) })
    const avg = averageDamage(a.damage)
    const typical = median(peers.map((x) => averageDamage(x.damage)).filter((v): v is number => v !== null))
    if (avg !== null && typical !== undefined && (avg < typical * 0.6 || avg > typical * 1.6)) out.push({ field: 'damage', text: t('Danno medio {round}: {basis} è {round2}.', { round: Math.round(avg), basis, round2: Math.round(typical) }) })
  }
  if (averageDamage(a.damage) === null) out.push({ field: 'damage', text: t('Il danno «{damage}» non è un’espressione di dadi (es. 2d8+3): il tiro automatico non funzionerà.', { damage: a.damage }) })

  if (a.type === 'Minion') {
    if (a.major !== null || a.severe !== null) out.push({ field: 'type', text: t('I Seguaci non hanno soglie: qualunque danno li sconfigge.') })
    if (a.hp !== 1) out.push({ field: 'type', text: t('Un Seguace ha 1 PF (qui {hp}).', { hp: a.hp }) })
    if (!a.minionThreshold) out.push({ field: 'type', text: t('Completa «Seguace (X)»: ogni X danni ne sconfiggono un altro.') })
  }
  if (a.type === 'Horde') {
    if (!a.hordePerHp) out.push({ field: 'type', text: t('Completa «Orda (X/PF)»: quante creature rappresenta ogni PF.') })
    if (!a.hordeDamage) out.push({ field: 'type', text: t('Manca il danno ridotto dell’Orda, da usare quando ha segnato metà o più dei PF.') })
  }
  if (a.type === 'Solo') {
    const least = enough ? Math.min(...peers.map((x) => x.hp)) : START_HP('Solo')
    if (a.hp < least) out.push({ field: 'hp', text: t('Un Solitario con {hp} PF regge poco contro tutto il gruppo: {enough} ne ha {least}.', { hp: a.hp, enough: enough ? t('il più fragile del compendio') : t('il valore di partenza'), least }) })
  }
  const empty = a.features.filter((f) => !f.text.trim()).map((f) => f.name || t('senza nome'))
  if (empty.length) out.push({ field: 'features', text: t('Caratteristiche da scrivere: {v}.', { v: empty.join(', ') }) })
  return out
}

/** Avversario creato dal tavolo: segnato esplicitamente (gli avversari delle avventure importate non lo sono) */
export const isHomebrewAdversary = (a: Pick<AdversaryTemplate, 'source' | 'homebrew'>) => a.source === 'custom' && a.homebrew === true
