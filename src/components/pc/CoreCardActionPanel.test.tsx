// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { CORE_CARDS, type CoreCardKey } from '../../rules/coreCardRules.ts'
import { newPc, useStore } from '../../store/useStore.ts'
import type { PcDomainCard } from '../../types.ts'
import { blankAdversary } from '../../store/factories.ts'
import { startUndoRecorder, undoLast, useUndo } from '../../store/undo.ts'
import { CoreCardActionPanel } from './CoreCardActionPanel.tsx'

const owned = (key: CoreCardKey, id = 'owned'): PcDomainCard => ({ id, card: { id: `template-${id}`, name: CORE_CARDS[key].names[0], domain: CORE_CARDS[key].domain, level: CORE_CARDS[key].level, type: CORE_CARDS[key].type, source: 'custom', recallCost: 1, text: 'Testo originale di prova.' }, inLoadout: true, exhausted: false, tokens: 0 })
const confirmation = () => screen.getByRole('checkbox', { name: /Confermo portate/ })
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Alda', level: 5, classId: 'wizard', spellcastTrait: 'knowledge', hope: 6, traits: { agility: 3, strength: 0, finesse: 0, instinct: 1, presence: 1, knowledge: 3 }, domainCards: [owned('flight')] }, { ...newPc(), id: 'q', name: 'Berto', hpMarked: 3, stressMarked: 3 }], log: [] })
})
afterEach(cleanup)

it('attiva Volare solo dopo esito e conferma, poi mostra i gettoni senza cambiare le statistiche', async () => {
  const before = useStore.getState().pcs[0], lastRoll = useStore.getState().lastRoll
  render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
  change('Esito del tiro risolto al tavolo', 'success')
  expect(useStore.getState().pcs[0].coreCards).toBeUndefined()
  await userEvent.click(confirmation())
  await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
  expect(useStore.getState().pcs[0].coreCards?.ongoing).toMatchObject([{ kind: 'flight', targetIds: ['p'], tokens: 3 }])
  expect(screen.getByText(/Volare attivo · 3 gettoni/)).toBeTruthy()
  expect(useStore.getState().pcs[0].traits).toEqual(before.traits)
  expect(useStore.getState().lastRoll).toBe(lastRoll)
  expect((screen.getByRole('button', { name: 'Conferma azione della carta' }) as HTMLButtonElement).disabled).toBe(true)
})

it('mostra un esito mancante senza applicare costi o effetti', async () => {
  const before = useStore.getState()
  render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
  await userEvent.click(confirmation())
  await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
  expect(screen.getByRole('alert').textContent).toContain('tiro risolto al tavolo')
  expect(useStore.getState()).toBe(before)
})

it('una modifica del tavolo dopo l’apertura richiede revisione senza perdere le scelte o applicare costi', async () => {
  render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
  change('Esito del tiro risolto al tavolo', 'success')
  act(() => useStore.getState().changeFear(1))
  const before = useStore.getState()
  expect(screen.getByRole('alert').textContent).toContain('Tavolo modificato')
  expect((screen.getByRole('button', { name: 'Conferma azione della carta' }) as HTMLButtonElement).disabled).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: 'Ricarica il tavolo e rivedi' }))
  expect(useStore.getState().pcs).toEqual(before.pcs)
  expect(useStore.getState().fear).toBe(1)
  expect((screen.getByLabelText('Esito del tiro risolto al tavolo') as HTMLSelectElement).value).toBe('success')
  expect((confirmation() as HTMLInputElement).checked).toBe(false)
  await userEvent.click(confirmation())
  await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
  expect(useStore.getState().pcs[0].coreCards?.ongoing[0].kind).toBe('flight')
  expect(useStore.getState().fear).toBe(1)
})

it('ricarica anche una modifica salvata da un’altra finestra e richiede una nuova conferma', async () => {
  const stop = startUndoRecorder()
  try {
    act(() => useStore.getState().changeFear(1))
    expect(useUndo.getState().steps.length).toBeGreaterThan(0)
    render(<CoreCardActionPanel pcId="p" cardId="owned" />)
    await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
    change('Esito del tiro risolto al tavolo', 'success')
    localStorage.setItem('daggerheart-gm-helper:fear', '2')
    await userEvent.click(confirmation())
    fireEvent.submit(screen.getByRole('button', { name: 'Conferma azione della carta' }).closest('form')!)
    expect(screen.getByRole('alert').textContent).toContain('Tavolo modificato')
    expect(useStore.getState().pcs[0].coreCards).toBeUndefined()
    await userEvent.click(screen.getByRole('button', { name: 'Ricarica il tavolo e rivedi' }))
    expect(useStore.getState().fear).toBe(2)
    expect(useUndo.getState().steps).toHaveLength(0)
    expect((confirmation() as HTMLInputElement).checked).toBe(false)
    await userEvent.click(confirmation())
    await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
    expect(useStore.getState().pcs[0].coreCards?.ongoing).toHaveLength(1)
    expect(useStore.getState().fear).toBe(2)
    act(() => { undoLast() })
    expect(useStore.getState().fear).toBe(2)
    expect(useStore.getState().pcs[0].coreCards?.ongoing ?? []).toHaveLength(0)
  } finally { stop() }
})

it('Mani Guaritrici seleziona l’altro PG e registra il recupero scelto una sola volta', async () => {
  useStore.setState({ pcs: useStore.getState().pcs.map((pc) => pc.id === 'p' ? { ...pc, domainCards: [owned('healingHands')] } : pc) })
  render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
  change('Esito del tiro risolto al tavolo', 'success')
  change('Personaggio destinatario', 'q')
  change('Cosa recuperare', 'hp')
  await userEvent.click(confirmation())
  await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
  expect(useStore.getState().pcs.find((pc) => pc.id === 'q')!.hpMarked).toBe(1)
  expect(useStore.getState().pcs[0].stressMarked).toBe(1)
  const after = useStore.getState()
  fireEvent.submit(screen.getByRole('button', { name: 'Conferma azione della carta' }).closest('form')!)
  expect(useStore.getState()).toBe(after)
})

it('presenta i bonus transitori da applicare al tavolo senza alterare lastRoll o tratti', async () => {
  const mastery = owned('sageTouched')
  useStore.setState({ pcs: useStore.getState().pcs.map((pc) => pc.id === 'p' ? { ...pc, domainCards: [mastery, ...Array.from({ length: 3 }, (_, i) => ({ ...owned('naturalFamiliar', `sage-${i}`) }))] } : pc) })
  const before = useStore.getState()
  render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
  change('Azione della carta', 'MasterySageNatural')
  await userEvent.click(confirmation())
  await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
  expect(screen.getByLabelText('Risultato da applicare al tavolo').textContent).toContain('+2')
  expect(useStore.getState().lastRoll).toBe(before.lastRoll)
  expect(useStore.getState().pcs[0].traits).toEqual(before.pcs[0].traits)
})

it('non propone comandi per carte omonime con identità diversa o per Segreti del Mestiere', () => {
  const wrong = owned('flight'); wrong.card.domain = 'Codex'
  useStore.setState({ pcs: [{ ...useStore.getState().pcs[0], domainCards: [wrong, owned('professionSecrets', 'secret')] }] })
  const { rerender } = render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  expect(screen.queryByRole('button', { name: 'Usa carta…' })).toBeNull()
  rerender(<CoreCardActionPanel pcId="p" cardId="secret" />)
  expect(screen.queryByRole('button', { name: 'Usa carta…' })).toBeNull()
})

it('richiede il dado fisico del famiglio e non lo tira implicitamente quando il campo è vuoto', async () => {
  useStore.setState({ pcs: useStore.getState().pcs.map((pc) => pc.id === 'p' ? { ...pc, domainCards: [owned('naturalFamiliar')], coreCards: { ongoing: [], summons: [{ id: 'familiar', ownerId: 'p', cardId: 'owned', kind: 'naturalFamiliar', flying: false }], resolvedEvents: [] } } : pc), combat: { id: 'c', name: 'Scontro originale', startedAt: 0, environment: null, adversaries: [{ id: 'e', label: 'Guardia', template: blankAdversary(), hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] } })
  render(<CoreCardActionPanel pcId="p" cardId="owned" />)
  await userEvent.click(screen.getByRole('button', { name: 'Usa carta…' }))
  change('Azione della carta', 'FamiliarDamage')
  change('Avversario', 'e')
  const before = useStore.getState()
  await userEvent.click(confirmation())
  await userEvent.click(screen.getByRole('button', { name: 'Conferma azione della carta' }))
  expect(screen.getByRole('alert').textContent).toContain('un solo d6')
  expect(useStore.getState()).toBe(before)
})
