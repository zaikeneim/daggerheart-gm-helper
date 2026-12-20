import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { DREAD_ADVANCED_CARDS } from './dreadCatalog.ts'
import { emptyCampaign } from './campaign.ts'
import { applyPcEvent } from './effects.ts'
import { activateDreadState, cleanDreadStateResources, dreadDamageContribution, dreadMasteryAvailable, dreadPhysicalImmune, dreadStateActive, dreadStateEvent, dreadStateProblem, dreadStateTokens, endDreadState, prepareDreadAction, preserveDreadStateUse, reduceLiminalAttack, remapDreadStateEffects, resolveDreadWitness, spendDreadArmy, suppressDreadFear, type DreadStateKey } from './dreadStates.ts'

const card = (key: DreadStateKey, id = key): PcDomainCard => {
  const meta = DREAD_ADVANCED_CARDS[key]
  return { id, card: { id: `raw-${id}`, name: meta.name, domain: 'Terrore', level: meta.level, type: meta.type, recallCost: meta.recall, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0, mechanic: key }
}
const hero = (key: DreadStateKey = 'dread-liminal-veil', patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Inventato', hope: 6, scars: 0, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, domainCards: [card(key)], ...patch })
const activate = (key: DreadStateKey, patch: Partial<PC> = {}) => { const pc = hero(key, patch); return activateDreadState([pc], [pc], 'p', key, { fear: 4, confirmed: true, eventId: 'cast', total: 14 }).pcs![0] }
const enemy = (patch: Partial<AdversaryInstance> = {}): AdversaryInstance => ({ id: 'enemy', label: 'Minaccia inventata', hpMarked: 0, stressMarked: 4, defeated: false, conditions: [], acted: false, tokens: 0, notes: '', template: { id: 'raw', name: 'Minaccia', tier: 1, type: 'Standard', description: '', motives: '', difficulty: 12, major: 5, severe: 10, hp: 6, stress: 4, atk: 1, attackName: 'Colpo', range: 'Mischia', damage: '1d6', damageType: 'fis', experiences: [], features: [], source: 'custom' }, ...patch })
const combat = (target = enemy()): Combat => ({ id: 'combat', name: 'Inventato', adversaries: [target], environment: null, startedAt: 1 })
const mastery = (patch: Partial<PC> = {}): PC => hero('dread-dread-mastery', { domainCards: [card('dread-dread-mastery'), card('dread-liminal-veil'), card('dread-dark-army'), card('dread-dread-avatar')], ...patch })

describe.each(['petrified', 'weredrake'] as const)('Terrore con maledizione %s', (curse) => {
  it('blocca le nuove attivazioni prima di costi, ricevute e dadi', () => {
    const p = hero('dread-liminal-veil', { stressMarked: 5, hf: { curse, transformation: 'werewolf', wolfForm: true } }), before = structuredClone(p), rng = vi.fn(() => 0)
    const result = activateDreadState([p], [p], p.id, 'dread-liminal-veil', { confirmed: true, fear: 4 }, emptyCampaign(), rng)
    expect(result.problem).toMatch(/Pietrificato|Dracoide/); expect(result.pcs).toBeUndefined()
    expect(p).toEqual(before); expect(rng).not.toHaveBeenCalled()
  })
  it('non paga Padronanza sul successo con Paura né scatena Furia', () => {
    const p = mastery({ stressMarked: 4, hf: { curse, transformation: 'werewolf', wolfForm: true } }), before = structuredClone(p), rng = vi.fn(() => 0)
    const result = suppressDreadFear([p], [p], p.id, { eventId: 'fear-roll', success: true, withHope: false, confirmed: true }, emptyCampaign(), rng)
    expect(result.problem).toMatch(/Pietrificato|Dracoide/); expect(result.pcs).toBeUndefined(); expect(result.fearDelta).toBeUndefined()
    expect(p).toEqual(before); expect(rng).not.toHaveBeenCalled()
  })
  it('non spende o tira gettoni Armata su attacco e difesa già preparati', () => {
    const active = activate('dread-dark-army'), p = { ...active, hf: { ...active.hf, curse } }, before = structuredClone(p), rng = vi.fn(() => 0)
    for (const mode of ['attack', 'defense'] as const) {
      const result = spendDreadArmy([p], [p], p.id, { eventId: 'damage', count: 2, mode, confirmed: true, near: true }, rng)
      expect(result.problem).toMatch(/Pietrificato|Dracoide/); expect(result.pcs).toBeUndefined(); expect(result.amount).toBeUndefined()
    }
    expect(p).toEqual(before); expect(dreadStateTokens(p, 'dread-dark-army')).toBe(8); expect(rng).not.toHaveBeenCalled()
  })
  it('non spende Velo Liminale dopo un attacco già tirato', () => {
    const active = activate('dread-liminal-veil'), p = { ...active, hf: { ...active.hf, curse } }, before = structuredClone(p)
    const result = reduceLiminalAttack([p], [p], p.id, { eventId: 'attack', tokens: 2, confirmed: true })
    expect(result.problem).toMatch(/Pietrificato|Dracoide/); expect(result.pcs).toBeUndefined(); expect(result.penalty).toBeUndefined()
    expect(p).toEqual(before); expect(dreadStateTokens(p, 'dread-liminal-veil')).toBe(4)
  })
  it('permette Foschia sul beneficiario maledetto e la fine degli effetti', () => {
    const p = hero('dread-spectral-mist'), ally = hero('dread-spectral-mist', { id: 'ally', hf: { curse } })
    const result = activateDreadState([p, ally], [p, ally], p.id, 'dread-spectral-mist', { confirmed: true, fear: 0, targetIds: [ally.id] })
    expect(result.pcs?.map(dreadPhysicalImmune)).toEqual([true, true]); expect(result.pcs?.[1].hf?.curse).toBe(curse)
    const cursed = result.pcs!.map((pc) => ({ ...pc, hf: { ...pc.hf, curse } }))
    expect(endDreadState(cursed, p.id, 'dread-spectral-mist').pcs?.map(dreadPhysicalImmune)).toEqual([false, false])
  })
  it('mantiene i premi passivi di Assaporare, Invocare e Avatar', () => {
    const savor = hero('dread-savor-anguish', { stressMarked: 3, hf: { curse } })
    expect(resolveDreadWitness([savor], [savor], savor.id, { kind: 'severe', eventId: 'severe', targetId: 'enemy', confirmed: true, near: true }, combat()).pcs?.[0].stressMarked).toBe(2)
    const torment = hero('dread-invoke-torment', { hope: 2, hf: { curse } })
    expect(resolveDreadWitness([torment], [torment], torment.id, { kind: 'defeat', eventId: 'defeat', targetId: 'enemy', confirmed: true, near: true }, combat(enemy({ defeated: true }))).pcs?.[0].hope).toBe(3)
    const active = activate('dread-dread-avatar', { hope: 2 }), avatar = { ...active, hf: { ...active.hf, curse } }
    expect(resolveDreadWitness([avatar], [avatar], avatar.id, { kind: 'spotlight', eventId: 'spotlight', targetId: 'enemy', confirmed: true, near: true }, combat(), 1).pcs?.[0].hope).toBe(3)
  })
})

it('un vecchio flag di Lupo su un Fantasma non scatena Furia quando si paga Stress', () => {
  const p = hero('dread-liminal-veil', { stressMarked: 5, hf: { transformation: 'ghost', wolfForm: true } }), rng = vi.fn(() => 0)
  const result = activateDreadState([p], [p], p.id, 'dread-liminal-veil', { confirmed: true, fear: 3 }, undefined, rng)
  expect(result.pcs?.[0].stressMarked).toBe(6); expect(result.pcs?.[0].hf).toEqual(p.hf); expect(rng).not.toHaveBeenCalled()
})

describe('Velo Liminale: attivazione, attacco retroattivo e scadenze distinte', () => {
  it('paga uno Stress e una sola iniziativa per riposo, assegnando la Paura attuale senza premi', () => {
    const p = hero(), original = structuredClone(p), rng = vi.fn(() => 0)
    const result = activateDreadState([p], [p], 'p', 'dread-liminal-veil', { fear: 4, confirmed: true }, undefined, rng), next = result.pcs![0]
    expect(next).toMatchObject({ stressMarked: 1, hope: 6 }); expect(dreadStateTokens(next, 'dread-liminal-veil')).toBe(4)
    expect(dreadStateActive(next, 'dread-liminal-veil')).toBe(true); expect(dreadStateProblem(next)).toBeNull()
    expect(activateDreadState([next], [next], 'p', 'dread-liminal-veil', { fear: 12, confirmed: true }).problem).toContain('speso')
    expect(p).toEqual(original); expect(rng).not.toHaveBeenCalled()
  })
  it('riduce un attacco già tirato una volta sola, senza rilanciarlo o spendere più gettoni', () => {
    const p = activate('dread-liminal-veil'), request = { eventId: 'attack', tokens: 3, confirmed: true }
    const result = reduceLiminalAttack([p], [p], 'p', request), next = result.pcs![0]
    expect(result.penalty).toBe(3); expect(dreadStateTokens(next, 'dread-liminal-veil')).toBe(1)
    expect(reduceLiminalAttack([next], [next], 'p', { ...request, tokens: 1 }).problem).toBeTruthy()
    expect(reduceLiminalAttack([next], [next], 'p', { ...request, eventId: 'other', tokens: 2 }).problem).toBeTruthy()
  })
  it('fine scena svuota senza ricaricare l’uso; il riposo ricarica l’uso senza ricreare gettoni', () => {
    const p = activate('dread-liminal-veil'), ended = dreadStateEvent(p, 'scene')
    expect(dreadStateTokens(ended, 'dread-liminal-veil')).toBe(0); expect(dreadStateActive(ended, 'dread-liminal-veil')).toBe(false)
    expect(activateDreadState([ended], [ended], 'p', 'dread-liminal-veil', { fear: 4, confirmed: true }).problem).toContain('speso')
    const rested = applyPcEvent(ended, 'shortRest')
    expect(dreadStateTokens(rested, 'dread-liminal-veil')).toBe(0)
    expect(activateDreadState([rested], [rested], 'p', 'dread-liminal-veil', { fear: 0, confirmed: true }).pcs).toBeDefined()
  })
})

describe('Foschia Spettrale: fonti indipendenti e durata del destinatario', () => {
  it('paga due Speranze, include il creatore e soltanto gli alleati scelti, preservando gli assenti', () => {
    const p = hero('dread-spectral-mist'), ally = hero('dread-spectral-mist', { id: 'ally' }), outside = hero('dread-spectral-mist', { id: 'outside' }), pcs = [p, ally, outside]
    const result = activateDreadState(pcs, [p, ally], 'p', 'dread-spectral-mist', { fear: 0, confirmed: true, targetIds: ['ally'] }), next = result.pcs!
    expect(next[0].hope).toBe(4); expect(next.slice(0, 2).every(dreadPhysicalImmune)).toBe(true); expect(next[2]).toBe(outside)
    expect(activateDreadState(pcs, [p, ally], 'p', 'dread-spectral-mist', { fear: 0, confirmed: true, targetIds: ['outside'] }).pcs).toBeUndefined()
    expect(activateDreadState(pcs, pcs, 'p', 'dread-spectral-mist', { fear: 0, confirmed: true, targetIds: 'ally' as never }).pcs).toBeUndefined()
  })
  it('l’azione di un alleato termina soltanto la sua incorporeità; l’attraversamento si conferma separatamente', () => {
    const p = hero('dread-spectral-mist'), ally = { ...p, id: 'ally' }, next = activateDreadState([p, ally], [p, ally], 'p', 'dread-spectral-mist', { fear: 0, confirmed: true, targetIds: ['ally'] }).pcs!
    expect(dreadPhysicalImmune(dreadStateEvent(next[1], 'action'))).toBe(false); expect(dreadPhysicalImmune(next[0])).toBe(true)
    expect(endDreadState(next, 'p', 'dread-spectral-mist', 'ally').pcs?.map(dreadPhysicalImmune)).toEqual([true, false])
    expect(dreadPhysicalImmune(dreadStateEvent(next[0], 'scene'))).toBe(false)
  })
  it('un nuovo lancio sostituisce soltanto la propria fonte e non elimina quella di un altro creatore', () => {
    const p = hero('dread-spectral-mist'), q = { ...p, id: 'q' }, one = activateDreadState([p, q], [p, q], 'p', 'dread-spectral-mist', { fear: 0, confirmed: true, targetIds: ['q'] }).pcs!
    const two = activateDreadState(one, one, 'q', 'dread-spectral-mist', { fear: 0, confirmed: true, targetIds: ['p'] }).pcs!
    const ended = endDreadState(two, 'p', 'dread-spectral-mist').pcs!
    expect(ended.every(dreadPhysicalImmune)).toBe(true)
  })
})

describe('Padronanza del Terrore: requisito e scelta prima dei premi', () => {
  it('conta quattro carte Terrore in dotazione anche quando i loro automatismi non sono attivi', () => {
    const p = mastery(); p.domainCards[1] = { ...p.domainCards[1], mechanic: undefined }
    expect(dreadMasteryAvailable(p)).toBe(true)
    expect(dreadMasteryAvailable({ ...p, domainCards: p.domainCards.slice(0, 3) })).toBe(false)
    expect(dreadMasteryAvailable({ ...p, domainCards: p.domainCards.map((d, i) => i === 3 ? { ...d, permanentVault: true } : d) })).toBe(false)
  })
  it('il bonus usa la Paura corrente e consuma una sola volta per riposo, senza creare Speranza', () => {
    const p = mastery(), prepared = prepareDreadAction([p], [p], 'p', 'roll', 7, true)
    expect(prepared.modifier).toBe(7); expect(prepared.pcs?.[0].hope).toBe(6)
    const next = prepared.pcs![0]
    expect(prepareDreadAction([next], [next], 'p', 'next', 3, true).problem).toBeTruthy()
    const rested = applyPcEvent(next, 'shortRest')
    expect(prepareDreadAction([rested], [rested], 'p', 'next', 3, true).modifier).toBe(3)
  })
  it('il successo con Paura paga 2 Stress e impedisce la sola Paura pertinente, una volta per evento', () => {
    const p = mastery(), context = { eventId: 'roll', success: true, withHope: false, confirmed: true }, out = suppressDreadFear([p], [p], 'p', context), next = out.pcs![0]
    expect(out.fearDelta).toBe(-1); expect(next).toMatchObject({ hope: 6, stressMarked: 2 })
    expect(suppressDreadFear([next], [next], 'p', context).pcs).toBeUndefined()
    for (const patch of [{ success: false }, { withHope: true }, { confirmed: false }]) expect(suppressDreadFear([p], [p], 'p', { ...context, ...patch }).pcs).toBeUndefined()
  })
})

describe('Armata delle Tenebre: successo, riserva condivisa e ogni riposo', () => {
  it('il successo DC14 già risolto assegna otto gettoni e spende soltanto l’uso lungo', () => {
    const p = hero('dread-dark-army'), invalid = activateDreadState([p], [p], 'p', 'dread-dark-army', { fear: 4, confirmed: true, total: 13, eventId: 'cast' })
    expect(invalid.pcs).toBeUndefined()
    const next = activate('dread-dark-army')
    expect(next).toMatchObject({ hope: 6, stressMarked: 0 }); expect(dreadStateTokens(next, 'dread-dark-army')).toBe(8)
    expect(activateDreadState([next], [next], 'p', 'dread-dark-army', { fear: 4, confirmed: true, total: 20, eventId: 'next' }).pcs).toBeUndefined()
  })
  it('attacco e difesa spendono dalla stessa riserva; dadi fisici invalidi bloccano ogni RNG e spesa', () => {
    const p = activate('dread-dark-army'), rng = vi.fn(() => 0), request = { eventId: 'damage', count: 2, mode: 'attack' as const, confirmed: true, near: true, dice: [3, 8] }
    const one = spendDreadArmy([p], [p], 'p', request, rng), next = one.pcs![0]
    expect(one.amount).toBe(11); expect(dreadStateTokens(next, 'dread-dark-army')).toBe(6)
    expect(spendDreadArmy([next], [next], 'p', request).pcs).toBeUndefined()
    expect(spendDreadArmy([next], [next], 'p', { ...request, mode: 'defense', count: 1, dice: [4] }).amount).toBe(4)
    for (const dice of [[0, 8], [9, 1], [1], Array(2)]) expect(spendDreadArmy([p], [p], 'p', { ...request, dice }, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    expect(spendDreadArmy([p], [p], 'p', { ...request, near: false }).pcs).toBeUndefined()
  })
  it.each(['shortRest', 'longRest'] as const)('%s elimina gettoni; soltanto lungo ricarica la creazione', (event) => {
    const p = activate('dread-dark-army'), rested = dreadStateEvent(applyPcEvent(p, event), event)
    expect(dreadStateTokens(rested, 'dread-dark-army')).toBe(0); expect(dreadStateActive(rested, 'dread-dark-army')).toBe(false)
    const result = activateDreadState([rested], [rested], 'p', 'dread-dark-army', { fear: 4, confirmed: true, total: 14, eventId: 'other' })
    expect(!!result.pcs).toBe(event === 'longRest')
  })
})

describe('Avatar, Assaporare e Invocare: inneschi reali senza premi duplicati', () => {
  it('Avatar paga prima di ciascuna azione, non ripaga lo stesso evento e termina se manca Speranza', () => {
    let p = activate('dread-dread-avatar', { hope: 2 })
    p = prepareDreadAction([p], [p], 'p', 'one', 3, false).pcs![0]
    expect(p.hope).toBe(1); expect(prepareDreadAction([p], [p], 'p', 'one', 3, false).pcs?.[0].hope).toBe(1)
    p = prepareDreadAction([p], [p], 'p', 'two', 3, false).pcs![0]; expect(p.hope).toBe(0)
    p = prepareDreadAction([p], [p], 'p', 'three', 3, false).pcs![0]; expect(dreadStateActive(p, 'dread-dread-avatar')).toBe(false)
    expect(dreadDamageContribution(p, enemy(), 4).avatarDice).toBe(0)
  })
  it('dadi Avatar seguono la Paura corrente; Invocare raddoppia soltanto con Stress pieno', () => {
    const p = activate('dread-dread-avatar'); p.domainCards.push(card('dread-invoke-torment'))
    expect(dreadDamageContribution(p, enemy(), 4)).toMatchObject({ avatarDice: 4, tormentMultiplier: 2 })
    expect(dreadDamageContribution(p, enemy({ stressMarked: 3 }), 2)).toMatchObject({ avatarDice: 2, tormentMultiplier: 1 })
    expect(dreadDamageContribution(p, null, 12)).toMatchObject({ avatarDice: 12, tormentMultiplier: 1 })
    expect(dreadDamageContribution(p, hero('dread-liminal-veil', { stressMarked: 6, hpMarked: 0 }), 4).tormentMultiplier).toBe(2)
    expect(dreadDamageContribution(p, hero('dread-liminal-veil', { stressMarked: 0, hpMarked: 6 }), 4).tormentMultiplier).toBe(1)
    expect(dreadDamageContribution(p, enemy(), NaN).problem).toBeTruthy()
  })
  it('Assaporare recupera Stress da danno Grave confermato anche causato da altri; evento unico', () => {
    const p = hero('dread-savor-anguish', { stressMarked: 3 }), context = { kind: 'severe' as const, eventId: 'other-actor-damage', targetId: 'enemy', confirmed: true, near: true }
    const result = resolveDreadWitness([p], [p], 'p', context, combat()), next = result.pcs![0]
    expect(next.stressMarked).toBe(2); expect(next.hope).toBe(6)
    expect(resolveDreadWitness([next], [next], 'p', context, combat()).pcs).toBeUndefined()
    expect(resolveDreadWitness([p], [p], 'p', { ...context, near: false }, combat()).pcs).toBeUndefined()
  })
  it('Invocare premia una sconfitta altrui con Stress pieno, senza accumulare una seconda Speranza', () => {
    const p = hero('dread-invoke-torment', { hope: 2, hf: { transformation: 'werewolf', wolfForm: true } }), context = { kind: 'defeat' as const, eventId: 'ally-kill', targetId: 'enemy', confirmed: true, near: true }, target = enemy({ defeated: true })
    const result = resolveDreadWitness([p], [p], 'p', context, combat(target)), next = result.pcs![0]
    expect(next).toMatchObject({ hope: 3, stressMarked: 0 }); expect(resolveDreadWitness([next], [next], 'p', context, combat(target)).pcs).toBeUndefined()
    expect(resolveDreadWitness([p], [p], 'p', context, combat(enemy({ defeated: true, stressMarked: 3 }))).pcs).toBeUndefined()
  })
  it('Avatar premia soltanto Paura già spesa per il protagonismo Prossimo, senza altre spese o Stress Lupo', () => {
    const p = activate('dread-dread-avatar', { hope: 2, hf: { transformation: 'werewolf', wolfForm: true } }), context = { kind: 'spotlight' as const, eventId: 'spotlight', targetId: 'enemy', confirmed: true, near: true }
    for (const spent of [undefined, 0, -1]) expect(resolveDreadWitness([p], [p], 'p', context, combat(), spent).pcs).toBeUndefined()
    const result = resolveDreadWitness([p], [p], 'p', context, combat(), 1), next = result.pcs![0]
    expect(next).toMatchObject({ hope: 3, stressMarked: 1 }); expect(result.fearDelta).toBeUndefined()
    expect(resolveDreadWitness([next], [next], 'p', context, combat(), 1).pcs).toBeUndefined()
  })
})

describe('Stati Terrore: disponibilità, riserve e ultima casella', () => {
  it('non perde effetti o ricevute al prossimo import quando le collezioni sono già al limite', () => {
    const p = hero(), rng = vi.fn(() => 0)
    p.resources = Array.from({ length: 99 }, (_, i) => ({ id: `manual-${i}`, name: 'Manuale', source: 'GM', current: 1, max: 1, refresh: 'manual' as const }))
    expect(activateDreadState([p], [p], 'p', 'dread-liminal-veil', { fear: 4, confirmed: true }, undefined, rng).pcs).toBeUndefined()
    const army = activate('dread-dark-army')
    army.effects = [...army.effects!, ...Array.from({ length: 98 }, (_, i) => ({ id: `fx-${i}`, name: 'Manuale', source: 'GM', expires: 'manual' as const, conditions: [] }))]
    expect(spendDreadArmy([army], [army], 'p', { eventId: 'damage', count: 1, mode: 'attack', confirmed: true, near: true }, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('la copia conserva i propri stati e ricevute con la nuova identità, senza copiare fonti esterne', () => {
    const p = activate('dread-liminal-veil'), spent = reduceLiminalAttack([p], [p], 'p', { eventId: 'attack', tokens: 1, confirmed: true }).pcs![0]
    const copied = { ...spent, id: 'copy', effects: remapDreadStateEffects(spent, 'copy', new Map([[spent.domainCards[0].id, 'new-card']])) }
    expect(dreadStateActive(copied, 'dread-liminal-veil')).toBe(true)
    expect(reduceLiminalAttack([copied], [copied], 'copy', { eventId: 'attack', tokens: 1, confirmed: true }).pcs).toBeUndefined()
    expect(copied.effects.find((e) => e.cardId)?.cardId).toBe('new-card')
    const external = { ...spent, effects: [{ id: 'dread:states:active:dread-spectral-mist:other', name: 'Foschia', source: 'Carta dominio', expires: 'scene' as const, conditions: [] }] }
    expect(remapDreadStateEffects(external, 'copy', new Map())).toEqual([])
    const clean = { ...p, effects: [], resources: cleanDreadStateResources(p) }
    expect(dreadStateTokens(clean, 'dread-liminal-veil')).toBe(0); expect(clean.resources.find((r) => r.id.includes(':use:'))?.current).toBe(1)
  })
  it.each(['dread-liminal-veil', 'dread-dread-mastery', 'dread-dark-army'] as const)('%s conserva il consumo precedente quando si abilita l’automatismo', (key) => {
    const p = key === 'dread-dread-mastery' ? mastery() : hero(key), adopted = preserveDreadStateUse(p, key, true).pc!
    expect(adopted.resources?.find((r) => r.id.includes(':use:'))?.current).toBe(0)
    if (key === 'dread-dread-mastery') expect(prepareDreadAction([adopted], [adopted], 'p', 'new', 4, true).pcs).toBeUndefined()
    else expect(activateDreadState([adopted], [adopted], 'p', key, { fear: 4, confirmed: true, total: 20, eventId: 'new' }).pcs).toBeUndefined()
    expect(p.resources).toBeUndefined()
  })
  it.each(['dread-liminal-veil', 'dread-spectral-mist', 'dread-dark-army', 'dread-dread-avatar'] as const)('%s non modifica schede o dadi senza tutti i presupposti', (key) => {
    const p = hero(key), rng = vi.fn(() => 0), options = { fear: 4, confirmed: true, eventId: 'cast', total: 14 }
    for (const changed of [{ ...p, dead: true }, { ...p, unconscious: true }, { ...p, hpMarked: p.hpMax }, { ...p, domainCards: [] }]) expect(activateDreadState([changed], [changed], 'p', key, options, undefined, rng).pcs).toBeUndefined()
    expect(activateDreadState([p], [], 'p', key, options, undefined, rng).pcs).toBeUndefined()
    expect(activateDreadState([p, p], [p], 'p', key, options, undefined, rng).pcs).toBeUndefined()
    expect(activateDreadState([p], [p], 'p', key, { ...options, confirmed: false }, undefined, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('risorse duplicate, facce e quantità non finite sono rifiutate', () => {
    const p = activate('dread-liminal-veil'), r = p.resources![0]
    expect(dreadStateProblem({ ...p, resources: [r, r] })).toBeTruthy()
    for (const current of [NaN, Infinity, -1, 1.5, 99]) expect(dreadStateProblem({ ...p, resources: [{ ...r, current }] })).toBeTruthy()
    expect(dreadStateProblem({ ...p, resources: p.resources!.map((r) => r.id.includes(':tokens:') ? { ...r, refresh: 'scene' } : r) })).toBeTruthy()
  })
  it('lo Stress volontario non trabocca; completarlo in Lupo termina la forma e risolve Furia', () => {
    const p = hero('dread-liminal-veil', { stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: true } }), rng = vi.fn(() => 0)
    const result = activateDreadState([p], [p], 'p', 'dread-liminal-veil', { fear: 4, confirmed: true }, emptyCampaign(), rng)
    expect(result.pcs?.[0]).toMatchObject({ stressMarked: 6, hpMarked: 0, hf: { wolfForm: false } }); expect(result.note).toContain('Furia Ululante')
    const full = { ...p, stressMarked: 6 }; expect(activateDreadState([full], [full], 'p', 'dread-liminal-veil', { fear: 4, confirmed: true }).pcs).toBeUndefined()
  })
})
