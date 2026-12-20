// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { PortraitField } from './PortraitField.tsx'

vi.mock('../storage/useBlobUrl.ts', () => ({ useBlobUrl: (key: string | null) => ({ url: key ? `blob:${key}` : null, missing: false }) }))
vi.mock('../store/imageActions.ts', () => ({ savePortraitImage: async () => 'portrait:nuovo' }))

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

it('associa un file senza rivelarlo, poi lo mostra e lo nasconde su scelta del GM', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  const view = render(<PortraitField kind="PNG" name="Ada" onChange={onChange} />)
  await user.upload(screen.getByLabelText('Immagine per Ada'), new File(['img'], 'ada.png', { type: 'image/png' }))
  expect(onChange).toHaveBeenCalledWith('portrait:nuovo')
  expect(useStore.getState().playerScreen.image).toBe('none')

  view.rerender(<PortraitField kind="PNG" name="Ada" imageKey="portrait:nuovo" onChange={onChange} />)
  await user.click(screen.getByRole('button', { name: 'Mostra ai giocatori' }))
  expect(useStore.getState().playerScreen).toMatchObject({ image: 'portrait', portraitKey: 'portrait:nuovo', portraitName: 'Ada' })
  await user.click(screen.getByRole('button', { name: 'Nascondi ai giocatori' }))
  expect(useStore.getState().playerScreen.image).toBe('none')
})
