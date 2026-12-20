import type { Campaign, Combat, Countdown, LogEntry, PC, PlayerScreenSettings } from '../types.ts'
import { sectionTitles } from './campaign.ts'
import { OUTCOME_LABEL, OUTCOME_SHORT, type RollOutcome } from './constants.ts'
import { currentSessionEvents, shareableSessionEvents } from './sessionLog.ts'
import { classInfo } from './classes.ts'

/**
 * Testo da incollare in un chatbot (Claude, ChatGPT…) per ottenere spunti narrativi
 * con il contesto della campagna. L'app non invia nulla: il GM copia e incolla.
 * Nel testo vanno solo dati scritti dal GM e nomi, mai il testo del manuale.
 */

export type PromptKind = 'png' | 'luogo' | 'complicazione' | 'mossaPaura' | 'aggancio' | 'riepilogo' | 'libero'

export const PROMPT_KINDS: { key: PromptKind; label: string; hint: string }[] = [
  { key: 'png', label: 'PNG improvvisato', hint: 'nome, voce, cosa vuole e un segreto legato ai PG' },
  { key: 'luogo', label: 'Descrivere un luogo', hint: 'testo da leggere al tavolo, più dettagli per il GM' },
  { key: 'complicazione', label: 'Cosa succede dopo un tiro', hint: 'tre esiti possibili per il risultato scelto' },
  { key: 'mossaPaura', label: 'Mossa di Paura', hint: 'tre idee che cambiano la scena, con il costo' },
  { key: 'aggancio', label: 'Aggancio d’avventura', hint: 'legato agli agganci dei PG e ai temi' },
  { key: 'riepilogo', label: 'Riepilogo della sessione', hint: 'dal diario, da mandare ai giocatori' },
  { key: 'libero', label: 'Richiesta libera', hint: 'scrivi tu cosa chiedere' },
]

export type PromptLength = 'breve' | 'medio' | 'lungo'

export interface PromptPc {
  name: string
  pronouns: string
  className: string
  subclass: string
  ancestry: string
  community: string
  level: number
  hooks: string
  experiences: string[]
}

export interface PromptContext {
  campaignName: string
  frame: { name: string; tagline: string; toneFeel: string[]; themes: string[]; gmPrinciples: string[] } | null
  tones: string[]
  subject: string
  lines: string[]
  veils: string[]
  pcs: PromptPc[]
  scene: string
  combat: { name: string; adversaries: string[]; environment: string } | null
  countdowns: { name: string; current: number }[]
  /** Eventi della sessione corrente, dal più vecchio */
  sessionLog: string[]
  /** Recap e note delle ultime sessioni, dal più vecchio */
  previously: { session: number; title: string; recap: string; gmNotes: string }[]
  /** Avventura attiva: solo titoli e appunti scritti dal GM, mai il testo importato */
  adventure: { title: string; part: string; scene: string; sceneNote: string } | null
  notes: string
  fear: number
  /** PNG della campagna: solo nome e motivazione, mai descrizione, note o caratteristiche */
  npcs?: { name: string; motivation: string; ally: boolean }[]
}

/** Posizione nell'avventura attiva, letta dal documento dal chiamante */
export interface AdventurePosition {
  partTitle: string
  sceneTitle: string
}

export interface PromptOptions {
  kind: PromptKind
  /** Dettagli o richiesta del GM */
  details: string
  outcome: RollOutcome
  length: PromptLength
  include: { pcs: boolean; situation: boolean; history: boolean; notes: boolean; npcs?: boolean }
}

function truncate(text: string, limit: number): string {
  const clean = text.trim()
  return clean.length > limit ? `${clean.slice(0, Math.max(0, limit - 1)).trimEnd()}…` : clean
}

/** Contesto dallo stato dell'app (dati della campagna, PG, scontro, diario) */
export function contextFromState(s: {
  campaign: Campaign
  pcs: PC[]
  combat: Combat | null
  countdowns: Countdown[]
  log: LogEntry[]
  fear: number
  playerScreen: PlayerScreenSettings
}, position: AdventurePosition | null = null): PromptContext {
  const frame = s.campaign.frame
  const link = (s.campaign.adventures ?? []).find((a) => a.status === 'active')
  const sz = s.campaign.sessionZero
  // il diario è dal più recente: si prende fino all'inizio della sessione corrente
  const current = currentSessionEvents(s.log)
  const previously = [...(s.campaign.history ?? [])]
    .filter((entry) => entry.playerRecap.trim())
    .sort((a, b) => a.session - b.session || a.createdAt - b.createdAt)
    .slice(-3)
    .map((entry) => ({
      session: entry.session,
      title: entry.title,
      recap: truncate(entry.playerRecap, 1200),
      gmNotes: '',
    }))
  return {
    campaignName: s.campaign.name,
    frame: frame
      ? { name: frame.name, tagline: frame.source === 'custom' ? frame.tagline : '', toneFeel: frame.source === 'custom' ? frame.toneFeel : [], themes: frame.source === 'custom' ? frame.themes : [], gmPrinciples: frame.source === 'custom' ? sectionTitles(frame.sections.gmPrinciples) : [] }
      : null,
    tones: sz.tones,
    subject: sz.subject,
    lines: sz.lines,
    veils: sz.veils,
    pcs: s.pcs
      .filter((p) => !p.dead)
      .map((p) => ({
        name: p.name,
        pronouns: p.pronouns,
        className: classInfo(p.classId).name,
        subclass: p.subclass,
        ancestry: p.ancestry,
        community: p.community,
        level: p.level,
        hooks: p.hooks,
        experiences: p.experiences.map((e) => e.name).filter(Boolean),
      })),
    scene: s.playerScreen.sceneTitle,
    combat: s.combat
      ? {
          name: s.combat.name,
          adversaries: s.playerScreen.adversaries === 'none' ? [] : s.combat.adversaries.filter((a) => !a.defeated).map((a) => a.label),
          environment: '',
        }
      : null,
    countdowns: s.countdowns.filter((c) => s.playerScreen.countdownIds.includes(c.id) && c.current > 0).map((c) => ({ name: c.name, current: c.current })),
    adventure: link
      ? {
          title: link.title,
          part: position?.partTitle ?? '',
          scene: position?.sceneTitle ?? '',
          sceneNote: '',
        }
      : null,
    sessionLog: shareableSessionEvents(current),
    previously,
    notes: '',
    fear: s.fear,
    // prima gli alleati, al massimo 12: abbastanza perché l'AI non inventi doppioni
    npcs: [...(s.campaign.npcs ?? [])]
      .filter((n) => n.name.trim())
      .sort((a, b) => Number(b.ally) - Number(a.ally))
      .slice(0, NPC_LIMIT)
      .map((n) => ({ name: n.name.trim(), motivation: truncate(n.motivation, 200), ally: n.ally })),
  }
}

export const NPC_LIMIT = 12

const LENGTH_RULE: Record<PromptLength, string> = {
  breve: 'Sii breve: al massimo 60 parole per opzione.',
  medio: 'Resta compatto: al massimo 120 parole per opzione.',
  lungo: 'Puoi essere dettagliato, ma organizza la risposta in punti.',
}

function task(opt: PromptOptions): string {
  const d = opt.details.trim()
  switch (opt.kind) {
    case 'png':
      return [
        `Crea un PNG che i personaggi possono incontrare adesso${d ? `: ${d}` : ''}.`,
        'Dammi: nome, ruolo, aspetto in una frase, modo di parlare, cosa vuole, cosa teme, un segreto collegato a uno degli agganci dei PG e una battuta d’esordio da dire al tavolo.',
      ].join(' ')
    case 'luogo':
      return [
        `Descrivi ${d || 'il luogo in cui si trovano i personaggi'}.`,
        'Prima un testo da leggere ad alta voce ai giocatori (4–6 frasi, con vista, suoni e odori), poi, separati e solo per il GM: due elementi con cui interagire e un pericolo nascosto.',
      ].join(' ')
    case 'complicazione':
      return [
        `Un personaggio ha appena ottenuto «${OUTCOME_LABEL[opt.outcome]}» («${OUTCOME_SHORT[opt.outcome]}»)${d ? ` mentre ${d}` : ''}.`,
        'Proponi tre modi di raccontare cosa succede, adatti a questo esito, dal più morbido al più duro.',
        'Per ognuno indica la mossa del GM che rappresenta (es. separarli, mostrare un pericolo, far pagare un costo, marcare Stress).',
      ].join(' ')
    case 'mossaPaura':
      return [
        `Proponi tre mosse di Paura per cambiare la scena attuale${d ? ` (${d})` : ''}.`,
        'Ognuna deve ridefinire la situazione (nuovi avversari, un ambiente che si scatena, un colpo di scena) e indicare quanta Paura spendere, da 1 a 3.',
      ].join(' ')
    case 'aggancio':
      return [
        `Proponi tre agganci d’avventura legati agli agganci dei PG e ai temi della campagna${d ? `, con questo spunto: ${d}` : ''}.`,
        'Per ognuno: chi chiede aiuto, cosa serve, cosa c’è in gioco e un ostacolo inatteso.',
      ].join(' ')
    case 'riepilogo':
      return [
        'Scrivi un riepilogo della sessione da mandare ai giocatori, in tono narrativo e al passato, basato sugli eventi elencati sotto.',
        'Dividi l’output in “Recap per i giocatori” e “Note per il GM (fili aperti)”. Non rivelare segreti che i personaggi non conoscono. Chiudi il recap con una domanda aperta per la prossima sessione.',
        d,
      ]
        .filter(Boolean)
        .join(' ')
    case 'libero':
      return d || 'Suggerisci tre idee per la prossima scena.'
  }
}

function list(label: string, items: string[]): string | null {
  return items.length ? `${label}: ${items.join(', ')}` : null
}

function section(title: string, lines: (string | null | false | undefined)[]): string {
  const body = lines.filter((l): l is string => !!l && l.trim().length > 0)
  return body.length ? `## ${title}\n${body.join('\n')}` : ''
}

export function buildPrompt(ctx: PromptContext, opt: PromptOptions): string {
  const pc = (p: PromptPc) => {
    const who = `${p.name}${p.pronouns ? ` (${p.pronouns})` : ''}: ${p.className} di livello ${p.level}${p.subclass ? ` (${p.subclass})` : ''}, ${p.ancestry}, comunità ${p.community}`
    const extra = [p.hooks.trim() && `agganci: ${p.hooks.trim().replace(/\s*\n+\s*/g, '; ')}`, p.experiences.length > 0 && `esperienze: ${p.experiences.join(', ')}`].filter(Boolean)
    return `- ${who}${extra.length ? `. ${extra.join('. ')}` : ''}`
  }
  const logLimit = opt.kind === 'riepilogo' ? 60 : 12
  const log = ctx.sessionLog.slice(-logLimit)
  const history = opt.include.history ? (opt.kind === 'riepilogo' ? ctx.previously.slice(-1) : ctx.previously) : []
  const historyRecaps = history.filter((entry) => entry.recap)

  const parts = [
    'Sei l’assistente del GM in una partita di Daggerheart, il gioco di ruolo fantasy di Darrington Press. Rispondi in italiano, con i termini dell’edizione italiana (Speranza, Paura, PF, Stress, Evasione, protagonista, conti alla rovescia).',
    section('Richiesta', [task(opt), LENGTH_RULE[opt.length]]),
    section('Campagna', [
      `Nome: ${ctx.campaignName}`,
      ctx.frame && `Modello di campagna: ${ctx.frame.name}${ctx.frame.tagline ? ` — ${ctx.frame.tagline}` : ''}`,
      ctx.frame && list('Tono e atmosfera', ctx.frame.toneFeel),
      ctx.frame && list('Temi', ctx.frame.themes),
      ctx.frame && list('Principi del GM', ctx.frame.gmPrinciples),
      list('Tono scelto al tavolo', ctx.tones),
      ctx.subject && `Argomento: ${ctx.subject}`,
    ]),
    historyRecaps.length > 0 &&
      section(
        'Nelle sessioni precedenti',
        historyRecaps.flatMap((entry) => [
          `### Sessione ${entry.session} — ${entry.title}`,
          entry.recap,
          opt.kind === 'riepilogo' && 'Non ripetere questo riepilogo: continua da dove finisce.',
        ]),
      ),
    opt.include.pcs && ctx.pcs.length > 0 && section('Personaggi', ctx.pcs.map(pc)),
    opt.include.npcs &&
      (ctx.npcs?.length ?? 0) > 0 &&
      section('PNG della campagna (usali quando servono, invece di inventarne di nuovi)', ctx.npcs!.map((n) => `- ${n.name}${n.ally ? ' (alleato del gruppo)' : ''}${n.motivation ? `: vuole ${n.motivation.replace(/^vuole\s+/i, '')}` : ''}`)),
    opt.include.situation &&
      section('Situazione attuale', [
        ctx.adventure && `Avventura in corso: ${ctx.adventure.title}${ctx.adventure.scene ? ` — ${[ctx.adventure.part, ctx.adventure.scene].filter(Boolean).join(', ')}` : ''}`,
        ctx.scene && `Scena: ${ctx.scene}`,
        ctx.combat && `Scontro in corso: ${ctx.combat.name}${ctx.combat.adversaries.length ? ` — avversari: ${ctx.combat.adversaries.join(', ')}` : ''}${ctx.combat.environment ? ` — ambiente: ${ctx.combat.environment}` : ''}`,
        ctx.countdowns.length > 0 && `Conti alla rovescia: ${ctx.countdowns.map((c) => `${c.name} (${c.current})`).join(', ')}`,
        `Paura del GM: ${ctx.fear} su 12`,
        log.length > 0 && `Eventi recenti:\n${log.map((l) => `- ${l}`).join('\n')}`,
      ]),
    section('Limiti di sicurezza', [
      list('Linee (non devono mai comparire)', ctx.lines),
      list('Veli (solo fuori scena, senza dettagli)', ctx.veils),
    ]),
    section('Vincoli', [
      '- Non inventare regole né statistiche: se proponi meccaniche usa solo quelle di Daggerheart (spendere Paura, marcare Stress, condizioni Nascosto, Trattenuto e Vulnerabile, conti alla rovescia) e dimmi che vanno verificate.',
      '- Rispetta il tono della campagna e i limiti di sicurezza.',
      '- Lascia spazio alle scelte dei giocatori: non decidere cosa fanno o provano i loro personaggi.',
    ]),
  ]
  return parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join('\n\n')
}
