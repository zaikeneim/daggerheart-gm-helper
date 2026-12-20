// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { FearGuide } from './FearGuide.tsx'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.getState().setFear(2)
})
afterEach(cleanup)

it('distingue il budget della scena dalla singola spesa e propone una conseguenza', async () => {
  const user = userEvent.setup()
  render(<FearGuide />)
  await user.click(screen.getByText('Guida alla Paura'))
  await user.selectOptions(screen.getByLabelText('Peso della scena'), '3')
  expect(screen.getByText('Maggiore: 4–8 Paura nell’intera scena')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Suggerisci una conseguenza' }))
  expect(screen.getByRole('status').textContent?.length).toBeGreaterThan(40)
  await user.click(screen.getByRole('button', { name: 'Usa la proposta (−1 Paura)' }))
  expect(useStore.getState().fear).toBe(1)
  expect(screen.queryByRole('status')).toBeNull()
})
