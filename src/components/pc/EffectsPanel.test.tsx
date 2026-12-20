// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { EffectsPanel } from './EffectsPanel.tsx'
import { useStore } from '../../store/useStore.ts'
import { RestModal } from '../RestModal.tsx'
import { PlayerScreen } from '../../views/PlayerScreen.tsx'

const Live = () => { const pc = useStore((s) => s.pcs[0]); return <EffectsPanel pc={pc} /> }
beforeEach(() => { useStore.getState().resetAll(); useStore.getState().addPc() })
afterEach(cleanup)

it('crea una risorsa, la consuma una volta e la ricarica nel suo contesto', async () => {
  const user = userEvent.setup()
  render(<Live />)
  await user.click(screen.getByRole('button', { name: 'Aggiungi risorsa' }))
  await user.type(screen.getByLabelText('Nome risorsa'), 'Scintilla inventata')
  await user.selectOptions(screen.getByLabelText('Ricarica risorsa'), 'rest')
  await user.click(screen.getByRole('button', { name: 'Crea risorsa' }))
  await user.click(screen.getByRole('button', { name: 'Spendi Scintilla inventata' }))
  expect(useStore.getState().pcs[0].resources?.[0].current).toBe(0)
  expect((screen.getByRole('button', { name: 'Spendi Scintilla inventata' }) as HTMLButtonElement).disabled).toBe(true)
  render(<RestModal onClose={() => undefined} />)
  await user.click(screen.getByRole('button', { name: /Applica/ }))
  expect(useStore.getState().pcs[0].resources?.[0].current).toBe(1)
})

it('un costo impossibile lascia aperto il dialogo e non applica mezzi effetti', async () => {
  const user = userEvent.setup()
  render(<Live />)
  await user.click(screen.getByRole('button', { name: 'Aggiungi effetto' }))
  const modal = screen.getByRole('dialog', { name: 'Nuovo effetto' })
  await user.type(within(modal).getByLabelText('Nome effetto'), 'Velo inventato')
  await user.click(within(modal).getByText('Costo di attivazione (una sola volta)'))
  await user.clear(within(modal).getByLabelText('Speranza da spendere'))
  await user.type(within(modal).getByLabelText('Speranza da spendere'), '10')
  await user.click(within(modal).getByRole('button', { name: 'Attiva effetto' }))
  expect(screen.getByRole('alert').textContent).toContain('Speranza insufficiente')
  expect(useStore.getState().pcs[0].effects).toBeUndefined()
  expect(useStore.getState().pcs[0].hope).toBe(2)
})

it('sullo schermo giocatori appaiono condizioni, mai nomi, fonti e contatori privati', () => {
  const s = useStore.getState(), p = s.pcs[0]
  const pc = { ...p, effects: [{ id: 'e', name: 'SEGRETO_EFFETTO', source: 'SEGRETO_FONTE', expires: 'scene' as const, conditions: ['vulnerable' as const] }], resources: [{ id: 'r', name: 'SEGRETO_RISORSA', source: 'GM', current: 1, max: 1, refresh: 'manual' as const }] }
  const html = renderToString(<PlayerScreen settings={s.playerScreen} campaign={s.campaign} pcs={[pc]} />)
  expect(html).toContain('Vulnerabile')
  expect(html).not.toContain('SEGRETO_')
})
