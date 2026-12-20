import { describe, expect, it } from 'vitest'
import { newNpc } from './npcs.ts'
import { answerCurrent, currentPlayer, discardCurrent, drawQuestions, parseQuestionLines, playersFromPcs, readVillainBuilder, startSession, undoLast, villainNpc } from './villain.ts'

let n = 0
const id = () => `q${++n}`
/** Generatore ripetibile: sempre il primo elemento rimasto */
const first = () => 0

const deck = [
  { text: 'Quale ponte inventato ha fatto crollare?', homebrew: false },
  { text: 'Chi le ha venduto la lanterna spenta?', homebrew: false },
  { text: 'Perché teme la pioggia di sale?', homebrew: true },
  { text: 'Dove nasconde la chiave di vetro?', homebrew: false },
]

describe('creazione del nemico', () => {
  it('domande del GM: una per riga, numeri ed elenchi tolti, doppioni e vuoti scartati', () => {
    expect(parseQuestionLines('1. Chi lo ha tradito?\n\n- chi lo ha tradito?\n2) Dove dorme?\n• Cosa sogna?')).toEqual(['Chi lo ha tradito?', 'Dove dorme?', 'Cosa sogna?'])
  })

  it('pesca senza ripetizioni, mai più domande del mazzo', () => {
    const drawn = drawQuestions([...deck, { text: ' quale ponte inventato ha fatto crollare? ', homebrew: true }], 10, id)
    expect(drawn).toHaveLength(4)
    expect(new Set(drawn.map((q) => q.text)).size).toBe(4)
    expect(drawQuestions(deck, 2, id, first).map((q) => q.text)).toEqual([deck[0].text, deck[1].text])
    expect(drawQuestions(deck, 0, id)).toEqual([])
  })

  it('turni: chi è di turno può passare la domanda, il turno va comunque avanti; lo scarto non cambia turno', () => {
    let s = startSession('v', ['Ada', 'Bruno', 'Cleo'], drawQuestions(deck, 4, id, first), 'domande inventate', 1)
    expect(currentPlayer(s)).toBe('Ada')
    s = answerCurrent(s, 'Cleo', 'Il ponte dei mugnai.')
    expect(s.answers[0]).toMatchObject({ player: 'Cleo', question: deck[0].text, homebrew: false })
    expect(currentPlayer(s)).toBe('Bruno')
    s = discardCurrent(s)
    expect(currentPlayer(s)).toBe('Bruno')
    expect(s.queue[0].text).toBe(deck[2].text)
    expect(answerCurrent(s, 'Bruno', '   ')).toBe(s)
    s = answerCurrent(s, '', 'Le ricorda il naufragio.')
    expect(s.answers[1]).toMatchObject({ player: 'Bruno', homebrew: true })
    expect(currentPlayer(s)).toBe('Cleo')
  })

  it('annulla l’ultima mossa: la domanda torna in cima con il turno di allora', () => {
    let s = startSession('v', ['Ada', 'Bruno'], drawQuestions(deck, 3, id, first), 'domande inventate', 1)
    s = answerCurrent(s, 'Ada', 'Risposta inventata.')
    s = discardCurrent(s)
    s = undoLast(s, id)
    expect(s.queue[0].text).toBe(deck[1].text)
    expect(s.discarded).toEqual([])
    s = undoLast(s, id)
    expect(s.queue.map((q) => q.text)).toEqual([deck[0].text, deck[1].text, deck[2].text])
    expect(s.answers).toEqual([])
    expect(currentPlayer(s)).toBe('Ada')
    expect(undoLast(s, id)).toBe(s)
  })

  it('il PNG nemico porta risposte e contrassegno homebrew solo se una domanda era del GM', () => {
    let s = startSession('v', ['Ada'], drawQuestions(deck, 3, id, first), 'PDF «inventato.pdf»', 1)
    s = answerCurrent(s, 'Ada', 'Uno.')
    s = answerCurrent(s, 'Ada', 'Due.')
    const official = villainNpc(newNpc('n1', 'Regina inventata'), s)
    expect(official).toMatchObject({ role: 'villain', homebrew: false, name: 'Regina inventata' })
    expect(official.villainAnswers).toHaveLength(2)
    expect(official.notes).toContain('2 risposte (PDF «inventato.pdf»)')
    s = answerCurrent(s, 'Ada', 'Tre.')
    expect(villainNpc(newNpc('n2', 'Altro'), s).homebrew).toBe(true)
  })

  it('giocatori proposti dai PG, senza doppioni; lettura difensiva dello stato salvato', () => {
    expect(playersFromPcs([{ name: 'Lira', player: 'Ada' }, { name: 'Tomo', player: '' }, { name: 'Vesta', player: 'Ada' }])).toEqual(['Ada', 'Tomo'])
    expect(readVillainBuilder(undefined)).toEqual({ questions: [] })
    expect(readVillainBuilder({ questions: ['Chi?', 7, 'Chi?'], session: { id: 3 } })).toEqual({ questions: ['Chi?'] })
    const saved = readVillainBuilder({
      questions: [],
      session: { id: 'v', players: ['Ada', ''], turn: 5, queue: [{ id: 'a', text: 'Dove?' }, { text: 'senza id' }], answers: [], discarded: [], moves: ['answer'], source: 'x', startedAt: 1 },
    })
    expect(saved.session).toMatchObject({ players: ['Ada'], turn: 0, queue: [{ id: 'a', text: 'Dove?', homebrew: false }], moves: [] })
  })
})
