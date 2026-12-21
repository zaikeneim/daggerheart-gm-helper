// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { structureAdventure } from '../../import/adventure/structure.ts'
import { attachAdventure, libraryEntryOf } from '../../rules/adventure.ts'
import { saveAdventure } from '../../storage/adventureStore.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { Adventure } from '../../types.ts'
import { DialogHost } from '../ui/DialogHost.tsx'
import { useDialogs } from '../ui/dialogStore.ts'
import { AdventurePanel } from './AdventurePanel.tsx'
import { AdventureReader, AdventureSceneNotes } from './AdventureReader.tsx'
import { CurrentScene } from './CurrentScene.tsx'
import { applyAttachPlan } from './adventureHooks.ts'
import { useTableUi } from '../../features/table/actions/tableUi.ts'

// archivio del browser in memoria: happy-dom non ha IndexedDB
const { blobs } = vi.hoisted(() => ({ blobs: new Map<string, Blob>() }))
vi.mock('../../storage/blobStore.ts', () => ({
  putBlob: async (key: string, blob: Blob) => {
    blobs.set(key, blob)
    return key
  },
  getBlob: async (key: string) => blobs.get(key),
  deleteBlob: async (key: string) => {
    blobs.delete(key)
    return undefined
  },
  listBlobKeys: async () => [...blobs.keys()],
  blobSize: async (key: string) => blobs.get(key)?.size ?? 0,
}))

beforeEach(() => {
  // Questi casi verificano il lettore con la procedura dedicata; la console compatta ha prove E2E separate.
  useTableUi.setState({ layout: 'cards', action: null, receipt: null })
  blobs.clear()
  useStore.getState().resetAll()
})
afterEach(() => {
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
})

const stored = async (id: string): Promise<Adventure> => JSON.parse(await blobs.get(`adventure:${id}`)!.text())
const scenesOf = (a: Adventure) => a.parts.flatMap((p) => p.scenes)
const linkOf = (id: string) => useStore.getState().campaign.adventures!.find((a) => a.adventureId === id)!

/** L'avventura d'esempio già importata nella campagna, come dopo «Salva l'avventura» */
async function importExample(): Promise<Adventure> {
  const d = structureAdventure(markdownToBlocks(ADVENTURE_TEMPLATE_MD), { fileName: 'faro.md', kind: 'markdown' })
  const adversaries = d.adversaries.map((a) => a.template)
  const environments = d.environments.map((e) => e.template)
  const adventure: Adventure = { ...d.adventure, adversaryIds: adversaries.map((a) => a.id), environmentIds: environments.map((e) => e.id), bestiary: { adversaries, environments } }
  await saveAdventure(adventure)
  applyAttachPlan(
    attachAdventure(adventure, { adversaries, environments }, { active: true, trackerRuleIds: [], prepareEncounters: true, createFactions: false, pcCount: 0, existingFactions: [], makeId: uid }),
  )
  useStore.getState().upsertLibraryAdventure(libraryEntryOf(adventure))
  return adventure
}

const panel = () =>
  render(
    <>
      <AdventurePanel />
      <DialogHost />
    </>,
  )

describe('avventure: importazione', () => {
  it('importa l’avventura d’esempio con schede, scontri, pregenerati e archivio', async () => {
    const user = userEvent.setup()
    panel()
    await user.click(screen.getAllByRole('button', { name: 'Importa avventura…' })[0])
    await user.click(screen.getByText('Come preparare un file per l’import'))
    await user.click(screen.getByRole('button', { name: 'Prova con l’avventura d’esempio' }))
    await user.click(screen.getByRole('button', { name: 'Salva l’avventura' }))
    await user.click(await screen.findByRole('button', { name: 'Apri l’avventura' }))

    const s = useStore.getState()
    const link = s.campaign.adventures![0]
    expect(link).toMatchObject({ title: 'Il Faro Spento', status: 'active' })
    expect(s.adventureLibrary.map((e) => e.id)).toEqual([link.adventureId])
    expect(s.adversaries.map((a) => a.name)).toEqual(['Granchio delle secche', 'Orso Salmastro'])
    expect(s.encounters).toHaveLength(2)
    expect(s.pcs.map((p) => p.name)).toEqual(['Mira Fondalesta'])
    // il documento conserva la copia delle schede per l'archivio
    expect((await stored(link.adventureId)).bestiary?.adversaries).toHaveLength(2)
    expect(await screen.findByRole('toolbar', { name: 'Azioni per Il Faro Spento' })).toBeTruthy()
  })
})

describe('avventure: correzioni nel lettore', () => {
  it('mostra l’ambiente accanto alla scena e scala la Paura della sua mossa, anche in Sessione', async () => {
    const user = userEvent.setup()
    const adventure = await importExample()
    const scene = scenesOf(adventure)[0]
    const environment = useStore.getState().environments[0]
    const enhanced = { ...environment, features: [...environment.features, { name: 'Vento di prova', kind: 'Action' as const, text: 'Le vele si gonfiano.', fearCost: 2 }] }
    useStore.setState({ environments: [enhanced] })
    const withScene = { ...adventure, parts: adventure.parts.map((part) => ({ ...part, scenes: part.scenes.map((entry) => entry.id === scene.id ? { ...entry, environmentId: environment.id } : entry) })) }
    await saveAdventure(withScene)
    useStore.getState().updateCampaignAdventure(adventure.id, { currentSceneId: scene.id })
    useStore.getState().setFear(3)

    render(<AdventureReader adventure={withScene} link={linkOf(adventure.id)} />)
    expect(screen.getByRole('heading', { name: scene.title })).toBeTruthy()
    const side = screen.getByRole('complementary', { name: `Ambiente affiancato: ${environment.name}` })
    await user.click(within(side).getByRole('button', { name: 'Usa mossa (−2)' }))
    expect(useStore.getState().fear).toBe(3)
    const move = await screen.findByRole('dialog', { name: 'Mossa ambientale: Vento di prova' })
    await user.click(within(move).getByRole('checkbox', { name: 'Confermo l’innesco, i destinatari e tutte le conseguenze selezionate.' }))
    await user.click(within(move).getByRole('button', { name: 'Applica mossa e costo insieme' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mossa ambientale: Vento di prova' })).toBeNull())
    expect(useStore.getState().fear).toBe(1)
    expect(within(side).getByRole('button', { name: 'Usa mossa (−2)' }).hasAttribute('disabled')).toBe(true)
    expect(useStore.getState().log.map((entry) => entry.text).join(' ')).not.toContain('Vento di prova')
    await user.click(screen.getByRole('button', { name: `Nascondi ambiente · ${environment.name}` }))
    expect(screen.getByRole('heading', { name: scene.title })).toBeTruthy()
    expect(screen.queryByRole('complementary', { name: `Ambiente affiancato: ${environment.name}` })).toBeNull()
    cleanup()

    render(<CurrentScene onOpen={() => undefined} />)
    expect(await screen.findByRole('complementary', { name: `Ambiente affiancato: ${environment.name}` })).toBeTruthy()
    expect(screen.getByRole('heading', { name: scene.title })).toBeTruthy()
  })

  it('omette le sezioni vuote e usa un simbolo cartografico per Mappa', () => {
    const empty = render(<AdventureSceneNotes text={'GM:\n\nGM:'} />)
    expect(empty.container.querySelectorAll('.adventure-scene-note')).toHaveLength(0)
    empty.unmount()

    const scene = render(<AdventureSceneNotes text={'GM:\n\nGM:\n\nMappa:\nIl sentiero piega verso nord.'} />)
    expect(scene.container.querySelectorAll('.adventure-scene-note')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Mappa' })).toBeTruthy()
    expect(scene.container.querySelector('.adventure-scene-note .scene-symbol')?.getAttribute('data-icon')).toBe('map')
  })

  it('rinomina e unisce le scene senza perdere gli appunti, e annulla una modifica alla volta', async () => {
    const user = userEvent.setup()
    const adventure = await importExample()
    const [molo, scogliera] = scenesOf(adventure)
    useStore.getState().setAdventureSceneNote(adventure.id, scogliera.id, 'Ada ci aspetta')
    panel()

    await user.click(await screen.findByRole('button', { name: 'Modifica' }))
    const title = screen.getByRole('textbox', { name: 'Titolo della scena' })
    await user.clear(title)
    await user.type(title, 'Il vecchio molo{Enter}')
    await waitFor(async () => expect(scenesOf(await stored(adventure.id))[0].title).toBe('Il vecchio molo'))

    await user.click(screen.getByRole('button', { name: /^Unisci con la successiva/ }))
    await user.click(await screen.findByRole('button', { name: 'Unisci' }))
    await waitFor(async () => expect((await stored(adventure.id)).parts[0].scenes).toHaveLength(1))
    expect(linkOf(adventure.id).sceneNotes).toEqual({ [molo.id]: 'Ada ci aspetta' })

    await user.click(screen.getByRole('button', { name: 'Annulla l’ultima modifica (2)' }))
    await waitFor(async () => expect((await stored(adventure.id)).parts[0].scenes).toHaveLength(2))
    expect(linkOf(adventure.id).sceneNotes).toEqual({ [scogliera.id]: 'Ada ci aspetta' })
    await user.click(screen.getByRole('button', { name: 'Annulla l’ultima modifica (1)' }))
    await waitFor(async () => expect(scenesOf(await stored(adventure.id))[0].title).toBe(molo.title))
  })

  it('le avventure private non si esportano', async () => {
    const adventure = await importExample()
    await saveAdventure({ ...adventure, shareable: false })
    panel()
    expect(((await screen.findByRole('button', { name: 'Esporta (.md)' })) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('avventure: aggiornamento da file', () => {
  const revised = ADVENTURE_TEMPLATE_MD.replace('### Scena 1: Il molo', '### Scena 1: Il vecchio molo')
    .replace('### Scena 2: La scogliera', '### Scena 2: La scogliera\n\nTesto nuovo della scogliera.\n\n### Scena 2B: Il sentiero\n\nUna scena aggiunta.')
    .replace(/### Scena 3: La lanterna[\s\S]*?(?=## PNG)/, '')
    .replace('PF: 6', 'PF: 7')

  it('conserva avanzamento e appunti, sposta quelli delle scene tolte e aggiorna le schede', async () => {
    const user = userEvent.setup()
    const adventure = await importExample()
    const [molo, scogliera, lanterna] = scenesOf(adventure)
    useStore.getState().updateCampaignAdventure(adventure.id, {
      currentSceneId: scogliera.id,
      playedSceneIds: [molo.id, lanterna.id],
      sceneNotes: { [molo.id]: 'Ada ci aiuta', [lanterna.id]: 'Orso ha pianto' },
    })
    panel()

    await user.click(await screen.findByRole('button', { name: 'Aggiorna da file…' }))
    await user.upload(screen.getByLabelText('File dell’avventura'), new File([revised], 'faro-corretto.md', { type: 'text/markdown' }))
    expect(await screen.findByText('2 abbinate (1 con il titolo cambiato) · 1 nuove · 1 tolte')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aggiorna l’avventura' }))

    await waitFor(() => expect(useStore.getState().notes).toContain('Scena 3: La lanterna: Orso ha pianto'))
    expect(linkOf(adventure.id)).toMatchObject({ currentSceneId: scogliera.id, playedSceneIds: [molo.id], sceneNotes: { [molo.id]: 'Ada ci aiuta' } })
    const orsi = useStore.getState().adversaries.filter((a) => a.name === 'Orso Salmastro')
    expect(orsi.map((a) => a.hp)).toEqual([7])
    expect(scenesOf(await stored(adventure.id)).map((s) => s.title)).toEqual(['Scena 1: Il vecchio molo', 'Scena 2: La scogliera', 'Scena 2B: Il sentiero'])
  })
})

describe('avventure: archivio', () => {
  it('tolta dalla campagna resta nell’archivio e si riaggiunge senza file né doppioni', async () => {
    const user = userEvent.setup()
    const adventure = await importExample()
    panel()

    await user.click(await screen.findByRole('button', { name: 'Togli Il Faro Spento dalla campagna' }))
    await user.click(await screen.findByRole('button', { name: 'Togli dalla campagna' }))
    await user.click(await screen.findByRole('button', { name: 'Tieni le schede' }))
    await waitFor(() => expect(useStore.getState().campaign.adventures).toHaveLength(0))
    expect(blobs.has(`adventure:${adventure.id}`)).toBe(true)

    await user.click(screen.getAllByRole('button', { name: 'Dall’archivio…' })[0])
    expect(await screen.findByText('Nessuna campagna la usa')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aggiungi a questa campagna…' }))
    await user.click(await screen.findByRole('button', { name: 'Aggiungi a questa campagna' }))

    await waitFor(() => expect(useStore.getState().campaign.adventures).toHaveLength(1))
    expect(linkOf(adventure.id)).toMatchObject({ playedSceneIds: [], sceneNotes: {} })
    // gli scontri preparati della prima volta si riusano
    expect(useStore.getState().encounters).toHaveLength(2)
    expect(linkOf(adventure.id).encounterIds).toEqual(useStore.getState().encounters.map((e) => e.id))
  })
})
