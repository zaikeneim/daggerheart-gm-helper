import { describe, expect, it } from 'vitest'
import { buildPrompt, contextFromState, type PromptOptions } from './aiPrompt.ts'
import { draftRecapFromLog } from './sessionLog.ts'
import { emptyCampaign } from './campaign.ts'
import { defaultPlayerScreen, newPc } from '../store/useStore.ts'
import type { LogEntry } from '../types.ts'

const entry = (kind: LogEntry['kind'], text: string): LogEntry => ({ id: text, ts: 1, kind, text })
const options: PromptOptions = { kind: 'riepilogo', details: '', outcome: 'successHope', length: 'breve', include: { pcs: true, situation: true, history: true, notes: true } }
describe('confine pubblico del diario e del prompt', () => {
  it('la bozza non copia note, nomi segreti di scontri o conti, trigger e beat', () => {
    const result = draftRecapFromLog([
      entry('note', 'PRIVATO appunti del GM'),
      entry('combat', 'Inizia lo scontro: PRIVATO alleato traditore'),
      entry('countdown', 'PRIVATO rituale: 1 → 0 — SCATTATO: PRIVATO conseguenza'),
      entry('rest', 'Riposo lungo: PRIVATO progetto'),
    ])
    expect(result).not.toContain('PRIVATO')
    expect(result).toContain('Scontro iniziato')
    expect(result).toContain('Riposo lungo')
  })
  it('neppure una vecchia opzione include.notes abilita note GM o testo importato', () => {
    const campaign = emptyCampaign()
    campaign.notes = 'PRIVATO campagna'
    campaign.history = [{ id: 'h', session: 1, title: 'Sessione 1', playerRecap: 'Recap approvato', gmNotes: 'PRIVATO storico', createdAt: 0, updatedAt: 0 }]
    campaign.adventures = [{ adventureId: 'a', title: 'Avventura', status: 'active', currentSceneId: 's', playedSceneIds: [], sceneNotes: { s: 'PRIVATO scena' }, adversaryIds: [], environmentIds: [], shareable: false }]
    campaign.frame = { id: 'imp-frame', source: 'import', name: 'Modello', tagline: 'PRIVATO manuale', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: { gmPrinciples: '### PRIVATO titolo importato' }, sessionZeroQuestions: [] }
    const pc = { ...newPc(), name: 'Nora' }
    const ctx = contextFromState({ campaign, pcs: [pc], combat: null, fear: 2,
      log: [entry('note', 'PRIVATO diario'), entry('rest', 'Riposo breve: PRIVATO mossa')],
      countdowns: [{ id: 'c', name: 'PRIVATO conto', start: 4, current: 3, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }],
      playerScreen: { ...defaultPlayerScreen(), sceneTitle: 'Scena pubblica', sceneText: 'PRIVATO testo importato' },
    })
    expect(JSON.stringify(ctx)).not.toContain('PRIVATO')
    const result = buildPrompt({ ...ctx, notes: 'PRIVATO contesto esterno' }, options)
    expect(result).not.toContain('PRIVATO')
    expect(result).toContain('Recap approvato')
    expect(result).toContain('Scena pubblica')
  })
  it('i dettagli dei tiri non vengono copiati, ma resta un esito strutturato', () => {
    const e = entry('roll', 'PRIVATO: Esperienza e bonus importati')
    e.data = { roll: { who: 'Nora', outcome: 'hope', reaction: false } }
    const result = draftRecapFromLog([e, entry('roll', 'GM: PRIVATO d20')])
    expect(result).toContain('Tiro con Speranza')
    expect(result).not.toContain('PRIVATO')
  })
})
