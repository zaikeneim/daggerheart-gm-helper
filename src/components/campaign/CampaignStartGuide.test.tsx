// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { CampaignStartGuide } from './CampaignStartGuide.tsx'

it('spiega il percorso iniziale e rende accessibili entrambi gli esempi Markdown', async () => {
  render(<CampaignStartGuide />)
  await userEvent.setup().click(screen.getByText('Come avviare una campagna'))
  expect(screen.getByRole('link', { name: 'Fai la sessione zero' }).getAttribute('href')).toContain('sessione-zero')
  expect(screen.getByRole('button', { name: 'Scarica l’esempio di avventura (.md)' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Scarica l’esempio di campagna (.md)' })).toBeTruthy()
  expect(screen.getByText(/stessi simboli in campagna e in avventura/)).toBeTruthy()
  await userEvent.setup().click(screen.getByText('Legenda condivisa per campagne e avventure'))
  expect(screen.getByText('Ambiente attivo')).toBeTruthy()
})
