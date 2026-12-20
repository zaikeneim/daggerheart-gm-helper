import { describe, expect, it } from 'vitest'
import type { CampaignHistoryEntry } from '../types.ts'
import { campaignWishes, feedbackRecorded, recordSessionFeedback, sessionEntry, sessionFeedback, setWishStatus } from './starsWishes.ts'

// Sessioni, giocatori e desideri inventati
const ids = () => { let n = 0; return (p: string) => `${p}-${++n}` }
const entry = (patch: Partial<CampaignHistoryEntry> = {}): CampaignHistoryEntry => ({ id: 'h1', session: 1, title: 'Sessione 1', playerRecap: 'Recap inventato', gmNotes: 'Segreto inventato', createdAt: 1, updatedAt: 1, ...patch })
const star = (from: string, text: string, extra = {}) => ({ from, text, ...extra })

describe('stelle e desideri', () => {
  it('crea la voce della sessione se manca e conserva recap e note di una voce esistente', () => {
    const created = recordSessionFeedback([], { session: 3, stars: [star('Ada', 'Il duello sul ponte', { fromPcId: 'p', toPcId: 'q' })], wishes: [star('GM', 'Più esplorazione')] }, ids(), 50)
    expect(created.history).toHaveLength(1)
    expect(created.history![0]).toMatchObject({ session: 3, title: 'Sessione 3', playerRecap: '', gmNotes: '', createdAt: 50 })
    expect(sessionFeedback(created.history![0])).toEqual({ recordedAt: 50, stars: [{ id: 'star-1', from: 'Ada', fromPcId: 'p', toPcId: 'q', text: 'Il duello sul ponte' }], wishes: [{ id: 'wish-2', from: 'GM', text: 'Più esplorazione', status: 'open' }] })
    const existing = recordSessionFeedback([entry()], { session: 1, stars: [star('', 'Anonima inventata')], wishes: [] }, ids(), 60)
    expect(existing.entryId).toBe('h1')
    expect(existing.history![0]).toMatchObject({ playerRecap: 'Recap inventato', gmNotes: 'Segreto inventato', updatedAt: 60 })
    expect(feedbackRecorded(existing.history!, 1)).toBe(true)
    expect(feedbackRecorded(existing.history!, 2)).toBe(false)
  })

  it('ignora le righe vuote, rifiuta un giro tutto vuoto e testi troppo lunghi', () => {
    expect(recordSessionFeedback([], { session: 1, stars: [star('Ada', '  ')], wishes: [star('GM', '')] }, ids(), 1).problem).toContain('almeno una')
    expect(recordSessionFeedback([], { session: 1, stars: [star('Ada', 'x'.repeat(601))], wishes: [] }, ids(), 1).problem).toContain('600')
    expect(recordSessionFeedback([], { session: 0, stars: [star('Ada', 'Ok')], wishes: [] }, ids(), 1).problem).toBeTruthy()
  })

  it('i desideri aperti attraversano le sessioni; esauditi e lasciati cadere restano nello storico e si riaprono', () => {
    let history = recordSessionFeedback([], { session: 1, stars: [], wishes: [star('Ada', 'Rivedere il drago'), star('Bo', 'Un mercato')] }, ids(), 1).history!
    history = recordSessionFeedback(history, { session: 2, stars: [], wishes: [star('GM', 'Più pause')] }, ids(), 2).history!
    expect(campaignWishes(history).map((w) => [w.session, w.wish.text])).toEqual([[1, 'Rivedere il drago'], [1, 'Un mercato'], [2, 'Più pause']])
    const first = campaignWishes(history)[0]
    history = setWishStatus(history, first.entryId, first.wish.id, 'granted', 4, 9).history!
    expect(campaignWishes(history).map((w) => w.wish.text)).toEqual(['Un mercato', 'Più pause'])
    expect(campaignWishes(history, 'granted')[0].wish).toMatchObject({ status: 'granted', resolvedSession: 4 })
    const reopened = setWishStatus(history, first.entryId, first.wish.id, 'open', 5, 10).history!
    expect(campaignWishes(reopened, 'open')[0].wish).not.toHaveProperty('resolvedSession')
    expect(setWishStatus(history, 'missing', first.wish.id, 'dropped', 4, 9).problem).toBeTruthy()
  })

  it('rifare il giro sostituisce stelle e desideri aperti, ma conserva quelli già esauditi', () => {
    let history = recordSessionFeedback([], { session: 1, stars: [star('Ada', 'Prima')], wishes: [star('Ada', 'Vecchio'), star('Bo', 'Esaudito')] }, ids(), 1).history!
    const granted = campaignWishes(history).find((w) => w.wish.text === 'Esaudito')!
    history = setWishStatus(history, granted.entryId, granted.wish.id, 'granted', 1, 2).history!
    history = recordSessionFeedback(history, { session: 1, stars: [star('Ada', 'Seconda')], wishes: [star('Ada', 'Nuovo')] }, ids(), 3).history!
    expect(sessionFeedback(history[0])!.stars.map((s) => s.text)).toEqual(['Seconda'])
    expect(sessionFeedback(history[0])!.wishes.map((w) => [w.text, w.status])).toEqual([['Esaudito', 'granted'], ['Nuovo', 'open']])
  })

  it('dati importati malformati: le voci non valide si scartano senza eccezioni', () => {
    const raw = { stars: [{ id: 's', from: 'Ada', text: 'Valida' }, { id: '', from: 'X', text: 'senza id' }, null], wishes: [{ id: 'w', from: 'Bo', text: 'Ok', status: 'boh' }, { id: 'w2', from: 'Bo', text: 'Ok', status: 'granted', resolvedSession: -1 }] }
    const read = sessionFeedback({ feedback: raw as never })
    expect(read?.stars.map((s) => s.id)).toEqual(['s'])
    expect(read?.wishes).toEqual([{ id: 'w2', from: 'Bo', text: 'Ok', status: 'granted' }])
    for (const bad of [null, [], 'x', { stars: 'no' }]) expect(sessionFeedback({ feedback: bad as never })).toBeUndefined()
    expect(sessionEntry([entry({ id: 'a', createdAt: 1 }), entry({ id: 'b', createdAt: 5 })], 1)?.id).toBe('b')
  })
})
