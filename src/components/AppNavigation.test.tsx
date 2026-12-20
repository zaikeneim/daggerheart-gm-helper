// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { AppNavigation } from './AppNavigation.tsx'

const shortcutFor = (view: string) => view === 'session' ? 1 : view === 'settings' ? 0 : null

it('rende raggiungibili tutte le sezioni, con la pagina corrente identificata anche nell’archivio', () => {
  const { rerender } = render(<AppNavigation route={{ view: 'session' }} combatCount={3} shortcutFor={shortcutFor} />)
  const mainLinks = within(screen.getByRole('group', { name: 'Contesto di lavoro' }))
  expect(mainLinks.getAllByRole('link').map((link) => link.textContent?.trim())).toEqual(['Al tavolo', 'Prepara', 'Consulta', 'Academy', 'Dati e backup'])
  expect(screen.getByRole('link', { name: /^Sessione$/ }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('link', { name: 'Scontro 3' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Personaggi' }).getAttribute('href')).toBe('#/pg')

  rerender(<AppNavigation route={{ view: 'campaign', tab: 'storico' }} combatCount={0} shortcutFor={shortcutFor} />)
  expect(screen.getByRole('link', { name: 'Archivio' }).getAttribute('href')).toBe('#/campagna/storico')
  expect(screen.getByRole('link', { name: 'Archivio' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('link', { name: 'Campagna' }).hasAttribute('aria-current')).toBe(false)
  expect(screen.getByRole('link', { name: /^Prepara$/ }).getAttribute('aria-current')).toBe('location')

  rerender(<AppNavigation route={{ view: 'academy' }} combatCount={0} shortcutFor={shortcutFor} />)
  expect(screen.getByRole('link', { name: 'Academy' }).getAttribute('aria-current')).toBe('page')
  expect(mainLinks.queryByRole('link', { current: 'location' })).toBeNull()
})
