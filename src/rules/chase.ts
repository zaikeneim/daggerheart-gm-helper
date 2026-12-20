import type { Countdown } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export interface ChaseDraft { name: string; progress: number; consequence: number; headstart: number; advantage: 'party' | 'threat'; success: string; setback: string }
export const newChaseDraft = (): ChaseDraft => ({ name: t('Inseguimento'), progress: 6, consequence: 6, headstart: 0, advantage: 'party', success: t('Il gruppo si mette al sicuro.'), setback: t('La minaccia raggiunge il gruppo.') })
export type ChaseOutcome = 'running' | 'paused' | 'progress' | 'consequence' | 'both' | 'invalid'
export function chaseStatus(root: Countdown, countdowns: Countdown[]): { outcome: ChaseOutcome; problem?: string; other?: Countdown } {
  const chase = root.chase, other = countdowns.find((c) => c.id === chase?.consequenceId)
  if (!chase || typeof chase.name !== 'string' || !chase.name.trim() || !other || root.id === other.id || other.chaseOwnerId !== root.id || other.chase || root.chaseOwnerId) return { outcome: 'invalid', problem: t('Collegamento incompleto o non valido: controlla i due conti. Nessun conto viene ricreato automaticamente.') }
  if (root.kind !== 'progress' || other.kind !== 'consequence' || [root, other].some((c) => c.mode !== 'standard' || c.longTerm || !Number.isSafeInteger(c.start) || c.start < 1 || !Number.isSafeInteger(c.current) || c.current < 0 || c.current > c.start)) return { outcome: 'invalid', other, problem: t('Servono due conti standard, Progresso e Conseguenza, non a lungo termine e con valori validi. Correggili dalla pagina dei conti.') }
  if (chase.resolution) {
    if (!['progress', 'consequence', 'both'].includes(chase.resolution)) return { outcome: 'invalid', other, problem: t('Conclusione registrata non valida.') }
    return { outcome: chase.resolution, other }
  }
  return { other, outcome: root.current === 0 && other.current === 0 ? 'both' : root.current === 0 ? 'progress' : other.current === 0 ? 'consequence' : root.paused || other.paused ? 'paused' : 'running' }
}
export function createChase(countdowns: Countdown[], draft: ChaseDraft, ids: { progress: string; consequence: string }): { countdowns?: Countdown[]; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (!draft.name.trim() || !draft.success.trim() || !draft.setback.trim()) return fail(t('Scrivi nome e due condizioni di conclusione.'))
  if (![draft.progress, draft.consequence].every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 100)) return fail(t('Per questo preset scegli valori iniziali interi da 1 a 100 (limite tecnico del modello).'))
  if (!['party', 'threat'].includes(draft.advantage) || !Number.isSafeInteger(draft.headstart) || draft.headstart < 0 || draft.headstart >= (draft.advantage === 'party' ? draft.progress : draft.consequence)) return fail(t('Il vantaggio iniziale deve lasciare almeno una tacca sul conto scelto.'))
  if (!ids.progress || !ids.consequence || ids.progress === ids.consequence || countdowns.some((c) => c.id === ids.progress || c.id === ids.consequence)) return fail(t('Identificatori dei conti già presenti o non validi.'))
  const common = { mode: 'standard' as const, longTerm: false, paused: false, beats: {}, triggeredTimes: 0 }
  const root: Countdown = { ...common, id: ids.progress, name: t('{trim} · Progresso', { trim: draft.name.trim() }), start: draft.progress, current: draft.progress - (draft.advantage === 'party' ? draft.headstart : 0), kind: 'progress', trigger: draft.success.trim(), chase: { name: draft.name.trim(), consequenceId: ids.consequence } }
  const other: Countdown = { ...common, id: ids.consequence, name: t('{trim} · Conseguenza', { trim: draft.name.trim() }), start: draft.consequence, current: draft.consequence - (draft.advantage === 'threat' ? draft.headstart : 0), kind: 'consequence', trigger: draft.setback.trim(), chaseOwnerId: root.id }
  return { countdowns: [...countdowns, root, other] }
}
export type ChaseAction = 'pause' | 'resume' | 'resolve' | 'restart' | 'unlink'
/** Una sola sostituzione della coppia: i due conti e il collegamento entrano insieme in Annulla. */
export function changeChase(countdowns: Countdown[], rootId: string, action: ChaseAction): { countdowns?: Countdown[]; problem?: string } {
  const root = countdowns.find((c) => c.id === rootId)
  if (!root?.chase) return { problem: t('Inseguimento non più presente.') }
  const status = chaseStatus(root, countdowns), other = countdowns.find((c) => c.id === root.chase!.consequenceId)
  if (action === 'unlink') return { countdowns: countdowns.map((c) => { if (c.id === root.id) { const { chase: _chase, ...rest } = c; return { ...rest, paused: true } } if (c.id === other?.id && c.chaseOwnerId === root.id) { const { chaseOwnerId: _owner, ...rest } = c; return { ...rest, paused: true } } return c }) }
  if (status.outcome === 'invalid' || !other) return { problem: status.problem }
  if (root.chase.resolution && action !== 'restart') return { problem: t('Inseguimento già concluso: ricomincia esplicitamente, senza ricaricare i conti per errore.') }
  if (action === 'resolve' && !['progress', 'consequence', 'both'].includes(status.outcome)) return { problem: t('Nessuna condizione di conclusione raggiunta.') }
  if (!['pause', 'resume', 'resolve', 'restart'].includes(action)) return { problem: t('Operazione non valida.') }
  return { countdowns: countdowns.map((c) => {
    if (c.id !== root.id && c.id !== other.id) return c
    if (action === 'restart') { const next = { ...c, current: c.start, paused: false }; if (c.id === root.id) next.chase = { name: root.chase!.name, consequenceId: other.id }; return next }
    return { ...c, paused: action !== 'resume', ...(action === 'resolve' && c.id === root.id ? { chase: { ...root.chase!, resolution: status.outcome as NonNullable<Countdown['chase']>['resolution'] } } : {}) }
  }) }
}
