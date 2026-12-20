import { describe, expect, it } from 'vitest'
import type { Gold } from '../types.ts'
import { goldStorageNeedsDeposit, goldStorageProblem, resolveGoldTransfer, type GoldStoragePc, type GoldTransferRequest } from './goldStorage.ts'

const gold = (patch: Partial<Gold> = {}): Gold => ({ chests: 0, bags: 0, handfuls: 0, ...patch })
const pc = (carried: Gold = gold(), stored?: Gold) => ({ id: 'pc', name: 'Bruna', gold: carried, ...(stored === undefined ? {} : { storedGold: stored }), hope: 4 })
const request = (patch: Partial<GoldTransferRequest> = {}): GoldTransferRequest => ({ direction: 'deposit', amount: 1, unit: 'handfuls', confirmed: true, ...patch })
const coins = (g: Gold) => g.chests * 1000 + g.bags * 100 + g.handfuls * 10 + (g.coins ?? 0)

describe('oro custodito', () => {
  it('tratta solo il deposito assente come zero e conserva il resto della scheda', () => {
    const source = pc(gold({ handfuls: 3 })), result = resolveGoldTransfer(source, request())
    expect(goldStorageProblem(source)).toBeNull()
    expect(result.pc).toMatchObject({ id: 'pc', hope: 4, gold: gold({ handfuls: 2, coins: 0 }), storedGold: gold({ handfuls: 1, coins: 0 }) })
    expect(source).not.toHaveProperty('storedGold')
    expect(source.gold.handfuls).toBe(3)
    expect(resolveGoldTransfer(pc(), request({ direction: 'withdraw' })).problem).toContain('insufficiente')
  })

  it('normalizza base dieci senza perdere monete, anche con quantità non canoniche', () => {
    const source = pc(gold({ handfuls: 12, bags: 11, coins: 17 }), gold({ coins: 14 }))
    const result = resolveGoldTransfer(source, request({ amount: 1, unit: 'coins' })).pc!
    expect(result.gold).toEqual(gold({ chests: 1, bags: 2, handfuls: 3, coins: 6 }))
    expect(result.storedGold).toEqual(gold({ handfuls: 1, coins: 5 }))
    expect(coins(result.gold) + coins(result.storedGold)).toBe(coins(source.gold) + coins(source.storedGold!))
  })

  it.each(['coins', 'handfuls', 'bags', 'chests'] as const)('deposita e preleva %s conservando il totale', (unit) => {
    const source = pc(gold({ chests: 1 }))
    const deposited = resolveGoldTransfer(source, request({ unit })).pc!
    const withdrawn = resolveGoldTransfer(deposited, request({ direction: 'withdraw', unit })).pc!
    expect(coins(deposited.gold) + coins(deposited.storedGold)).toBe(coins(source.gold))
    expect(withdrawn.gold).toEqual({ ...source.gold, coins: 0 })
    expect(coins(withdrawn.storedGold)).toBe(0)
  })

  it('può oltrepassare un forziere se il carico precedente non lo supera', () => {
    const source = pc(gold({ chests: 1 }), gold({ chests: 3 }))
    expect(goldStorageNeedsDeposit(source)).toBe(false)
    const result = resolveGoldTransfer(source, request({ direction: 'withdraw', amount: 3, unit: 'chests' }))
    expect(result.pc?.gold.chests).toBe(4)
    expect(goldStorageNeedsDeposit(result.pc!)).toBe(true)
    expect(result.note).toContain('Custodisci')
  })

  it('blocca nuovi prelievi solo quando il carico precedente supera un forziere', () => {
    const source = pc(gold({ chests: 1, coins: 1 }), gold({ coins: 9 }))
    expect(goldStorageNeedsDeposit(source)).toBe(true)
    expect(resolveGoldTransfer(source, request({ direction: 'withdraw', unit: 'coins' })).problem).toContain('custodire')
    const deposited = resolveGoldTransfer(source, request({ unit: 'coins' })).pc!
    expect(goldStorageNeedsDeposit(deposited)).toBe(false)
    expect(resolveGoldTransfer(deposited, request({ direction: 'withdraw', unit: 'coins' })).pc?.gold.coins).toBe(1)
  })

  it('consente depositi parziali anche quando rimane più di un forziere', () => {
    const result = resolveGoldTransfer(pc(gold({ chests: 3 })), request({ unit: 'chests' }))
    expect(result.pc?.gold.chests).toBe(2)
    expect(result.pc?.storedGold.chests).toBe(1)
    expect(goldStorageNeedsDeposit(result.pc!)).toBe(true)
  })

  it('accetta grandi saldi sicuri senza un tetto arbitrario', () => {
    const amount = Number.MAX_SAFE_INTEGER - 1
    const source = pc(gold({ coins: amount })), result = resolveGoldTransfer(source, request({ amount, unit: 'coins' }))
    expect(result.problem).toBeUndefined()
    expect(coins(result.pc!.gold)).toBe(0)
    expect(coins(result.pc!.storedGold)).toBe(amount)
  })

  it('rifiuta disponibilità insufficiente e trasferimenti non confermati', () => {
    expect(resolveGoldTransfer(pc(gold({ coins: 9 })), request()).problem).toContain('insufficiente')
    expect(resolveGoldTransfer(pc(gold({ handfuls: 2 })), request({ confirmed: false })).pc).toBeUndefined()
  })

  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rifiuta quantità non valide: %s', (amount) => {
    expect(resolveGoldTransfer(pc(gold({ chests: 1 })), request({ amount })).pc).toBeUndefined()
  })

  it.each([
    { gold: null }, { gold: undefined }, { gold: gold({ coins: null as unknown as number }) },
    { gold: gold({ bags: -1 }) }, { gold: gold({ handfuls: 1.5 }) },
    { gold: gold({ chests: Number.MAX_SAFE_INTEGER }) }, { storedGold: null },
    { storedGold: gold({ coins: NaN }) },
  ])('rifiuta giacenze non valide senza autorizzare altro carico: %j', (patch) => {
    const source = { ...pc(), ...patch } as unknown as GoldStoragePc
    expect(goldStorageProblem(source)).toBeTruthy()
    expect(goldStorageNeedsDeposit(source)).toBe(true)
    expect(resolveGoldTransfer(source, request()).pc).toBeUndefined()
  })

  it('rifiuta overflow della somma, della conversione e richieste malformate', () => {
    const unsafeSum = pc(gold({ coins: Number.MAX_SAFE_INTEGER }), gold({ coins: 1 }))
    expect(goldStorageProblem(unsafeSum)).toContain('totale')
    expect(resolveGoldTransfer(pc(gold({ chests: 1 })), request({ amount: Number.MAX_SAFE_INTEGER, unit: 'chests' })).pc).toBeUndefined()
    expect(resolveGoldTransfer(pc(), request({ unit: '__proto__' as GoldTransferRequest['unit'] })).pc).toBeUndefined()
    expect(resolveGoldTransfer(pc(), request({ direction: 'other' as GoldTransferRequest['direction'] })).pc).toBeUndefined()
    expect(resolveGoldTransfer(pc(), null as unknown as GoldTransferRequest).pc).toBeUndefined()
  })
})
