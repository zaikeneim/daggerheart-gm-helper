import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat } from '../types.ts'
import { resolveEnemyDamage } from './enemyDamage.ts'

const combat = (type: 'Standard' | 'Minion' | 'Horde' = 'Standard'): Combat => ({ id: 'c', name: 'Scontro sintetico', environment: null, startedAt: 0, adversaries: [{ id: 'a', label: 'Nemico sintetico', template: { ...blankAdversary(), type, hp: 5, major: 5, severe: 10, minionThreshold: 5 }, hpMarked: 0, stressMarked: 0, defeated: false, acted: false, notes: '', conditions: [], tokens: 0 }] })
const request = { eventId: 'attack-1', targetId: 'a', amount: 10, resistance: 'none' as const, source: 'melee' as const }

describe('danno nemico condiviso fra scheda e console', () => {
  it('preview pura, soglie correnti, applicazione singola e ricevuta conservata al reload', () => {
    const before = combat(), pcs = [newPc()]
    const preview = resolveEnemyDamage(pcs, before, request)
    expect(preview.hp).toBe(3)
    expect(before.adversaries[0].hpMarked).toBe(0)
    expect(before.resolvedEventIds).toBeUndefined()
    const reloaded: Combat = JSON.parse(JSON.stringify(preview.combat))
    expect(resolveEnemyDamage(pcs, reloaded, request).problem).toContain('già applicato')
    expect(resolveEnemyDamage(pcs, reloaded, { ...request, eventId: 'attack-2' }).hpMarked).toBe(5)
  })

  it.each([-1, 1.5, NaN, Infinity])('rifiuta importo %s senza modifiche', (amount) => {
    const before = combat()
    expect(resolveEnemyDamage([], before, { ...request, amount }).problem).toBeTruthy()
    expect(before.adversaries[0].hpMarked).toBe(0)
  })

  it('bersaglio mancante o sconfitto, immunità, resistenza e gregari', () => {
    expect(resolveEnemyDamage([], combat(), { ...request, targetId: 'missing' }).problem).toBeTruthy()
    const dead = combat(); dead.adversaries[0].defeated = true
    expect(resolveEnemyDamage([], dead, request).problem).toBeTruthy()
    expect(resolveEnemyDamage([], combat(), { ...request, resistance: 'resistant' }).hp).toBe(2)
    const immune = resolveEnemyDamage([], combat('Minion'), { ...request, resistance: 'immune' })
    expect(immune.hp).toBe(0)
    expect(immune.combat?.adversaries[0].defeated).toBe(false)
    expect(resolveEnemyDamage([], combat('Minion'), request).extraMinions).toBeGreaterThan(0)
  })

  it('non espelle vecchie ricevute quando il registro supera 200 eventi', () => {
    const before = combat()
    before.resolvedEventIds = ['damage:attack-1:a', ...Array.from({ length: 210 }, (_, i) => `synthetic:${i}`)]
    expect(resolveEnemyDamage([], before, request).problem).toContain('già applicato')
  })
})
