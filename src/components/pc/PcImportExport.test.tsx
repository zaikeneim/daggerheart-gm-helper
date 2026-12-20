// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { pcToMarkdown } from '../../rules/pcMarkdown.ts'
import { buildSheetFile, readSheetFile } from '../../rules/pcSheet.ts'
import { useStore } from '../../store/useStore.ts'
import { DialogHost } from '../ui/DialogHost.tsx'
import { useDialogs } from '../ui/dialogStore.ts'
import { PcExportModal } from './PcExportModal.tsx'
import { PcImportModal } from './PcImportModal.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(() => {
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function addHero(name = 'Aria Ventolesta') {
  const { addPc, updatePc } = useStore.getState()
  const id = addPc()
  updatePc(id, { name, level: 2 })
  return useStore.getState().pcs.find((p) => p.id === id)!
}

describe('import delle schede', () => {
  it('una scheda tornata dal giocatore aggiorna quella del gruppo', async () => {
    const user = userEvent.setup()
    const pc = addHero()
    const sheet = readSheetFile(JSON.parse(JSON.stringify(buildSheetFile([{ ...pc, level: 3, hope: 4 }], { mode: 'complete', clean: false, includeNotes: true }))))
    render(
      <>
        <PcImportModal onClose={() => undefined} initialSource={{ kind: 'sheet', fileName: 'aria.dhpc.json', sheet }} />
        <DialogHost />
      </>,
    )
    const decision = screen.getByRole('combobox', { name: 'Cosa fare con Aria Ventolesta' }) as HTMLSelectElement
    expect(decision.value).toBe('update')
    await user.click(screen.getByRole('button', { name: 'Importa 1 scheda' }))
    const party = useStore.getState().pcs
    expect(party).toHaveLength(1)
    expect(party[0]).toMatchObject({ id: pc.id, level: 3, hope: 4 })
  })

  it('le schede di un documento si aggiungono al gruppo con id nuovi', async () => {
    const user = userEvent.setup()
    const pc = addHero()
    const blocks = markdownToBlocks(pcToMarkdown({ ...pc, name: 'Bruno Pietrafonda' }, { shareable: false, includeNotes: false }))
    render(<PcImportModal onClose={() => undefined} initialSource={{ kind: 'document', fileName: 'bruno.md', blocks }} />)
    expect(screen.getByText('Bruno Pietrafonda')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Importa 1 scheda' }))
    const party = useStore.getState().pcs
    expect(party.map((p) => p.name)).toEqual(['Aria Ventolesta', 'Bruno Pietrafonda'])
    expect(new Set(party.map((p) => p.id)).size).toBe(2)
  })

  it('«Non importare» lascia il gruppo com’è', async () => {
    const user = userEvent.setup()
    const pc = addHero()
    const sheet = readSheetFile(JSON.parse(JSON.stringify(buildSheetFile([pc], { mode: 'complete', clean: false, includeNotes: true }))))
    render(<PcImportModal onClose={() => undefined} initialSource={{ kind: 'sheet', fileName: 'aria.dhpc.json', sheet }} />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Cosa fare con Aria Ventolesta' }), 'skip')
    expect((screen.getByRole('button', { name: 'Importa 0 schede' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('export delle schede', () => {
  it('la stampa mette la scheda nel documento mentre la finestra di stampa è aperta', async () => {
    const user = userEvent.setup()
    const pc = addHero()
    let printed = ''
    vi.stubGlobal('print', () => {
      printed = document.querySelector('.pc-print')?.textContent ?? ''
    })
    render(<PcExportModal initial={[pc.id]} onClose={() => undefined} />)
    await user.click(screen.getByRole('radio', { name: 'Stampa o PDF' }))
    await user.click(screen.getByRole('button', { name: 'Stampa' }))
    await vi.waitFor(() => expect(printed).toContain('Aria Ventolesta'))
    expect(printed).toContain('Evasione')
    await vi.waitFor(() => expect(document.querySelector('.pc-print')).toBeNull())
  })

  it('la stampa include origine, comunità, sottoclasse e il ritratto in un riquadro', async () => {
    const user = userEvent.setup()
    const pc = addHero()
    const heritage = { ancestry: { mode: 'custom' as const, ancestries: [], firstFrom: '', secondFrom: '', notes: '', features: [{ name: 'Passo inventato', text: 'Testo inventato del primo privilegio.', source: '' }, { name: 'Vista inventata', text: 'Testo inventato del secondo privilegio.', source: '' }] as [{ name: string; text: string; source: string }, { name: string; text: string; source: string }] }, community: { mode: 'custom' as const, basis: 'place' as const, others: '', notes: '', feature: { name: 'Legame inventato', text: 'Testo inventato della comunità.', source: '' } } }
    useStore.getState().updatePc(pc.id, { ancestry: 'Origine inventata', community: 'Comunità inventata', heritage, portraitKey: 'portrait:prova' })
    const blobs = await import('../../storage/blobStore.ts')
    vi.spyOn(blobs, 'getBlob').mockImplementation(async (key: string) => key === 'portrait:prova' ? new Blob(['ritratto'], { type: 'image/png' }) : undefined)
    let printed = '', image: string | null = null
    vi.stubGlobal('print', () => {
      printed = document.querySelector('.pc-print')?.textContent ?? ''
      image = document.querySelector('.pc-print .pc-top.with-portrait .pc-portrait-frame img')?.getAttribute('alt') ?? null
    })
    render(<PcExportModal initial={[pc.id]} onClose={() => undefined} />)
    await user.click(screen.getByRole('radio', { name: 'Stampa o PDF' }))
    await user.click(screen.getByRole('button', { name: 'Stampa' }))
    await vi.waitFor(() => expect(printed).toContain('Origine, comunità e sottoclasse'))
    for (const text of ['Privilegi di classe', 'Nessuna Tregua (Speranza, 3)', 'Attacco di Opportunità', 'Origine: Origine inventata', 'Passo inventato', 'Testo inventato del secondo privilegio.', 'Comunità: Comunità inventata', 'Legame inventato', 'Sottoclasse:']) expect(printed).toContain(text)
    expect(image).toBe('Ritratto di Aria Ventolesta')
  })

  it('scegliendo la copia da condividere le note partono escluse', async () => {
    const user = userEvent.setup()
    const pc = addHero()
    render(<PcExportModal initial={[pc.id]} onClose={() => undefined} />)
    const notes = screen.getByRole('checkbox', { name: /Includi agganci e note/ }) as HTMLInputElement
    expect(notes.checked).toBe(true)
    await user.click(screen.getByRole('radio', { name: /Da condividere/ }))
    expect(notes.checked).toBe(false)
  })
})
