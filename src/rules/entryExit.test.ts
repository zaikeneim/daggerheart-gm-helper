import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { ENTRY_EXIT_PREFIX, entryExitInfo, grantEntryExitInfo, prepareEntryExitRoll } from './entryExit.ts'
import { resolveHfQuick } from './hopeFearQuick.ts'
import { applyPcEvent } from './effects.ts'
import { buildSheetFile, cleanTableState, readSheetFile, withFreshIds } from './pcSheet.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor } from './cooperation.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'a', classId: 'assassin', subclass: 'Gilda dei Carnefici', hope: 4, ...patch })
const ready = (p = hero(), id = 'one') => grantEntryExitInfo(p, id)
const actor = (id: string, entryExitId?: string): CooperativeActor => ({ id, entryExitId, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 11, fear: 2, advantageDie: 3 } })

it('attivazioni ripetute pagano e conservano informazioni distinte senza ricariche inventate', () => {
  const p = hero({ effects: [{ id: 'other', name: 'Effetto inventato', source: 'GM', conditions: [], expires: 'manual' }] }), rng = vi.fn()
  const first = resolveHfQuick(p, { kind: 'entry-exit', confirmed: true }, rng, () => 'one').pc!
  const second = resolveHfQuick(first, { kind: 'entry-exit', confirmed: true }, rng, () => 'two').pc!
  expect(second.hope).toBe(2); expect(rng).not.toHaveBeenCalled()
  expect(second.effects).toContainEqual(p.effects![0]); expect(second.effects?.filter((e) => e.id.startsWith(ENTRY_EXIT_PREFIX))).toHaveLength(2)
  const used = prepareEntryExitRoll(second, entryExitInfo(first)?.id).pc!
  expect(entryExitInfo(used)?.id).toBe(`${ENTRY_EXIT_PREFIX}two`)
  expect(used.hope).toBe(2)
})
it('un tiro irrilevante, scena, sessione o riposo non eliminano l’informazione in attesa', () => {
  const p = ready()
  expect(prepareEntryExitRoll(p).pc).toBe(p)
  for (const event of ['action', 'rollFear', 'scene', 'shortRest', 'longRest', 'session'] as const) expect(entryExitInfo(applyPcEvent(p, event))?.id).toBe(entryExitInfo(p)?.id)
})
it('il tiro pertinente consuma esattamente la fonte scelta, senza ripagare o modificare statistiche', () => {
  const p = ready(), id = entryExitInfo(p)!.id, out = prepareEntryExitRoll(p, id)
  expect(out.advantage).toBe(1); expect(out.pc?.hope).toBe(4); expect(out.pc?.traits).toEqual(p.traits)
  expect(entryExitInfo(out.pc!)).toBeUndefined(); expect(prepareEntryExitRoll(out.pc!, id).pc).toBeUndefined()
  expect(entryExitInfo(p)).toBeDefined()
})
it('Base in multiclasse ammessa; classe estranea, PG incapace o riferimento vecchio rifiutati', () => {
  const secondary = hero({ classId: 'warrior', multiclass: { classId: 'assassin', subclass: 'Gilda degli Avvelenatori', spellcastTrait: 'knowledge' } })
  const acquired = resolveHfQuick(secondary, { kind: 'entry-exit', confirmed: true }).pc!
  expect(acquired.hope).toBe(3); expect(prepareEntryExitRoll(acquired, entryExitInfo(acquired)!.id).advantage).toBe(1)
  const p = ready(), id = entryExitInfo(p)!.id
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: p.hpMax }, { classId: 'wizard' as const }]) expect(prepareEntryExitRoll({ ...p, ...patch }, id).pc).toBeUndefined()
})
it('copia completa rimappa l’identità conservando la meccanica, quella pulita la elimina', () => {
  const p = ready(), copy = withFreshIds(p)
  expect(copy.id).not.toBe(p.id); expect(entryExitInfo(copy)?.id).not.toBe(entryExitInfo(p)?.id)
  expect(entryExitInfo(copy)?.id.startsWith(ENTRY_EXIT_PREFIX)).toBe(true)
  expect(prepareEntryExitRoll(copy, entryExitInfo(p)?.id).pc).toBeUndefined()
  expect(prepareEntryExitRoll(copy, entryExitInfo(copy)?.id).advantage).toBe(1)
  expect(entryExitInfo(cleanTableState(copy))).toBeUndefined()
  const file = buildSheetFile([p], { mode: 'shareable', clean: false, includeNotes: false })
  expect(entryExitInfo(readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0])?.id).toBe(entryExitInfo(p)?.id)
})
it('Gruppo: vantaggio del leader e della reazione senza consumo nell’anteprima o premi della reazione', () => {
  const p = ready(), ally = ready(hero({ id: 'b', hope: 2 }), 'ally'), absent = hero({ id: 'out', hope: 6 })
  const actors = [actor('a', entryExitInfo(p)?.id), actor('b', entryExitInfo(ally)?.id)]
  const out = prepareCooperation([p, ally, absent], { mode: 'group', actors, difficulty: 10, confirmed: true })
  expect(out.problem).toBeUndefined(); expect(out.draft?.rolls.map((r) => r.advantageApplied)).toEqual([3, 3])
  expect(entryExitInfo(p)).toBeDefined(); expect(out.draft?.pcs.slice(0, 2).some((pc) => entryExitInfo(pc))).toBe(false)
  const result = settleCooperation(out.draft!, [p, ally, absent])
  expect(result.pcs?.map((pc) => pc.hope)).toEqual([5, 2, 6]); expect(result.fear).toBe(0)
  expect(result.pcs?.[2]).toBe(absent)
})
it('Aiuto: l’informazione migliora solo il tiro del beneficiario, non il dado dell’aiutante', () => {
  const p = ready(), ally = ready(hero({ id: 'b' }), 'ally'), rng = vi.fn(() => 0)
  const invalid = prepareCooperation([p, ally], { mode: 'help', actors: [actor('a'), actor('b', entryExitInfo(ally)?.id)], difficulty: 10, confirmed: true }, rng)
  expect(invalid.draft).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  const valid = prepareCooperation([p, ally], { mode: 'help', actors: [actor('a', entryExitInfo(p)?.id), { ...actor('b'), helpValue: 5 }], difficulty: 10, confirmed: true }, rng)
  expect(valid.draft?.rolls[0].advantageApplied).toBe(5) // massimo, non somma dei dadi
  expect(entryExitInfo(valid.draft!.pcs[0])).toBeUndefined(); expect(entryExitInfo(valid.draft!.pcs[1])).toBeDefined()
})
it('Combinato conserva il consumo sui due tiri effettuati anche scegliendo l’esito del partner', () => {
  const p = ready(), ally = ready(hero({ id: 'b' }), 'ally')
  const actors = [actor('a', entryExitInfo(p)?.id), actor('b', entryExitInfo(ally)?.id)]
  const draft = prepareCooperation([p, ally], { mode: 'tag', actors, difficulty: 10, confirmed: true }).draft!
  const out = settleCooperation(draft, [p, ally], 1)
  expect(out.pcs?.map((pc) => pc.hope)).toEqual([2, 5]); expect(out.pcs?.some((pc) => entryExitInfo(pc))).toBe(false)
})
