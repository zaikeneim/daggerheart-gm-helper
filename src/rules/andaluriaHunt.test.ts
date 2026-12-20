import { describe, expect, it } from 'vitest'
import { andaluriaHuntProblem, HUNT_LIMITS, HUNT_PHASES, resolveAndaluriaHunt, sanitizeAndaluriaHunt, type AndaluriaHunt, type AndaluriaHuntRequest, type HuntQuestion } from './andaluriaHunt.ts'

const questions: HuntQuestion[] = ['identity', 'motive', 'lair', 'weakness']
const hunt = (): AndaluriaHunt => ({
  version: 1, id: 'hunt-1', title: 'Il mulino silenzioso', phase: 'arrival',
  monster: { identity: 'Uno spirito', motive: 'Essere ricordato', lair: 'Il vecchio mulino', weakness: 'Un funerale' },
  clues: questions.map((question, i) => ({ id: `clue-${i}`, question, prepared: `Indizio preparato ${i + 1}` })),
})
const reveal = (state: AndaluriaHunt = hunt(), clueId = 'clue-0', at = -120) => resolveAndaluriaHunt(state, { kind: 'reveal', huntId: state.id, clueId, text: 'Impronte bagnate attraversano la stanza.', at })
const command = (request: unknown) => request as AndaluriaHuntRequest

describe('Caccia opzionale di Andaluria', () => {
  it('non inventa una scheda per campagne precedenti o input assenti', () => {
    for (const raw of [undefined, null, false, 0, '', [], {}]) expect(sanitizeAndaluriaHunt(raw)).toBeUndefined()
    expect(resolveAndaluriaHunt(undefined, { kind: 'update', hunt: hunt() }).state).toBeUndefined()
    expect(resolveAndaluriaHunt(undefined, { kind: 'reveal', huntId: 'hunt-1', clueId: 'clue-0', text: 'Fatto', at: 0 }).state).toBeUndefined()
  })

  it('crea soltanto su richiesta esplicita, conservando ID e testi senza mutare la bozza', () => {
    const draft = hunt(), before = structuredClone(draft)
    const result = resolveAndaluriaHunt(undefined, { kind: 'create', hunt: draft })
    expect(result.state).toEqual(draft)
    expect(result.state).not.toBe(draft)
    expect(result.state!.monster).not.toBe(draft.monster)
    expect(result.state!.clues[0]).not.toBe(draft.clues[0])
    expect(draft).toEqual(before)
    expect(resolveAndaluriaHunt(draft, { kind: 'create', hunt: { ...draft, id: 'replacement' } }).state).toBeUndefined()
    expect(resolveAndaluriaHunt(null, { kind: 'create', hunt: draft }).state).toBeUndefined()
  })

  it('ammette preparazione incompleta delle quattro risposte e quattro–sei indizi', () => {
    const draft = hunt()
    draft.monster = { identity: '', motive: '', lair: '', weakness: '' }
    expect(andaluriaHuntProblem(draft)).toBeNull()
    draft.clues.push({ id: 'fifth', question: 'identity', prepared: 'Una testimonianza' }, { id: 'sixth', question: 'weakness', prepared: 'Una traccia' })
    expect(andaluriaHuntProblem(draft)).toBeNull()
  })

  it('consente tutte le fasi senza imporre una sequenza né alterare gli indizi', () => {
    const current = hunt()
    for (const phase of Object.keys(HUNT_PHASES) as AndaluriaHunt['phase'][]) {
      const result = resolveAndaluriaHunt(current, { kind: 'update', hunt: { ...current, phase } })
      expect(result.state?.phase).toBe(phase)
      expect(result.state?.clues).toEqual(current.clues)
    }
  })

  it('rende concreto un indizio con tempo esplicito e lascia immutata la preparazione', () => {
    const current = hunt(), before = structuredClone(current), result = reveal(current)
    expect(result.state!.clues[0].revealed).toEqual({ text: 'Impronte bagnate attraversano la stanza.', at: -120 })
    expect(result.state!.clues[0].prepared).toBe(before.clues[0].prepared)
    expect(result.state!.clues.slice(1)).toEqual(before.clues.slice(1))
    expect(current).toEqual(before)
    expect(reveal(result.state!).state).toBeUndefined()
  })

  it('aggiorna appunti e indizi nascosti conservando i fatti già rivelati', () => {
    const current = reveal().state!, update = structuredClone(current)
    update.title = 'Il mulino ricordato'
    update.phase = 'investigation'
    update.monster.motive = 'Una diversa interpretazione del GM'
    update.clues[1].prepared = 'Preparazione adattata alle scelte del gruppo'
    const result = resolveAndaluriaHunt(current, { kind: 'update', hunt: update })
    expect(result.state).toEqual(update)
    expect(result.state!.clues[0]).toEqual(current.clues[0])
  })

  it.each(['remove', 'id', 'prepared', 'question', 'text', 'at', 'unreveal'] as const)('rifiuta la perdita o riscrittura di un fatto rivelato: %s', (change) => {
    const current = reveal().state!, update = structuredClone(current)
    if (change === 'remove') update.clues[0] = { id: 'replacement', question: 'identity', prepared: 'Nuovo indizio' }
    if (change === 'id') update.clues[0].id = 'new-id'
    if (change === 'prepared') update.clues[0].prepared = 'Testo riscritto'
    if (change === 'question') update.clues[0].question = 'weakness'
    if (change === 'text') update.clues[0].revealed!.text = 'Un altro fatto'
    if (change === 'at') update.clues[0].revealed!.at = 1
    if (change === 'unreveal') delete update.clues[0].revealed
    expect(resolveAndaluriaHunt(current, { kind: 'update', hunt: update }).state).toBeUndefined()
    expect(current.clues[0].revealed?.at).toBe(-120)
  })

  it('impedisce di aggirare il comando di rivelazione con creazione o aggiornamento', () => {
    const revealed = reveal().state!
    expect(resolveAndaluriaHunt(undefined, { kind: 'create', hunt: revealed }).state).toBeUndefined()
    expect(resolveAndaluriaHunt(hunt(), { kind: 'update', hunt: revealed }).state).toBeUndefined()
  })

  it('whitelist del backup: conserva fatti e ID, scarta proprietà sconosciute, produce copie indipendenti', () => {
    const current = reveal().state!
    const dirty = { ...current, hidden: 'extra', monster: { ...current.monster, extra: 'extra' }, clues: current.clues.map((clue) => ({ ...clue, extra: 'extra', ...(clue.revealed ? { revealed: { ...clue.revealed, extra: 'extra' } } : {}) })) }
    const clean = sanitizeAndaluriaHunt(dirty)!
    expect(clean).toEqual(current)
    clean.clues[0].revealed!.text = 'Modifica locale'
    expect(current.clues[0].revealed!.text).toBe('Impronte bagnate attraversano la stanza.')
  })

  it.each([
    { version: 2 }, { id: '' }, { id: ' padded ' }, { id: 'bad\nidentifier' }, { id: 'i'.repeat(HUNT_LIMITS.id + 1) },
    { title: ' ' }, { title: 't'.repeat(HUNT_LIMITS.title + 1) }, { phase: 'unknown' },
    { monster: null }, { monster: { identity: 'one' } }, { monster: { ...hunt().monster, motive: 5 } },
    { monster: { ...hunt().monster, motive: 'x'.repeat(HUNT_LIMITS.answer + 1) } },
    { clues: [] }, { clues: hunt().clues.slice(0, 3) }, { clues: Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, question: 'identity', prepared: 'Testo' })) },
    { clues: [null, ...hunt().clues.slice(1)] }, { clues: new Array(4) },
    { clues: hunt().clues.map((clue) => ({ ...clue, id: 'duplicate' })) },
    { clues: hunt().clues.map((clue, i) => i ? clue : { ...clue, id: 'hunt-1' }) },
    { clues: hunt().clues.map((clue) => ({ ...clue, question: '__proto__' })) },
    { clues: hunt().clues.map((clue) => ({ ...clue, prepared: ' ' })) },
    { clues: hunt().clues.map((clue) => ({ ...clue, prepared: 'x'.repeat(HUNT_LIMITS.clue + 1) })) },
    { clues: hunt().clues.map((clue) => ({ ...clue, revealed: null })) },
    { clues: hunt().clues.map((clue) => ({ ...clue, revealed: { text: '', at: 0 } })) },
    { clues: hunt().clues.map((clue) => ({ ...clue, revealed: { text: 'Fatto', at: Infinity } })) },
  ])('rifiuta senza dati parziali una scheda malformata: %j', (patch) => {
    const malformed = { ...hunt(), ...patch }
    expect(andaluriaHuntProblem(malformed)).toBeTruthy()
    expect(sanitizeAndaluriaHunt(malformed)).toBeUndefined()
    expect(resolveAndaluriaHunt(malformed, { kind: 'update', hunt: hunt() }).state).toBeUndefined()
    expect(resolveAndaluriaHunt(undefined, command({ kind: 'create', hunt: malformed })).state).toBeUndefined()
  })

  it.each([undefined, null, false, [], {}, { kind: 'other' }, { kind: 'create' }, { kind: 'update' }, { kind: 'reveal' }])('valida anche comandi non affidabili: %j', (request) => {
    expect(resolveAndaluriaHunt(hunt(), command(request)).state).toBeUndefined()
  })

  it.each([
    { huntId: 'other' }, { clueId: 'missing' }, { text: '' }, { text: 'x'.repeat(HUNT_LIMITS.clue + 1) },
    { at: undefined }, { at: 0.5 }, { at: NaN }, { at: Infinity }, { at: Number.MAX_SAFE_INTEGER }, { at: -HUNT_LIMITS.time - 1 },
  ])('rifiuta una rivelazione incompleta o invalida: %j', (patch) => {
    expect(resolveAndaluriaHunt(hunt(), command({ kind: 'reveal', huntId: 'hunt-1', clueId: 'clue-0', text: 'Fatto', at: 0, ...patch })).state).toBeUndefined()
  })
})
