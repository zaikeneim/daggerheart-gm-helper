import { describe, expect, it } from 'vitest'
import { QUESTION_BANK, QUESTION_MOMENTS } from '../data/questions.ts'
import { composeQuestions, fillTemplate, questionLine, type QuestionContext } from './questions.ts'

const pc = (id: string, name: string, over = {}) => ({ id, name, classId: 'bard' as const, className: 'Bardo', ancestry: 'Elfo', community: 'Erudita', hooks: [], experiences: [], ...over })
const empty: QuestionContext = { pcs: [], places: [], cast: [], factions: [], adversaries: [] }
let seed = 1
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

describe('domande contestuali', () => {
  it('riempie i segnaposto e salta le domande senza dati', () => {
    const ctx = { ...empty, pcs: [pc('a', 'Aria'), pc('b', 'Bram')], places: ['Rocca Nera'] }
    expect(fillTemplate('Cosa senti a {luogo}?', ctx, ctx.pcs[0], rng)?.text).toBe('Cosa senti a Rocca Nera?')
    expect(fillTemplate('Cosa sai di {png}?', ctx, ctx.pcs[0], rng)).toBeUndefined()
    expect(fillTemplate('Cosa pensi di {altro}?', ctx, ctx.pcs[0], rng)?.text).toBe('Cosa pensi di Bram?')
    expect(fillTemplate('{png} guarda {png}', { ...ctx, cast: ['Ida', 'Olo'] }, undefined, rng)?.text).toMatch(/^(Ida guarda Ida|Olo guarda Olo)$/)
  })

  it('preferisce le domande legate alla partita e le distribuisce tra i PG', () => {
    const ctx = { ...empty, pcs: [pc('a', 'Aria', { hooks: ['Il debito col Sindacato'] }), pc('b', 'Bram')], places: ['Rocca Nera'], factions: ['Sindacato'] }
    const qs = composeQuestions(ctx, 'luogo', 6, rng)
    expect(qs).toHaveLength(6)
    expect(qs.slice(0, 3).every((q) => q.uses.some((u) => u !== 'pg' && u !== 'altro'))).toBe(true)
    expect(new Set(qs.map((q) => q.to)).size).toBe(2)
    expect(composeQuestions(ctx, 'passato', 4, rng, 'a').every((q) => q.to === 'Aria')).toBe(true)
  })

  it('ogni momento ha domande anche senza dati di campagna', () => {
    for (const m of QUESTION_MOMENTS) {
      expect(composeQuestions({ ...empty, pcs: [pc('a', 'Aria'), pc('b', 'Bram')] }, m.id, 3, rng).length, m.id).toBeGreaterThan(0)
    }
    expect(QUESTION_BANK.length).toBeGreaterThan(120)
  })
})

describe('voce delle domande sui legami', () => {
  const ctx = { ...empty, pcs: [pc('a', 'Aria'), pc('b', 'Bram')] }
  const fixed = () => 0

  it('per default parla tra giocatori dei rispettivi personaggi', () => {
    const [question] = composeQuestions(ctx, 'legami', 1, fixed, 'a')
    expect(question.to).toBe('Giocatore di Aria al giocatore di Bram')
    expect(question.text).toBe('Quale promessa ha fatto il tuo personaggio al mio e non ha ancora mantenuto?')
    expect(questionLine(question)).toBe(`${question.to}: ${question.text}`)
  })

  it('dal PG produce una battuta pronunciata al compagno, senza rivolgersi a se stesso', () => {
    const questions = composeQuestions(ctx, 'legami', 10, fixed, 'a', 'character')
    expect(questions).toHaveLength(10)
    expect(questions.every((question) => question.to === 'Aria a Bram')).toBe(true)
    expect(questions[0].text).toBe('Quale promessa mi hai fatto e non hai ancora mantenuto?')
    expect(questions.every((question) => !question.text.includes('tuo personaggio') && !question.text.includes('{'))).toBe(true)
  })

  it('richiede almeno due PG per entrambe le voci', () => {
    for (const voice of ['players', 'character'] as const) {
      expect(composeQuestions(empty, 'legami', 6, fixed, undefined, voice)).toEqual([])
      expect(composeQuestions({ ...empty, pcs: [ctx.pcs[0]] }, 'legami', 6, fixed, undefined, voice)).toEqual([])
    }
  })

  it('distribuisce le domande tra interlocutori distinti e conserva gli altri momenti', () => {
    const questions = composeQuestions(ctx, 'legami', 6, fixed)
    expect(new Set(questions.map((question) => question.to))).toEqual(new Set(['Giocatore di Aria al giocatore di Bram', 'Giocatore di Bram al giocatore di Aria']))
    expect(composeQuestions(ctx, 'luogo', 3, fixed, 'a', 'players')).toEqual(composeQuestions(ctx, 'luogo', 3, fixed, 'a', 'character'))
  })
})
