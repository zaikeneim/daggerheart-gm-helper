import { describe, expect, it } from 'vitest'
import { defaultPlayerScreen, newPc } from '../store/useStore.ts'
import type { LogEntry } from '../types.ts'
import { buildPrompt, contextFromState, type PromptOptions } from './aiPrompt.ts'
import { emptyCampaign } from './campaign.ts'

const log = (text: string, kind: LogEntry['kind'] = 'note'): LogEntry => ({ id: text, ts: 0, kind, text })

function state() {
  const campaign = emptyCampaign()
  campaign.name = 'Le Paludi'
  campaign.notes = 'Il sindaco è il traditore.'
  campaign.sessionZero = { ...campaign.sessionZero, tones: ['Cupo'], lines: ['ragni'], veils: ['tortura'] }
  campaign.frame = {
    id: 'f',
    name: 'Il Lago di Vetro',
    tagline: 'Una città su un lago ghiacciato.',
    designers: '',
    complexity: 1,
    toneFeel: ['Malinconico'],
    themes: ['Memoria'],
    touchstones: [],
    sections: { gmPrinciples: '### Fate Scricchiolare il Ghiaccio\n\nTesto.' },
    sessionZeroQuestions: [],
    source: 'custom',
  }
  const tabby = { ...newPc(), name: 'Tabby', pronouns: 'lei', hooks: 'Cerca la sorella scomparsa', experiences: [{ name: 'Guida di palude', bonus: 2 }] }
  const ghost = { ...newPc(), name: 'Morto', dead: true }
  return {
    campaign,
    pcs: [tabby, ghost],
    combat: null,
    countdowns: [],
    // il diario è dal più recente
    log: [log('Tabby trova la chiave'), log('GM: d20+2 = 14', 'roll'), log('— Inizio sessione 2 —'), log('Evento della sessione 1')],
    fear: 4,
    playerScreen: { ...defaultPlayerScreen(), sceneTitle: 'Il molo' },
  }
}

const options = (over: Partial<PromptOptions> = {}): PromptOptions => ({
  kind: 'png',
  details: '',
  outcome: 'successFear',
  length: 'breve',
  include: { pcs: true, situation: true, history: true, notes: false },
  ...over,
})

describe('testo per il chatbot', () => {
  const ctx = contextFromState(state())

  it('contesto: modello, PG vivi, diario della sessione corrente senza i tiri del GM', () => {
    expect(ctx.frame).toMatchObject({ name: 'Il Lago di Vetro', gmPrinciples: ['Fate Scricchiolare il Ghiaccio'] })
    expect(ctx.pcs.map((p) => p.name)).toEqual(['Tabby'])
    expect(ctx.sessionLog).toEqual([])
    expect(ctx.scene).toBe('Il molo')
  })

  it('include richiesta, campagna, personaggi, situazione e limiti di sicurezza', () => {
    const p = buildPrompt(ctx, options({ details: 'un pescatore' }))
    expect(p).toContain('Crea un PNG che i personaggi possono incontrare adesso: un pescatore.')
    expect(p).toContain('Modello di campagna: Il Lago di Vetro — Una città su un lago ghiacciato.')
    expect(p).toContain('agganci: Cerca la sorella scomparsa')
    expect(p).toContain('Paura del GM: 4 su 12')
    expect(p).toContain('Linee (non devono mai comparire): ragni')
    expect(p).toContain('Veli (solo fuori scena, senza dettagli): tortura')
  })

  it('le note riservate e le sezioni escluse restano fuori', () => {
    expect(buildPrompt(ctx, options())).not.toContain('traditore')
    expect(buildPrompt(ctx, options({ include: { pcs: true, situation: true, history: true, notes: true } }))).not.toContain('Il sindaco è il traditore.')
    const bare = buildPrompt(ctx, options({ include: { pcs: false, situation: false, history: false, notes: false } }))
    expect(bare).not.toContain('## Personaggi')
    expect(bare).not.toContain('## Situazione attuale')
  })

  it('include gli ultimi tre recap e mantiene le note storiche riservate', () => {
    const s = state()
    s.campaign.history = [
      { id: '1', session: 1, title: 'Uno', playerRecap: 'Recap uno', gmNotes: 'Segreto uno', createdAt: 1, updatedAt: 1 },
      { id: '2', session: 2, title: 'Due', playerRecap: 'Recap due', gmNotes: '', createdAt: 2, updatedAt: 2 },
      { id: '3', session: 3, title: 'Tre', playerRecap: 'Recap tre', gmNotes: 'Segreto tre', createdAt: 3, updatedAt: 3 },
      { id: '4', session: 4, title: 'Quattro', playerRecap: 'Recap quattro', gmNotes: '', createdAt: 4, updatedAt: 4 },
      { id: '5', session: 5, title: 'Cinque', playerRecap: 'Recap cinque', gmNotes: 'Segreto cinque', createdAt: 5, updatedAt: 5 },
    ]
    const historyCtx = contextFromState(s)
    const withoutNotes = buildPrompt(historyCtx, options())
    expect(withoutNotes).toContain('Recap tre')
    expect(withoutNotes).toContain('Recap cinque')
    expect(withoutNotes).not.toContain('Recap uno')
    expect(withoutNotes).not.toContain('Segreto cinque')
    expect(buildPrompt(historyCtx, options({ include: { pcs: true, situation: true, history: false, notes: false } }))).not.toContain('Recap tre')
    const withNotes = buildPrompt(historyCtx, options({ include: { pcs: true, situation: true, history: true, notes: true } }))
    expect(withNotes).not.toContain('Segreto cinque')
    expect(historyCtx.previously.every((e) => e.gmNotes === '')).toBe(true)
  })

  it('riepilogo usa solo l’ultima sessione precedente e tronca i recap', () => {
    const s = state()
    s.campaign.history = [
      { id: '1', session: 1, title: 'Uno', playerRecap: 'A'.repeat(1201), gmNotes: '', createdAt: 1, updatedAt: 1 },
      { id: '2', session: 2, title: 'Due', playerRecap: 'Recap recente', gmNotes: '', createdAt: 2, updatedAt: 2 },
    ]
    const p = buildPrompt(contextFromState(s), options({ kind: 'riepilogo' }))
    expect(p).toContain('Recap recente')
    expect(p).not.toContain('A'.repeat(30))
    expect(p).toContain('Non ripetere questo riepilogo: continua da dove finisce.')
    expect(p).toContain('Recap per i giocatori')
  })

  it('complicazione con l’esito scelto; richiesta libera', () => {
    expect(buildPrompt(ctx, options({ kind: 'complicazione', outcome: 'failFear', details: 'scala il muro' }))).toContain(
      '«Fallimento con Paura» («No, e…») mentre scala il muro',
    )
    expect(buildPrompt(ctx, options({ kind: 'libero', details: 'Nomi per tre taverne' }))).toContain('## Richiesta\nNomi per tre taverne')
  })
})

describe('avventura attiva nel prompt', () => {
  const withAdventure = () => {
    const s = state()
    s.campaign.adventures = [
      {
        adventureId: 'a1',
        title: 'Il Pozzo',
        status: 'active',
        currentSceneId: 'sc2',
        playedSceneIds: ['sc1'],
        sceneNotes: { sc2: 'Il ratto è il figlio del mugnaio.' },
        adversaryIds: [],
        environmentIds: [],
        shareable: true,
      },
      { adventureId: 'a2', title: 'Altra', status: 'planned', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: true },
    ]
    return s
  }

  it('titolo, parte e scena in situazione attuale', () => {
    const ctx = contextFromState(withAdventure(), { partTitle: 'Sessione 1', sceneTitle: 'Scena 2. Il pozzo' })
    expect(ctx.adventure).toEqual({ title: 'Il Pozzo', part: 'Sessione 1', scene: 'Scena 2. Il pozzo', sceneNote: '' })
    expect(buildPrompt(ctx, options())).toContain('Avventura in corso: Il Pozzo — Sessione 1, Scena 2. Il pozzo')
  })

  it('gli appunti della scena solo tra le note riservate', () => {
    const ctx = contextFromState(withAdventure(), { partTitle: 'Sessione 1', sceneTitle: 'Scena 2. Il pozzo' })
    expect(buildPrompt(ctx, options())).not.toContain('figlio del mugnaio')
    const withNotes = buildPrompt(ctx, options({ include: { pcs: true, situation: true, history: true, notes: true } }))
    expect(withNotes).not.toContain('figlio del mugnaio')
    expect(ctx.adventure?.sceneNote).toBe('')
  })

  it('senza posizione nota basta il titolo; senza avventura attiva niente', () => {
    expect(buildPrompt(contextFromState(withAdventure()), options())).toContain('Avventura in corso: Il Pozzo\n')
    expect(contextFromState(state()).adventure).toBeNull()
  })
})

describe('PNG della campagna nel prompt', () => {
  const npc = (name: string, ally: boolean) => ({ id: name, name, description: `DESCRIZIONE_${name}`, motivation: `ritrovare il ${name}`, difficulty: 12, ally, shared: false, features: [], notes: `NOTA_SEGRETA_${name}` })
  it('solo nome e motivazione, prima gli alleati, al massimo dodici', () => {
    const s = state()
    s.campaign.npcs = [npc('Ostiario', false), npc('Barcaiola', true), ...Array.from({ length: 14 }, (_, i) => npc(`Comparsa ${i}`, false))]
    const ctx = contextFromState(s)
    expect(ctx.npcs).toHaveLength(12)
    expect(ctx.npcs![0]).toEqual({ name: 'Barcaiola', motivation: 'ritrovare il Barcaiola', ally: true })
    const prompt = buildPrompt(ctx, options({ include: { pcs: true, situation: true, history: true, notes: true, npcs: true } }))
    expect(prompt).toContain('- Barcaiola (alleato del gruppo): vuole ritrovare il Barcaiola')
    expect(prompt).not.toMatch(/NOTA_SEGRETA|DESCRIZIONE_/)
    expect(buildPrompt(ctx, options())).not.toContain('Barcaiola')
  })
})
