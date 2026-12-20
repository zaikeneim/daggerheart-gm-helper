// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { structureAdventure } from '../../import/adventure/structure.ts'
import { bestiaryFor, newCampaignAdventure } from '../../rules/adventure.ts'
import { blankAdversary, blankEnvironment } from '../../store/factories.ts'
import { useStore } from '../../store/useStore.ts'
import { AdventureReader } from './AdventureReader.tsx'
import { SceneTools } from './SceneParts.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)
function fixture() {
  const base = structureAdventure(markdownToBlocks(ADVENTURE_TEMPLATE_MD), { fileName: 'inventata.md', kind: 'markdown' }).adventure
  const adversary = { ...blankAdversary(), id: 'enemy', name: 'Creatura originale di prova' }, environment = { ...blankEnvironment(), id: 'env', name: 'Ambiente originale di prova' }
  const scene = { ...base.parts[0].scenes[0], adversaryIds: ['enemy'], environmentId: 'env', encounter: { entries: [{ adversaryId: 'enemy', count: 2 }], environmentId: 'env' } }
  const bestiary = { adversaries: [adversary], environments: [environment] }
  const doc = { ...base, adversaryIds: [], environmentIds: [], parts: [{ ...base.parts[0], scenes: [scene] }], bestiary }
  return { doc, scene, bestiary, link: newCampaignAdventure(doc, { active: true, adversaryIds: [], environmentIds: [] }) }
}
it('le copie nel documento risolvono anche riferimenti presenti solo nelle scene', () => {
  const { doc, bestiary } = fixture()
  expect(bestiaryFor(doc, { adversaries: [], environments: [] })).toEqual(bestiary)
})
it('lettore e scontro usano le copie locali senza ripopolare o riscrivere il compendio', async () => {
  const { doc, link } = fixture()
  render(<AdventureReader adventure={doc} link={link} />)
  expect(screen.getByRole('complementary', { name: 'Ambiente affiancato: Ambiente originale di prova' })).toBeTruthy()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Avvia lo scontro preparato' }))
  expect(useStore.getState().combat?.adversaries).toHaveLength(2)
  expect(useStore.getState().combat?.environment?.name).toBe('Ambiente originale di prova')
  expect(useStore.getState().adversaries).toEqual([]); expect(useStore.getState().environments).toEqual([])
})
it('un incontro con una scheda mancante non parte silenziosamente con meno creature', () => {
  const { scene, bestiary } = fixture()
  useStore.setState({ adversaries: bestiary.adversaries, environments: bestiary.environments })
  render(<SceneTools scene={{ ...scene, encounter: { ...scene.encounter, entries: [...scene.encounter.entries, { adversaryId: 'missing', count: 1 }] } }} />)
  expect(screen.getByRole('button', { name: 'Avvia lo scontro preparato' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('missing')
  expect(useStore.getState().combat).toBeNull()
})
