// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CLASSES, DOMAIN_IT, TRAITS } from '../../rules/constants.ts'
import { Icon, type IconName } from './Icon.tsx'
import { IconCatalog } from './IconCatalog.tsx'
import { GAME_GLYPHS, domainIconName, iconCatalog } from './gameGlyphs.ts'

describe('Icone comuni e simboli di gioco', () => {
  it('mantiene nomi, domini e tratti coerenti con il motore delle regole', () => {
    for (const pcClass of Object.values(CLASSES).filter((entry) => !entry.expansion)) {
      expect(iconCatalog.find((icon) => icon.name === `class-${pcClass.id}`)).toMatchObject({
        label: pcClass.name, english: pcClass.nameEn,
      })
    }
    for (const trait of TRAITS) {
      expect(iconCatalog.find((icon) => icon.name === `trait-${trait.key}`)).toMatchObject({
        label: trait.name, english: trait.nameEn,
      })
    }
    for (const [english, italian] of Object.entries(DOMAIN_IT).filter(([domain]) => domain !== 'Dread')) {
      expect(iconCatalog.find((icon) => icon.name === domainIconName(english))).toMatchObject({ label: italian, english })
    }
    expect(domainIconName('Dominio creato al tavolo')).toBe('book')
    expect(new Set(iconCatalog.map((icon) => icon.name)).size).toBe(iconCatalog.length)
    expect(new Set(Object.values(GAME_GLYPHS).map((icon) => icon.path)).size).toBe(Object.keys(GAME_GLYPHS).length)
  })

  it('mantiene le icone decorative silenziose e accetta un nome accessibile esplicito', () => {
    const { container, rerender } = render(<Icon name="gear" />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    rerender(<Icon name="resource-hope" variant="filled" tooltip label />)
    const hope = screen.getByRole('img', { name: 'Speranza' })
    expect(hope.querySelector('title')?.textContent).toBe(GAME_GLYPHS['resource-hope'].description)
    expect(hope.querySelector('path[fill="currentColor"]')).toBeTruthy()
    rerender(<Icon name={'toString' as IconName} label="Simbolo sconosciuto" />)
    expect(screen.getByRole('img', { name: 'Simbolo sconosciuto' }).querySelector('path')).toBeTruthy()
  })

  it('permette di cercare nomi inglesi e ispezionare varianti e stati', () => {
    const { container } = render(<IconCatalog />)
    fireEvent.change(screen.getByLabelText('Famiglia'), { target: { value: 'resource' } })
    fireEvent.change(screen.getByLabelText('Cerca simbolo'), { target: { value: 'hope' } })
    fireEvent.change(screen.getByLabelText('Stato'), { target: { value: 'selected' } })
    fireEvent.change(screen.getByLabelText('Variante'), { target: { value: 'filled' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('Speranza')).toBeTruthy()
    expect(container.querySelector('[data-icon-state="selected"] path[fill="currentColor"]')).toBeTruthy()
  })
})
