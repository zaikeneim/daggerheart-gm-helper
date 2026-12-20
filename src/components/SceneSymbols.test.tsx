// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SceneLegend } from './SceneSymbols.tsx'
import { SCENE_NOTE_VISUALS, sceneNoteVisual } from '../data/sceneSymbols.ts'

it('mantiene una sola icona per ogni sezione della legenda comune', () => {
  expect(SCENE_NOTE_VISUALS).toHaveLength(18)
  expect(new Set(SCENE_NOTE_VISUALS.map((entry) => entry.icon)).size).toBe(SCENE_NOTE_VISUALS.length)
  expect(sceneNoteVisual('Che cosa chiedere ai PG').icon).toBe('question')
  expect(sceneNoteVisual('Ambiente attivo').icon).toBe('tree')
  expect(sceneNoteVisual('Mappa').icon).toBe('map')
  render(<SceneLegend />)
  expect(screen.getByText('Porte aperte')).toBeTruthy()
  expect(screen.getByText('Fine della sessione')).toBeTruthy()
})
