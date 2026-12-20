import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { entryExitInfos, grantEntryExitInfo, prepareEntryExitRoll } from './entryExit.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor } from './cooperation.ts'
import { resolveHfQuick, type HfQuickRequest } from './hopeFearQuick.ts'
import { buildSheetFile, cleanTableState, readSheetFile, withFreshIds } from './pcSheet.ts'
import { pcToChatText, pcToMarkdown } from './pcMarkdown.ts'

const hero = (id = 'p') => ({ ...newPc(), id, classId: 'assassin' as const, hope: 4 })
const ready = (id = 'p') => grantEntryExitInfo(grantEntryExitInfo(hero(id), `${id}1`, 'GM_ONLY primo percorso'), `${id}2`, 'GM_ONLY secondo percorso')
const actor = (id: string, selected: string[], disadvantage = 0): CooperativeActor => ({ id, entryExitId: selected, trait: 'agility', modifier: 0, advantage: 0, disadvantage, table: { hope: 11, fear: 2, advantageDie: 4 } })

it('rifiuta identità duplicate, mancanti o già consumate senza consumare altre informazioni', () => {
  const pc = ready(), ids = entryExitInfos(pc).map((e) => e.id)
  for (const selected of [[ids[0], ids[0]], [ids[0], 'missing']]) expect(prepareEntryExitRoll(pc, selected).pc).toBeUndefined()
  const used = prepareEntryExitRoll(pc, [ids[1]]).pc!
  expect(entryExitInfos(used).map((e) => e.id)).toEqual([ids[0]])
  expect(prepareEntryExitRoll(used, [ids[0], ids[1]]).pc).toBeUndefined()
  expect(entryExitInfos(used)).toHaveLength(1); expect(entryExitInfos(pc)).toHaveLength(2)
})
it('selezione vuota non concede vantaggio né consuma; gli ID singoli precedenti restano validi', () => {
  const p = ready(), id = entryExitInfos(p)[0].id
  for (const selection of [undefined, '', []]) expect(prepareEntryExitRoll(p, selection)).toEqual({ pc: p, advantage: 0 })
  expect(prepareEntryExitRoll(p, id).advantage).toBe(1)
})
it('in Gruppo due informazioni sono una fonte sola: uno svantaggio la annulla per ogni partecipante', () => {
  const p = ready('p'), ally = ready('a'), pcs = [p, ally]
  const actors = pcs.map((pc) => actor(pc.id, entryExitInfos(pc).map((e) => e.id), 1))
  const out = prepareCooperation(pcs, { mode: 'group', actors, difficulty: 10, confirmed: true })
  expect(out.draft?.rolls.map((r) => r.advantageApplied)).toEqual([0, 0])
  expect(out.draft?.pcs.map((pc) => entryExitInfos(pc).length)).toEqual([0, 0])
  expect(pcs.map((pc) => entryExitInfos(pc).length)).toEqual([2, 2])
})
it('Combinato: consuma tutte e sole le fonti selezionate sui due tiri, non riassegna i premi', () => {
  const pcs = [ready('p'), ready('a')]
  const actors = pcs.map((pc, i) => actor(pc.id, entryExitInfos(pc).slice(0, i ? 1 : 2).map((e) => e.id)))
  const draft = prepareCooperation(pcs, { mode: 'tag', actors, difficulty: 10, confirmed: true }).draft!
  const out = settleCooperation(draft, pcs, 1)
  expect(out.pcs?.map((pc) => entryExitInfos(pc).length)).toEqual([0, 1])
  expect(out.pcs?.map((pc) => pc.hope)).toEqual([2, 5])
})
it('riferimenti privati omessi in tutte le copie condivisibili e nelle copie senza note', () => {
  const p = ready()
  for (const mode of ['complete', 'shareable'] as const) for (const includeNotes of [false, true]) {
    const file = buildSheetFile([p], { mode, includeNotes, clean: false }), text = JSON.stringify(file)
    if (mode === 'complete' && includeNotes) expect(text).toContain('GM_ONLY')
    else expect(text).not.toContain('GM_ONLY')
    expect(entryExitInfos(readSheetFile(JSON.parse(text)).pcs[0])).toHaveLength(2)
  }
  expect(pcToChatText(p)).not.toContain('GM_ONLY')
  expect(pcToMarkdown(p, { shareable: true, includeNotes: false })).not.toContain('GM_ONLY')
})
it('copia completa conserva i riferimenti privati e rimappa tutti gli ID; copia pulita non li conserva', () => {
  const p = ready(), copy = withFreshIds(p), oldIds = entryExitInfos(p).map((e) => e.id)
  expect(entryExitInfos(copy)).toHaveLength(2)
  expect(entryExitInfos(copy).map((e) => e.name)).toEqual(entryExitInfos(p).map((e) => e.name))
  expect(entryExitInfos(copy).some((e) => oldIds.includes(e.id))).toBe(false)
  expect(entryExitInfos(cleanTableState(copy))).toEqual([])
})
it('riferimenti non validi non pagano né generano ID o dadi', () => {
  const p = hero(), rng = vi.fn(), makeId = vi.fn(() => 'id')
  for (const label of ['x'.repeat(81), 3, null]) {
    expect(resolveHfQuick(p, { kind: 'entry-exit', confirmed: true, label } as HfQuickRequest, rng, makeId).pc).toBeUndefined()
  }
  expect(rng).not.toHaveBeenCalled(); expect(makeId).not.toHaveBeenCalled(); expect(p.hope).toBe(4)
})
it('un riferimento di 80 caratteri resta identico nel salvataggio personale reimportato', () => {
  const p = grantEntryExitInfo(hero(), 'long', 'x'.repeat(80))
  const file = buildSheetFile([p], { mode: 'complete', includeNotes: true, clean: false })
  expect(entryExitInfos(readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0])[0].name).toBe(entryExitInfos(p)[0].name)
})
