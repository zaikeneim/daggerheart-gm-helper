// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { historyTags, matchesHistory, projectedRecaps, recapSelection, selectedRecapIds } from './campaignHistory.ts'
import { defaultPlayerScreen, PERSIST_KEY, useStore } from '../store/useStore.ts'
import { emptyCampaign } from './campaign.ts'
import { takeSnapshot } from './snapshot.ts'
import { SnapshotView } from '../components/campaign/SnapshotView.tsx'
import { PlayerScreen } from '../views/PlayerScreen.tsx'
import { allReferencedBlobKeys, isBackupableKey, isRestorableKey } from '../storage/blobRefs.ts'
import type { CampaignAdventure, CampaignHistoryEntry } from '../types.ts'
import { CampaignHistoryModal } from '../components/campaign/CampaignHistoryModal.tsx'
import { CampaignHistoryPanel } from '../components/campaign/CampaignHistoryPanel.tsx'
import { historyCommandProblem, historyCommandStamp } from '../store/historyCommandGuard.ts'

const entry = (id: string, session = 1): CampaignHistoryEntry => ({ id, session, title: `Recap ${id}`, playerRecap: `**Pubblico ${id}**`, gmNotes: 'SEGRETO', tags: ['indagine'], createdAt: session, updatedAt: session })
beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

it('consente la prima scrittura su un profilo vuoto, ma non scambia dati orfani per un nuovo avvio', () => {
  useStore.persist.clearStorage()
  expect(historyCommandProblem(historyCommandStamp())).toBeNull()
  localStorage.setItem(`${PERSIST_KEY}:campaign`, '{}')
  expect(historyCommandProblem(historyCommandStamp())).toContain('non leggibile')
})

it.each(['campaign', 'playerScreen', 'activeCampaignId'] as const)('salvare lo storico rifiuta modifiche remote a %s senza sovrascriverle', async (field) => {
  const state = useStore.getState(), id = state.addCampaignHistoryEntry(entry('a'))
  const initial = useStore.getState().campaign.history.find((item) => item.id === id)!
  render(<CampaignHistoryModal initial={initial} onClose={() => undefined} />)
  const key = `${PERSIST_KEY}:${field}`, saved = JSON.parse(localStorage.getItem(key)!)
  const changed = field === 'campaign' ? { ...saved, notes: 'Modifica remota da conservare' }
    : field === 'playerScreen' ? { ...saved, sceneTitle: 'Nuova scena remota' } : 'different-campaign'
  localStorage.setItem(key, JSON.stringify(changed))
  const before = useStore.getState().campaign.history
  await userEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))
  expect(screen.getByRole('alert').textContent).toContain('modificati')
  expect(useStore.getState().campaign.history).toBe(before)
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(changed)
})

it('modificare una voce con la proiezione spenta non cambia la selezione né riaccende altri recap', async () => {
  const s = useStore.getState(), a = s.addCampaignHistoryEntry(entry('a')), b = s.addCampaignHistoryEntry(entry('b'))
  s.setPlayerScreen({ ...recapSelection([a, b]), showCampaignRecap: false })
  render(<CampaignHistoryModal initial={useStore.getState().campaign.history[0]} onClose={() => undefined} />)
  await userEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))
  expect(useStore.getState().playerScreen.showCampaignRecap).toBe(false)
  expect(selectedRecapIds(useStore.getState().playerScreen)).toEqual([a, b])
})

it('Mostra ai giocatori riaccende il recap già selezionato mentre la proiezione è spenta', async () => {
  const s = useStore.getState(), a = s.addCampaignHistoryEntry(entry('a'))
  s.setPlayerScreen({ ...recapSelection([a]), showCampaignRecap: false })
  render(<CampaignHistoryPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Mostra ai giocatori' }))
  expect(useStore.getState().playerScreen).toMatchObject(recapSelection([a]))
})

it('normalizza i tag e cerca tutte le parole anche nei soli appunti privati', () => {
  expect(historyTags(' città, , alleati, città ')).toEqual(['città', 'alleati'])
  const e = { ...entry('a', 14), gmNotes: 'La regina nasconde la chiave', tags: ['Città', 'Indagine'] }
  expect(matchesHistory(e, 'SESSIONE 14 citta chiave', ['Città', 'Indagine'])).toBe(true)
  expect(matchesHistory(e, 'regina drago', [])).toBe(false)
  expect(matchesHistory(e, '', ['Città', 'Foresta'])).toBe(false)
})

it('legge la selezione singola precedente e distingue array vuoto da array assente', () => {
  const settings = { ...defaultPlayerScreen(), campaignRecapEntryId: 'a' }
  expect(selectedRecapIds(settings)).toEqual(['a'])
  expect(selectedRecapIds({ ...settings, campaignRecapEntryIds: [] })).toEqual([])
  expect(recapSelection(['a', 'a', 'b'])).toEqual({ showCampaignRecap: true, campaignRecapEntryId: 'a', campaignRecapEntryIds: ['a', 'b'] })
})

it('proietta soltanto recap scelti con testo, in ordine di sessione e senza campi privati', () => {
  const history = [entry('b', 2), entry('a'), { ...entry('empty'), playerRecap: '  ' }, entry('unselected')]
  const settings = { ...defaultPlayerScreen(), ...recapSelection(['b', 'a', 'missing', 'empty']) }
  expect(projectedRecaps(history, settings)).toEqual([
    { id: 'a', session: 1, title: 'Recap a', playerRecap: '**Pubblico a**' },
    { id: 'b', session: 2, title: 'Recap b', playerRecap: '**Pubblico b**' },
  ])
  expect(projectedRecaps(history, { ...settings, showCampaignRecap: false })).toEqual([])
  const html = renderToString(<PlayerScreen settings={settings} campaign={{ ...emptyCampaign(), history }} pcs={[]} />)
  expect(html).toContain('<strong>Pubblico a</strong>')
  expect(html).toContain('<strong>Pubblico b</strong>')
  expect(html).not.toMatch(/SEGRETO|indagine|unselected/)
})

it('copia tag e allegati in creazione/modifica; cancellare un recap conserva gli altri selezionati', () => {
  const tags = ['luogo']
  const attachments = [{ id: 'f', name: 'mappa.png', blobKey: 'history:map', size: 5, mime: 'image/png' }]
  const s = useStore.getState()
  const a = s.addCampaignHistoryEntry({ ...entry('a'), tags, attachments })
  const b = s.addCampaignHistoryEntry(entry('b', 2))
  tags.push('successivo'); attachments[0].name = 'mutata'
  expect(useStore.getState().campaign.history[0].tags).toEqual(['luogo'])
  expect(useStore.getState().campaign.history[0].attachments?.[0].name).toBe('mappa.png')
  s.updateCampaignHistoryEntry(a, { tags: ['nuovo'], attachments: [] })
  expect(useStore.getState().campaign.history[0].attachments).toEqual([])
  s.setPlayerScreen(recapSelection([a, b]))
  s.removeCampaignHistoryEntry(a)
  expect(useStore.getState().playerScreen).toMatchObject(recapSelection([b]))
  s.removeCampaignHistoryEntry(b)
  expect(useStore.getState().playerScreen).toMatchObject(recapSelection([]))
})

it('non riaccende la proiezione spenta quando si cancella uno dei recap selezionati', () => {
  const s = useStore.getState(), a = s.addCampaignHistoryEntry(entry('a')), b = s.addCampaignHistoryEntry(entry('b'))
  s.setPlayerScreen({ ...recapSelection([a, b]), showCampaignRecap: false })
  s.removeCampaignHistoryEntry(a)
  expect(useStore.getState().playerScreen.showCampaignRecap).toBe(false)
  expect(selectedRecapIds(useStore.getState().playerScreen)).toEqual([b])
})

it('conserva i binari delle voci attive e archiviate nel backup completo e nella manutenzione', async () => {
  const attachment = { id: 'f', name: 'piano.pdf', blobKey: 'history:private', size: 8, mime: 'application/pdf' }
  const active = { ...emptyCampaign(), history: [{ ...entry('a'), attachments: [attachment] }] }
  const archived = { slice: { campaign: { ...emptyCampaign(), history: [{ ...entry('b'), attachments: [
    { id: 'm', name: 'mappa.png', key: 'history:archived', addedAt: 1 },
    { id: 'x', name: 'riferimento estraneo', key: 'handout:unrelated' },
  ] }] } } }
  const keys = await allReferencedBlobKeys({ campaign: active, campaignFrames: [], campaignIndex: [{ id: 'c2' }] }, async () => new Blob([JSON.stringify(archived)]), { forBackup: true })
  expect(keys.has('history:private')).toBe(true)
  expect(keys.has('history:archived')).toBe(true)
  expect(keys.has('handout:unrelated')).toBe(false)
  expect(isBackupableKey('history:private')).toBe(true)
  expect(isRestorableKey('history:private')).toBe(true)
})

it('congela avanzamento avventura e scene della sessione senza note o testi importati', () => {
  const adventure: CampaignAdventure = { adventureId: 'adv', title: 'Il Faro', status: 'active', currentSceneId: 's2', playedSceneIds: ['s1'], sceneNotes: { s1: 'SEGRETO' }, adversaryIds: [], environmentIds: [], shareable: false }
  const snapshot = takeSnapshot({ fear: 2, pcs: [], countdowns: [], campaign: { trackers: [], adventures: [adventure] }, log: [
    { id: '1', ts: 3, kind: 'note', text: 'Scena giocata: Il molo' },
    { id: '2', ts: 2, kind: 'note', text: '— Inizio sessione 2 —' },
    { id: '3', ts: 1, kind: 'note', text: 'Scena giocata: Vecchia sessione' },
  ] })
  adventure.title = 'Modificata'; adventure.playedSceneIds.push('s2')
  expect(snapshot.adventures?.[0]).toEqual({ adventureId: 'adv', title: 'Il Faro', status: 'active', currentSceneId: 's2', playedSceneIds: ['s1'] })
  expect(snapshot.playedScenes).toEqual(['Il molo'])
  expect(JSON.stringify(snapshot)).not.toContain('SEGRETO')
  const html = renderToString(<SnapshotView snapshot={snapshot} />)
  expect(html).toContain('Il Faro'); expect(html).toContain('Il molo')
  expect(html).not.toContain('Vecchia sessione')
})

it('congela i titoli disponibili delle scene senza copiare note o corpi dei documenti', () => {
  const adventure: CampaignAdventure = { adventureId: 'adv', title: 'Il Faro', status: 'active', currentSceneId: 's2', playedSceneIds: ['s1', 'missing'], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }
  const titles = { adv: { s1: 'Il molo', s2: 'La lanterna' } }
  const snapshot = takeSnapshot({ fear: 2, pcs: [], countdowns: [], campaign: { trackers: [], adventures: [adventure] } }, titles)
  titles.adv.s1 = 'Titolo modificato'
  expect(snapshot.adventures?.[0]).toMatchObject({ currentSceneTitle: 'La lanterna', playedSceneTitles: { s1: 'Il molo' } })
  const html = renderToString(<SnapshotView snapshot={snapshot} />)
  expect(html).toContain('La lanterna'); expect(html).toContain('Il molo'); expect(html).toContain('missing')
  expect(html).not.toContain('Titolo modificato')
})

it('legge le avventure e le scene conservate nelle prime istantanee dello Storico', () => {
  const base = takeSnapshot({ fear: 2, pcs: [], countdowns: [], campaign: { trackers: [] } })
  const oldScene = { id: 's1', title: 'Il molo' }
  const newScene = { id: 's2', title: 'La lanterna' }
  const previous = { ...base, adventure: { adventureId: 'adv', title: 'Il Faro', playedScenes: [oldScene] } }
  const legacy = { ...base, adventure: { ...previous.adventure, playedScenes: [oldScene, newScene], currentScene: newScene } }
  render(<SnapshotView snapshot={legacy} prevSnapshot={previous} />)
  expect(screen.getByText('Il Faro')).toBeTruthy()
  expect(screen.getByText('Scena corrente: La lanterna')).toBeTruthy()
  expect(screen.getByRole('listitem').textContent).toBe('La lanterna')
})
