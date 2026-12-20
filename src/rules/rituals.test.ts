import { describe, expect, it } from 'vitest'
import type { LastRoll, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { abandonRitual, acknowledgeRitualConsequence, budgetRitual, celebrantProblem, createRitual, emptyRituals, forgetKnownRitual, recordRitualPreparation, RITUAL_AREAS, RITUAL_POWERS, ritualDomains, ritualStateProblem, ritualTraitChoices, saveKnownRitual, type KnownRitual, type RitualArea, type RitualDefinition, type RitualPower, type RitualRecord, type RitualsState } from './rituals.ts'

// Personaggi, rituali e riti inventati
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Celebrante inventato', classId: 'wizard', spellcastTrait: 'knowledge', level: 1, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, ...patch })
const known = (patch: Partial<KnownRitual> = {}): KnownRitual => ({ id: 'k', pcId: 'p', name: 'Sigillo inventato', domain: 'Codex', power: 'medium', intent: 'Una stanza non si apre senza spezzare il sigillo', trait: 'knowledge', catalyst: '', origin: 'creation', ...patch })
const state = (): RitualsState => ({ enabled: true, known: [known()], rites: [] })
const definition = (patch: Partial<RitualDefinition> = {}): RitualDefinition => ({ knownId: 'k', leadId: 'p', area: 'individual', intent: 'Sigillare la porta della cripta', targets: 'La porta della cripta', duration: 'Una scena', preparations: '', fearComplication: '', failureA: 'Il sigillo chiude dentro anche i PG', failureB: 'Il sigillo si lega al sangue del celebrante', inConflict: false, threat: '', preparationDC: 13, confirmed: true, ...patch })
const created = (patch: Partial<RitualDefinition> = {}): RitualsState => createRitual(state(), [hero()], definition(patch), 'r', 10).state!
const roll = (patch: Partial<LastRoll> = {}): LastRoll => ({ who: 'Celebrante inventato', total: 15, hope: 8, fear: 2, kind: 'hope', label: 'riuscito', reaction: false, ts: 11, ...patch })
const ready = (): RitualRecord => created().rites[0]
const conflict = (threat = 'Il demone graffia il cerchio') => created({ inConflict: true, threat })

describe('Rituali di Dominio: Domini, tratti e rituali conosciuti', () => {
  it('parte disattivato e non muta rituali o riti quando il modulo è spento', () => {
    expect(emptyRituals()).toEqual({ enabled: false, known: [], rites: [] })
    const off = { ...created(), enabled: false }, before = structuredClone(off)
    expect(saveKnownRitual(off, [hero()], known({ id: 'k2' })).state).toBeUndefined()
    expect(createRitual(off, [hero()], definition(), 'second', 20).state).toBeUndefined()
    expect(recordRitualPreparation(off, [hero()], 'r', roll(), true).state).toBeUndefined()
    expect(abandonRitual(off, 'r').state).toBeUndefined()
    expect(forgetKnownRitual(off, 'k').state).toBeUndefined()
    expect(off).toEqual(before)
    expect(ritualStateProblem(off)).toBeNull()
  })

  it('i Domini sono quelli della classe più quello della multiclasse; tutte le classi possono celebrare', () => {
    expect(ritualDomains(hero())).toEqual(['Codex', 'Splendor'])
    expect(ritualDomains(hero({ classId: 'warrior', spellcastTrait: '' }))).toEqual(['Blade', 'Bone'])
    expect(ritualDomains(hero({ multiclassDomain: 'Grace' }))).toEqual(['Codex', 'Splendor', 'Grace'])
    expect(ritualDomains(hero({ classId: 'witch' }))).toEqual(['Sage', 'Dread'])
  })

  it('chi ha un Tratto da Incantatore lo usa sempre; gli altri scelgono fra i tratti della tradizione', () => {
    expect(ritualTraitChoices(hero(), 'Codex')).toEqual(['knowledge'])
    expect(ritualTraitChoices(hero({ multiclass: { classId: 'bard', subclass: 'Oratore', spellcastTrait: 'presence', originalSpellcastTrait: 'knowledge' } }), 'Codex')).toEqual(['knowledge', 'presence'])
    const warrior = hero({ classId: 'warrior', spellcastTrait: '' })
    expect(ritualTraitChoices(warrior, 'Blade')).toEqual(['strength', 'presence'])
    expect(ritualTraitChoices(warrior, 'Bone')).toEqual(['instinct', 'agility'])
    expect(ritualTraitChoices(warrior, 'Dread')).toHaveLength(6)
    // Caso K: il Guerriero celebra «Lama che Ricorda» con Forza o Presenza
    expect(celebrantProblem(warrior, known({ domain: 'Blade', power: 'minor', trait: 'strength' }))).toBeNull()
    expect(celebrantProblem(warrior, known({ domain: 'Blade', trait: 'knowledge' }))).toContain('tradizione')
    expect(celebrantProblem(hero(), known({ trait: 'instinct' }))).toContain('Tratto da Incantatore')
  })

  it('un rituale di un altro Dominio si studia ma non si celebra (Caso L); alla creazione è Minore o Medio', () => {
    const bard = hero({ classId: 'bard', spellcastTrait: 'presence' })
    const foreign = known({ domain: 'Splendor', trait: 'presence', origin: 'discovery' })
    const saved = saveKnownRitual(state(), [bard], { ...foreign, id: 'k2' })
    expect(saved.problem).toBeUndefined()
    expect(celebrantProblem(bard, foreign)).toContain('non ha il Dominio')
    expect(saveKnownRitual(state(), [hero()], known({ id: 'k3', power: 'major' })).problem).toContain('Minore o Medio')
    expect(saveKnownRitual(state(), [hero()], known({ id: 'k3', power: 'major', origin: 'insight' })).problem).toBeUndefined()
    expect(saveKnownRitual(state(), [hero()], known({ id: 'k3', trait: 'agility' })).problem).toContain('Tratto da Incantatore')
    expect(saveKnownRitual(state(), [hero(), hero()], known({ id: 'k3' })).problem).toContain('un solo PG')
  })

  it('salvare aggiorna o aggiunge senza riferimenti mutabili; dimenticare è bloccato da un rito in corso', () => {
    const s = state(), entry = known({ id: 'k2', name: '  Luce inventata  ', power: 'minor' }), next = saveKnownRitual(s, [hero()], entry).state!
    expect(next.known.map((k) => k.name)).toEqual(['Sigillo inventato', 'Luce inventata'])
    entry.intent = 'cambiato'; expect(next.known[1].intent).toBe(known().intent)
    expect(saveKnownRitual(next, [hero(), hero({ id: 'q' })], { ...next.known[1], pcId: 'q' }).problem).toContain('non passa')
    const busy = created({ inConflict: true })
    expect(forgetKnownRitual(busy, 'k').problem).toContain('in corso')
    expect(saveKnownRitual(busy, [hero()], known({ power: 'minor' })).problem).toContain('restano fissi')
    expect(saveKnownRitual(busy, [hero()], known({ intent: 'Nuova formulazione inventata' })).state?.known[0].intent).toBe('Nuova formulazione inventata')
    const free = abandonRitual(busy, 'r').state!
    expect(forgetKnownRitual(free, 'k').state?.known).toEqual([])
    expect(forgetKnownRitual(free, 'k').state?.rites).toHaveLength(1)
  })

  it('rifiuta dati importati malformati senza abilitarli o lanciare eccezioni', () => {
    const r = ready()
    for (const bad of [null, [], {}, { enabled: 'no', known: [], rites: [] }, { enabled: true, known: null, rites: [] }, { enabled: true, training: [], rites: [] }, { ...state(), known: [known(), known()] }, { ...state(), known: [known({ power: 'extreme' })] }, { ...state(), rites: [r, r] }, { ...state(), rites: [{ ...r, progress: 3 }] }, { ...state(), rites: [{ ...r, status: 'rolled' }] }, { ...state(), rites: [{ ...r, domain: 'Lyrium' }] }, { ...state(), rites: [{ ...r, failureB: '' }] }]) {
      expect(() => ritualStateProblem(bad)).not.toThrow()
      expect(ritualStateProblem(bad)).toBeTruthy()
    }
    expect(ritualStateProblem({ ...state(), known: new Array(1) })).toBeTruthy()
  })
})

describe('Rituali di Dominio: Peso, limite di canalizzazione e Stress', () => {
  // tabelle del §5: Peso / Stress, senza e con catalizzatore
  const plain: Record<RitualPower, [number, number][]> = { minor: [[2, 1], [4, 1], [6, 2], [8, 2]], medium: [[3, 1], [6, 2], [9, 3], [12, 3]], major: [[4, 1], [8, 2], [12, 3], [16, 4]], extreme: [[5, 2], [10, 3], [15, 4], [20, 5]] }
  const halved: Record<RitualPower, [number, number][]> = { minor: [[1, 1], [2, 1], [3, 1], [4, 1]], medium: [[2, 1], [3, 1], [5, 2], [6, 2]], major: [[2, 1], [4, 1], [6, 2], [8, 2]], extreme: [[3, 1], [5, 2], [8, 2], [10, 3]] }
  it('riproduce le 32 combinazioni delle tabelle dei costi; Difficoltà e Conto dipendono solo dalla Potenza', () => {
    for (const power of Object.keys(RITUAL_POWERS) as RitualPower[]) (Object.keys(RITUAL_AREAS) as RitualArea[]).forEach((area, i) => {
      const a = budgetRitual({ level: 10 }, { power, area }, false, 0, 20).plan!, b = budgetRitual({ level: 10 }, { power, area }, true, 0, 20).plan!
      expect([a.weight, a.stress]).toEqual(plain[power][i]); expect([b.weight, b.stress]).toEqual(halved[power][i])
      expect([a.difficulty, a.steps]).toEqual([b.difficulty, b.steps])
      expect(a.difficulty).toBe({ minor: 11, medium: 14, major: 17, extreme: 20 }[power])
      expect(a.steps).toBe({ minor: 4, medium: 6, major: 6, extreme: 8 }[power])
    })
  })

  it.each([[1, 6], [2, 8], [4, 8], [5, 10], [7, 10], [8, 12], [10, 12]])('livello %i: limite %i, +1 per co-celebrante fino a +2', (level, limit) => {
    expect(budgetRitual({ level }, { power: 'minor', area: 'individual' }, false).plan?.limit).toBe(limit)
    expect(budgetRitual({ level }, { power: 'minor', area: 'individual' }, false, 1).plan?.limit).toBe(limit + 1)
    expect(budgetRitual({ level }, { power: 'minor', area: 'individual' }, false, 5).plan?.limit).toBe(limit + 2)
  })

  it('esempi della regola: Purificare la Fonte, Muro contro la Valanga e i tre PG di livello 1 (Caso A)', () => {
    const fountain = { power: 'medium', area: 'large' } as const
    expect(budgetRitual({ level: 5 }, fountain, false).plan?.weight).toBe(9)
    expect(budgetRitual({ level: 3 }, fountain, false).problem).toContain('oltre il limite di canalizzazione 8 (8 del Rango 2)')
    expect(budgetRitual({ level: 3 }, fountain, false, 1).plan?.limit).toBe(9)
    expect(budgetRitual({ level: 1 }, fountain, true).plan).toMatchObject({ weight: 5, stress: 2 })
    const wall = { power: 'extreme', area: 'huge' } as const
    expect(budgetRitual({ level: 10 }, wall, false).problem).toBeTruthy()
    expect(budgetRitual({ level: 5 }, wall, true).plan).toMatchObject({ weight: 10, stress: 3, difficulty: 20 })
    expect(budgetRitual({ level: 3 }, wall, true, 2).plan?.limit).toBe(10)
    expect(budgetRitual({ level: 1 }, wall, true, 2).problem).toContain('Ancoraggio')
    // l'Ancoraggio supera solo il limite: Peso, Stress e Difficoltà restano
    expect(budgetRitual({ level: 1 }, wall, false, 0, 20).plan).toMatchObject({ weight: 20, stress: 5, difficulty: 20 })
  })

  it('segnala il catalizzatore inutile e rifiuta livelli, aree o Ancoraggi non validi', () => {
    expect(budgetRitual({ level: 1 }, { power: 'minor', area: 'individual' }, true).plan?.catalystUseful).toBe(false)
    expect(budgetRitual({ level: 1 }, { power: 'major', area: 'small' }, true).plan?.catalystUseful).toBe(true)
    expect(budgetRitual({ level: 1 }, { power: 'medium', area: 'large' }, true).plan?.catalystUseful).toBe(true)
    for (const [level, area, anchor] of [[0, 'small', undefined], [11, 'small', undefined], [1, 'enorme', undefined], [1, 'small', 0]] as const) expect(budgetRitual({ level }, { power: 'minor', area: area as RitualArea }, false, 0, anchor).problem).toBeTruthy()
  })
})

describe('Rituali di Dominio: rito, preparazione e conseguenze', () => {
  it('serve un rituale conosciuto dal celebrante; nome, Dominio e Potenza vengono dal rituale', () => {
    expect(ready()).toMatchObject({ name: 'Sigillo inventato', domain: 'Codex', power: 'medium', status: 'ready', progress: 0, consequences: null })
    expect(createRitual(state(), [hero()], definition({ knownId: 'missing' }), 'r', 10).problem).toContain('conoscere')
    expect(createRitual(state(), [hero({ id: 'q' })], definition({ leadId: 'q' }), 'r', 10).problem).toContain('conoscere')
    expect(createRitual(state(), [hero()], definition({ confirmed: false }), 'r', 10).problem).toBeTruthy()
    expect(createRitual(state(), [hero()], definition({ failureB: ' ' }), 'r', 10).problem).toContain('catastrofi')
    expect(createRitual(state(), [hero({ unconscious: true })], definition(), 'r', 10).problem).toContain('disponibile')
    const foreign = { ...state(), known: [known({ domain: 'Grace', trait: 'knowledge', origin: 'discovery' })] }
    expect(createRitual(foreign, [hero()], definition(), 'r', 10).problem).toContain('non ha il Dominio')
  })

  it('in conflitto: Conto di progresso della Potenza; la minaccia facoltativa apre il Conto di conseguenze', () => {
    expect(created({ inConflict: true }).rites[0]).toMatchObject({ status: 'preparing', progress: 6, consequences: null })
    expect(conflict().rites[0]).toMatchObject({ progress: 6, consequences: 6 })
  })

  it.each([['crit', 15, 3, 0], ['hope', 15, 2, 0], ['fear', 15, 1, 1], ['hope', 12, 0, 2], ['fear', 12, 0, 3]] as const)('Conti dinamici: tiro %s %i, progresso −%i e conseguenze −%i', (kind, total, progress, consequence) => {
    const s = conflict(), next = recordRitualPreparation(s, [hero()], 'r', roll({ kind, total, ...(kind === 'crit' ? { hope: 5, fear: 5 } : kind === 'fear' ? { hope: 2, fear: 9 } : {}) }), true)
    expect(next.state?.rites[0]).toMatchObject({ progress: 6 - progress, consequences: 6 - consequence, preparationReceipts: [11] })
  })

  it('a progresso completo il rito non si attiva da solo; i due Conti a 0 insieme fanno accadere entrambi (Caso G)', () => {
    let s = conflict()
    for (const ts of [11, 12]) s = recordRitualPreparation(s, [hero()], 'r', roll({ kind: 'crit', hope: 6, fear: 6, ts }), true).state!
    expect(s.rites[0]).toMatchObject({ status: 'ready', progress: 0 })
    let both: RitualsState = { ...conflict(), rites: [{ ...conflict().rites[0], progress: 1, consequences: 1 }] }
    both = recordRitualPreparation(both, [hero()], 'r', roll({ kind: 'fear', total: 15, hope: 2, fear: 9 }), true).state!
    expect(both.rites[0]).toMatchObject({ status: 'ready', progress: 0, consequences: 0, consequencePending: true })
  })

  it('esige un nuovo tiro azione pertinente, successivo al rito e di un partecipante riconoscibile', () => {
    const s = conflict()
    expect(recordRitualPreparation(s, [hero()], 'r', roll(), false).problem).toBeTruthy()
    expect(recordRitualPreparation(s, [hero()], 'r', roll({ reaction: true }), true).problem).toBeTruthy()
    expect(recordRitualPreparation(s, [hero()], 'r', roll({ ts: 5 }), true).problem).toBeTruthy()
    expect(recordRitualPreparation(s, [hero()], 'r', roll({ who: 'Sconosciuto' }), true).problem).toBeTruthy()
    const once = recordRitualPreparation(s, [hero()], 'r', roll(), true).state!
    expect(recordRitualPreparation(once, [hero()], 'r', roll(), true).problem).toContain('già contato')
    expect(recordRitualPreparation(s, [hero()], 'r', roll({ total: 14 }), true, 15).state?.rites[0].progress).toBe(6)
  })

  it('l’evento delle conseguenze non cancella il progresso; il Conto può ripartire o il rito diventa impossibile', () => {
    const s = { ...conflict(), rites: [{ ...conflict().rites[0], progress: 3, consequences: 0, consequencePending: true }] }
    expect(recordRitualPreparation(s, [hero()], 'r', roll(), true).problem).toContain('evento')
    expect(acknowledgeRitualConsequence(s, 'r', true, 'Il pavimento cede').state?.rites[0]).toMatchObject({ progress: 3, consequences: 6, threat: 'Il pavimento cede', consequencePending: false, status: 'preparing' })
    expect(acknowledgeRitualConsequence(s, 'r', true).state?.rites[0]).toMatchObject({ progress: 3, consequences: 0, consequencePending: false })
    expect(acknowledgeRitualConsequence(s, 'r', false).state?.rites[0].status).toBe('abandoned')
    expect(acknowledgeRitualConsequence(s, 'r', false, 'Altro').problem).toBeTruthy()
  })

  it('abbandona solo prima del pagamento; un nuovo tentativo richiede un fallimento e un cambiamento concreto', () => {
    expect(abandonRitual(conflict(), 'r').state?.rites[0].status).toBe('abandoned')
    const rolled = { ...state(), rites: [{ ...ready(), status: 'rolled' as const }] }
    expect(abandonRitual(rolled, 'r').problem).toBeTruthy()
    const failed: RitualsState = { ...state(), rites: [{ ...ready(), status: 'resolved', resolution: { outcome: 'failureFear', text: 'catastrofe A', failureChoice: 'a', manualOrdinary: false } }] }
    expect(ritualStateProblem(failed)).toBeNull()
    expect(createRitual(failed, [hero()], definition({ retryOf: 'r', newApproach: '' }), 'r2', 20).problem).toContain('cambiamento')
    expect(createRitual(failed, [hero()], definition({ retryOf: 'r', newApproach: 'Un catalizzatore trovato nella torre' }), 'r2', 20).state?.rites[1].retryOf).toBe('r')
    const succeeded = { ...failed, rites: [{ ...failed.rites[0], resolution: { outcome: 'successHope' as const, text: 'ok', manualOrdinary: false } }] }
    expect(createRitual(succeeded, [hero()], definition({ retryOf: 'r', newApproach: 'Altro' }), 'r2', 20).problem).toBeTruthy()
  })

  it('identificatori come constructor e __proto__ sono dati ordinari', () => {
    const s = { ...state(), known: [known({ id: '__proto__' })] }
    expect(ritualStateProblem(s)).toBeNull()
    expect(createRitual(s, [hero()], definition({ knownId: '__proto__' }), 'constructor', 10).state?.rites[0].id).toBe('constructor')
    expect(budgetRitual({ level: 1 }, { power: 'constructor' as RitualPower, area: 'individual' }, false).problem).toBeTruthy()
  })
})
