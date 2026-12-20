import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { redoLast, startUndoRecorder, undoLast, UNDO_LIMIT, useUndo } from './undo.ts'
import { useStore } from './useStore.ts'

let clock = 0
let typing = false
let stop: () => void

beforeEach(() => {
  useStore.getState().resetAll()
  useUndo.setState({ steps: [] })
  clock = 0
  typing = false
  stop = startUndoRecorder(useStore, () => clock, () => typing)
})
afterEach(() => stop())

describe('annulla al tavolo', () => {
  it('ripete più passi in ordine e abbandona la sequenza dopo una nuova azione', () => {
    const id = useStore.getState().addPc()
    clock = 5000
    useStore.getState().changeFear(2, 'rinforzi')
    clock = 10000
    useStore.getState().markPc(id, 'stress', 1, 'pressione')
    undoLast()
    undoLast()
    expect(redoLast()).toContain('rinforzi')
    expect(redoLast()).toContain('pressione')
    expect(useStore.getState().fear).toBe(2)
    expect(useStore.getState().pcs[0].stressMarked).toBe(1)
    undoLast()
    clock = 15000
    useStore.getState().changeFear(-1)
    expect(redoLast()).toBeNull()
    expect(useStore.getState().fear).toBe(1)
  })

  it('blocca Ripeti se una modifica non registrata ha cambiato la scheda', () => {
    const id = useStore.getState().addPc()
    clock = 5000
    useStore.getState().changeFear(1)
    undoLast()
    typing = true
    useStore.getState().updatePc(id, { name: 'Rima' })
    expect(redoLast()).toBeNull()
    expect(useStore.getState().pcs[0].name).toBe('Rima')
  })

  it('annulla l’ultima azione e scrive nel diario cosa è stato annullato', () => {
    const id = useStore.getState().addPc()
    clock = 5000
    useStore.getState().markPc(id, 'hp', 2, 'colpo di spada')
    expect(useStore.getState().pcs[0].hpMarked).toBe(2)
    const label = undoLast()
    expect(label).toContain('colpo di spada')
    expect(useStore.getState().pcs[0].hpMarked).toBe(0)
    expect(useStore.getState().log[0].text).toBe(`Annullato: ${label}`)
    expect(useUndo.getState().steps).toHaveLength(1) // resta l'aggiunta del PG
  })

  it('i clic ravvicinati sono un passo solo, quelli distanti no', () => {
    clock = 1000
    useStore.getState().changeFear(1, 'a')
    clock = 1400
    useStore.getState().changeFear(1, 'b')
    clock = 5000
    useStore.getState().changeFear(1, 'c')
    expect(useUndo.getState().steps).toHaveLength(2)
    undoLast()
    expect(useStore.getState().fear).toBe(2)
    undoLast()
    expect(useStore.getState().fear).toBe(0)
    expect(undoLast()).toBeNull()
  })

  it('azioni diverse in rapida successione restano passi distinti; una sola azione è un passo', () => {
    clock = 1000
    const id = useStore.getState().addPc()
    clock = 1500
    useStore.getState().markPc(id, 'hp', 1, 'colpo')
    expect(useUndo.getState().steps).toHaveLength(2)
    undoLast()
    expect(useStore.getState().pcs).toHaveLength(1)
    // un riposo: PG e Paura nello stesso istante
    clock = 9000
    useStore.setState({ pcs: useStore.getState().pcs.map((p) => ({ ...p, hope: 3 })) })
    clock = 9020
    useStore.getState().changeFear(2, 'riposo')
    expect(useUndo.getState().steps).toHaveLength(2)
  })

  it('creare un PG e segnarne subito i PF sono due azioni annullabili separatamente', () => {
    const id = useStore.getState().addPc()
    useStore.getState().markPc(id, 'hp', 1, 'colpo')
    expect(useUndo.getState().steps).toHaveLength(2)

    undoLast()
    expect(useStore.getState().pcs).toHaveLength(1)
    expect(useStore.getState().pcs[0].hpMarked).toBe(0)
    undoLast()
    expect(useStore.getState().pcs).toHaveLength(0)
  })

  it('ignora ciò che si scrive nei campi, tiene al massimo 20 passi e si svuota cambiando campagna', () => {
    typing = true
    useStore.getState().changeFear(1)
    expect(useUndo.getState().steps).toHaveLength(0)
    typing = false
    for (let i = 0; i < UNDO_LIMIT + 5; i++) {
      clock += 5000
      useStore.getState().setFear(i % 12)
    }
    expect(useUndo.getState().steps.length).toBeLessThanOrEqual(UNDO_LIMIT)
    useStore.setState({ activeCampaignId: 'altra' })
    expect(useUndo.getState().steps).toHaveLength(0)
  })
})
