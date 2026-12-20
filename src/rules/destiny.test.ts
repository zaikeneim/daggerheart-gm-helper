import { expect, it } from 'vitest'
import type { Campaign, CampaignTracker } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { DESTINY_NODES, destinyBoxesProblem, destinyCounts, destinyGroupTier, destinyStateProblem, nextDestinySession, resolveDestiny, toggleDestinyBox, type DestinyInput, type DestinyRequest, type DestinyState } from './destiny.ts'

const state = (marked: string[] = [], resolvedSessions: number[] = []): DestinyState => ({ version: 1, marked, startedSession: 1, resolvedSessions })
const trackers = (marked: string[] = []): CampaignTracker[] => destinyCounts(marked).map((value, i) => ({ id: `d${i + 1}`, name: `Contatore inventato ${i + 1}`, rule: `doom-${i + 1}` as CampaignTracker['rule'], value, perPc: false, pcValues: {}, min: 0, max: null, sessionReset: 'none', note: '' }))
const input = (marked?: string[]): DestinyInput => ({ campaign: { ...emptyCampaign(), trackers: trackers(marked), ...(marked ? { destiny: state(marked) } : {}) }, pcs: [{ ...newPc(), id: 'p', level: 8 }], session: 1, fear: 2 })
const request = (boxes: string[], patch: Partial<DestinyRequest> = {}): DestinyRequest => ({ mode: 'session', boxes, session: 1, confirmed: true, ...patch })

it('riproduce solo posizioni e dipendenze: 19/19/18/12 caselle, 68 ID distinti', () => {
  expect([1, 2, 3, 4].map((tier) => DESTINY_NODES.filter((n) => n.tier === tier).length)).toEqual([19, 19, 18, 12])
  expect(new Set(DESTINY_NODES.map((n) => n.id)).size).toBe(68)
  expect(DESTINY_NODES.find((n) => n.id === '4.10.1.1')).toMatchObject({ parent: '4.10.1', ordinal: 12, depth: 2 })
})
it('i figli richiedono tutta la catena e le caselle non possono essere duplicate o inventate', () => {
  for (const boxes of [['1.1.1'], ['4.10', '4.10.1.1'], ['1.1', '1.1'], ['non-esiste']]) expect(destinyBoxesProblem(boxes)).toBeTruthy()
  expect(destinyBoxesProblem(['4.10', '4.10.1', '4.10.1.1'])).toBeNull()
  expect(destinyBoxesProblem(null)).toBeTruthy()
})
it('togliere un padre dalla bozza toglie solo i suoi discendenti, non un altro ramo', () => {
  const boxes = ['4.1', '4.10', '4.10.1', '4.10.1.1']
  expect(toggleDestinyBox(boxes, '4.10', false)).toEqual(['4.1'])
  expect(toggleDestinyBox([], '1.1.1', true)).toEqual([])
  expect(boxes).toHaveLength(4)
})
it('attivazione esplicita a zero senza Paura, migrazione implicita o modifica del gruppo', () => {
  const s = input(), before = structuredClone(s), r = resolveDestiny(s, request([], { mode: 'activate' }))
  expect(r.campaign?.destiny).toEqual(state()); expect(r.fear).toBe(2); expect(s).toEqual(before)
  expect(r.campaign?.trackers.map((t) => t.value)).toEqual([0, 0, 0, 0])
})
it('ricostruire caselle passate richiede i totali esatti e non rigioca la Paura', () => {
  const s = input(); s.campaign.trackers = trackers(['4.1', '4.2'])
  expect(resolveDestiny(s, request(['4.1'], { mode: 'activate' })).campaign).toBeUndefined()
  const r = resolveDestiny(s, request(['4.1', '4.2'], { mode: 'activate' }))
  expect(r.fear).toBe(2); expect(r.campaign?.destiny?.marked).toEqual(['4.1', '4.2'])
})
it('crea i contatori mancanti senza sovrascrivere quelli di altre regole', () => {
  const s = input(); s.campaign.trackers = [{ ...trackers()[0], id: 'custom', rule: undefined, value: 7 }]
  const r = resolveDestiny(s, request([], { mode: 'activate' }))
  expect(r.campaign?.trackers).toHaveLength(5); expect(r.campaign?.trackers[0]).toEqual(s.campaign.trackers[0])
})
it('rifiuta contatori ambigui e collisioni di identificativi prima di cambiare il tavolo', () => {
  const s = input(), t = s.campaign.trackers[0]
  for (const values of [[t, { ...t, id: 'dup' }], [t, t], [{ ...t, id: 'destiny:doom-2', rule: undefined }], [{ ...t, perPc: true }]]) {
    const source = { ...s, campaign: { ...s.campaign, trackers: values } }, before = structuredClone(source)
    expect(resolveDestiny(source, request([], { mode: 'activate' })).campaign).toBeUndefined(); expect(source).toEqual(before)
  }
})
it('la fonte non si può riattivare per azzerare sessioni o caselle', () => {
  expect(resolveDestiny(input(['1.1']), request([], { mode: 'activate' })).campaign).toBeUndefined()
})
it('conferma e tipo di richiesta sono obbligatori anche nel risolutore puro', () => {
  const s = input([])
  expect(resolveDestiny(s, request(['1.1'], { confirmed: false })).campaign).toBeUndefined()
  expect(resolveDestiny(s, request(['1.1'], { mode: 'wrong' as DestinyRequest['mode'] })).campaign).toBeUndefined()
})
it('una casella a fine sessione non si risolve una seconda volta', () => {
  const r = resolveDestiny(input([]), request(['1.1']))
  expect(r.campaign?.destiny?.resolvedSessions).toEqual([1]); expect(r.fear).toBe(2)
  expect(resolveDestiny({ ...input([]), campaign: r.campaign! }, request(['1.1', '1.1.1'])).campaign).toBeUndefined()
})
it('rango dal gruppo attivo: altri PG non concedono un rango superiore', () => {
  const s = input([]); s.pcs = [{ ...s.pcs[0], level: 1 }, { ...newPc(), id: 'other', level: 10 }]
  s.campaign.adventures = [{ adventureId: 'a', status: 'active', pcIds: ['p'] } as NonNullable<Campaign['adventures']>[number]]
  expect(destinyGroupTier(s.pcs, s.campaign)).toBe(1)
  expect(resolveDestiny(s, request(['2.1'])).campaign).toBeUndefined()
  expect(resolveDestiny(s, request(['1.1'])).campaign).toBeTruthy()
  expect(destinyGroupTier([{ ...s.pcs[0], level: Number.NaN }], emptyCampaign())).toBeNull()
})
it.each([{ boxes: [] }, { boxes: ['1.1', '1.1.1'] }])('saltare o accelerare richiede una deroga motivata: $boxes', ({ boxes }) => {
  const s = input([])
  expect(resolveDestiny(s, request(boxes)).campaign).toBeUndefined()
  expect(resolveDestiny(s, request(boxes, { flexible: true })).campaign).toBeUndefined()
  expect(resolveDestiny(s, request(boxes, { flexible: true, reason: 'Scelta narrativa inventata' })).campaign?.destiny?.resolvedSessions).toEqual([1])
})
it('ogni casella di quarto rango usa il conteggio precedente, anche in un lotto', () => {
  const s = input(['4.1', '4.2']); s.fear = 1
  const r = resolveDestiny(s, request(['4.1', '4.2', '4.3', '4.4'], { flexible: true, reason: 'Ritmo inventato' }))
  expect(r.fear).toBe(6); expect(r.campaign?.trackers[3].value).toBe(4)
  const first = resolveDestiny(input([]), request(['4.1']))
  expect(first.fear).toBe(2)
})
it('la Paura resta entro 12 senza perdere le caselle effettivamente segnate', () => {
  const s = input(['4.1', '4.2']); s.fear = 11
  const r = resolveDestiny(s, request(['4.1', '4.2', '4.3']))
  expect(r.fear).toBe(12); expect(r.campaign?.destiny?.marked).toHaveLength(3)
})
it('attivazione tardiva e sessioni arretrate non inventano o duplicano risoluzioni', () => {
  const s = input(); s.session = 10
  const activated = resolveDestiny(s, request([], { mode: 'activate' })).campaign!
  expect(activated.destiny?.startedSession).toBe(10)
  const now = { ...s, campaign: activated, session: 12 }
  expect(resolveDestiny(now, request(['1.1'], { session: 9 })).campaign).toBeUndefined()
  expect(resolveDestiny(now, request(['1.1'], { session: 13 })).campaign).toBeUndefined()
  const r = resolveDestiny(now, request(['1.1'], { session: 10 }))
  expect(nextDestinySession(r.campaign!.destiny!)).toBe(11)
})
it('rettifica esplicita conserva le sessioni e non restituisce né riaddebita Paura', () => {
  const s = input(['4.1', '4.2']); s.campaign.destiny!.resolvedSessions = [1]
  expect(resolveDestiny(s, request([], { mode: 'correct' })).campaign).toBeUndefined()
  const r = resolveDestiny(s, request([], { mode: 'correct', reason: 'Rettifica inventata' }))
  expect(r.fear).toBe(2); expect(r.campaign?.destiny?.resolvedSessions).toEqual([1]); expect(r.campaign?.trackers[3].value).toBe(0)
  expect(resolveDestiny(s, request(['4.10.1.1'], { mode: 'correct', reason: 'Rettifica inventata' })).campaign).toBeUndefined()
})
it('una rettifica può riallineare un contatore numericamente corrotto alle caselle valide', () => {
  const s = input(['4.1']); s.campaign.trackers[3].value = Number.NaN
  expect(resolveDestiny(s, request(['4.1', '4.2'])).campaign).toBeUndefined()
  const r = resolveDestiny(s, request(['4.1'], { mode: 'correct', reason: 'Ripristino inventato' }))
  expect(r.campaign?.trackers[3].value).toBe(1); expect(r.fear).toBe(2)
})
it('le caselle non si rimuovono dal percorso di fine sessione', () => {
  expect(resolveDestiny(input(['1.1']), request([], { flexible: true, reason: 'Non basta' })).campaign).toBeUndefined()
})
it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5, '2'])('riserva Paura non valida %s non viene riscritta', (fear) => {
  const s = { ...input([]), fear: fear as number }, before = structuredClone(s)
  expect(resolveDestiny(s, request(['4.1'])).campaign).toBeUndefined(); expect(s).toEqual(before)
})
it('stati corrotti, versioni ignote e sessioni future non vengono normalizzati in silenzio', () => {
  const malformed = [null, {}, { ...state(), version: 2 }, { ...state(), marked: ['wrong'] }, { ...state(), marked: ['4.10.1'] }, { ...state(), resolvedSessions: [1, 1] }, { ...state(), startedSession: 0 }]
  for (const bad of malformed) expect(destinyStateProblem(bad)).toBeTruthy()
  const s = input([]); s.campaign.destiny!.resolvedSessions = [2]
  expect(resolveDestiny(s, request(['1.1'])).campaign).toBeUndefined()
})
it('i valori e le fonti estranee vengono preservati, nessuna motivazione privata nel diario', () => {
  const s = input([]), original = structuredClone(s)
  const r = resolveDestiny(s, request([], { flexible: true, reason: 'SEGRETO GM inventato' }))
  expect(r.campaign?.notes).toBe(s.campaign.notes); expect(r.note).not.toContain('SEGRETO GM'); expect(s).toEqual(original)
  expect(r.campaign?.destiny).not.toHaveProperty('reason')
})
