// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { readTheme, resolveTheme, setTheme, THEME_KEY } from './theme.ts'

beforeEach(() => localStorage.clear())

describe('tema', () => {
  it('segue il sistema finché non si sceglie, e la scelta resta sul dispositivo', () => {
    expect(readTheme()).toBe('system')
    expect(resolveTheme('system', true)).toBe('light')
    expect(resolveTheme('system', false)).toBe('dark')
    expect(resolveTheme('dark', true)).toBe('dark')
    setTheme('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    setTheme('system')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it.each(['witherwild', 'contrast'] as const)('conserva il tema %s senza dipendere dal sistema', (theme) => {
    setTheme(theme)
    expect(readTheme()).toBe(theme)
    expect(resolveTheme(theme, true)).toBe(theme)
    expect(document.documentElement.dataset.theme).toBe(theme)
  })
})
