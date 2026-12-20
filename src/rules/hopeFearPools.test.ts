import { describe, expect, it, vi } from 'vitest'
import { newPc, STORE_VERSION } from '../store/core.ts'
import { migrateState } from '../store/migrations.ts'
import type { PC } from '../types.ts'
import { hfPoolPatch, hfPoolValue, hfPools } from './hopeFearPools.ts'
import { restExpansion } from './hopeFear.ts'
import { resolveHfQuick } from './hopeFearQuick.ts'
import { cleanTableState } from './pcSheet.ts'
const witch = (patch: Partial<PC> = {}): PC => ({ ...newPc(), classId: 'witch', subclass: 'Strega Liminale', multiclass: { classId: 'assassin', subclass: 'Gilda degli Avvelenatori', spellcastTrait: 'knowledge' }, ...patch })
describe('riserve HF indipendenti e compatibilità del vecchio contatore', () => {
  it('il vecchio contatore conserva la precedenza storica delle Tossine, senza duplicarsi', () => {
    const p = witch({ hf: { subclassTokens: 4 } })
    expect(hfPools(p).map((p) => p.id)).toEqual(['talisman', 'toxins'])
    expect(hfPoolValue(p, 'talisman')).toBe(0); expect(hfPoolValue(p, 'toxins')).toBe(4)
    const assassin = witch({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori', multiclass: { classId: 'witch', subclass: 'Siepe', spellcastTrait: 'knowledge' }, hf: { subclassTokens: 3 } })
    expect(hfPoolValue(assassin, 'toxins')).toBe(3); expect(hfPoolValue(assassin, 'talisman')).toBe(0)
    const onlyWitch = witch({ multiclass: undefined, hf: { subclassTokens: 4 } })
    expect(hfPoolValue(onlyWitch, 'talisman')).toBe(4)
  })
  it('preparare tossine non usa né sostituisce i gettoni del talismano', () => {
    const p = witch({ hf: { subclassTokens: 4, talismanTokens: 4 } })
    const r = resolveHfQuick(p, { kind: 'toxins', confirmed: true, values: [3] })
    expect(r.pc?.stressMarked).toBe(1)
    expect(hfPoolValue(r.pc!, 'toxins')).toBe(8); expect(hfPoolValue(r.pc!, 'talisman')).toBe(4)
    expect(r.pc?.hf?.subclassTokens).toBe(8)
    const corrected = { ...r.pc!, hf: { ...r.pc!.hf, ...hfPoolPatch(r.pc!, 'talisman', 2) } }
    expect(hfPoolValue(corrected, 'toxins')).toBe(8); expect(corrected.hf.subclassTokens).toBe(8)
  })
  it('breve cancella solo il talismano; lungo cancella entrambe le riserve, anche in multiclasse', () => {
    const p = witch({ hf: { toxins: 5, talismanTokens: 3, subclassTokens: 3 } })
    const short = restExpansion(p, 'short', [])
    expect(hfPoolValue(short, 'toxins')).toBe(5); expect(hfPoolValue(short, 'talisman')).toBe(0)
    const long = restExpansion(p, 'long', [])
    expect(hfPoolValue(long, 'toxins')).toBe(0); expect(hfPoolValue(long, 'talisman')).toBe(0)
    expect(p.hf).toEqual({ toxins: 5, talismanTokens: 3, subclassTokens: 3 })
    const old = witch({ hf: { subclassTokens: 4 } })
    expect(restExpansion(old, 'short', []).hf?.subclassTokens).toBe(4)
    expect(restExpansion(old, 'long', []).hf?.subclassTokens).toBe(0)
  })
  it('campo esplicito a zero non risorge dal vecchio contatore; fonte assente non viene inventata', () => {
    expect(hfPoolValue(witch({ hf: { subclassTokens: 4, talismanTokens: 0 } }), 'talisman')).toBe(0)
    const p = witch({ classId: 'wizard', subclass: '', multiclass: undefined, hf: { subclassTokens: 9 } })
    expect(hfPools(p)).toEqual([]); expect(hfPoolValue(p, 'toxins')).toBe(0)
    expect(() => hfPoolPatch(p, 'toxins', -1)).toThrow()
  })
  it('precisione numerica, costo insufficiente e annullamento non tirano dadi né cambiano riserve', () => {
    const p = witch({ hf: { toxins: Number.MAX_SAFE_INTEGER, talismanTokens: 4 } }), rng = vi.fn(() => 0)
    expect(resolveHfQuick(p, { kind: 'toxins', confirmed: true }, rng).pc).toBeUndefined()
    expect(resolveHfQuick(p, { kind: 'toxins', confirmed: false }, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(p.hf?.talismanTokens).toBe(4)
  })
  it('scheda pulita azzera entrambe, senza perdere scelte di classe e sottoclasse', () => {
    const p = witch({ hf: { toxins: 5, talismanTokens: 3, subclassTokens: 3 } }), r = cleanTableState(p)
    expect(r.hf).toMatchObject({ toxins: 0, talismanTokens: 0, subclassTokens: 0 })
    expect(r.multiclass).toEqual(p.multiclass); expect(p.hf?.toxins).toBe(5)
    for (const version of [5, STORE_VERSION]) {
      const restored = migrateState(JSON.parse(JSON.stringify({ pcs: [p] })), version)
      expect((restored.pcs as PC[])[0].hf).toEqual(p.hf)
    }
  })
})
