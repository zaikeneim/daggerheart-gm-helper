/**
 * Statistiche della sessione dal diario: tiri con Speranza e con Paura, critici, Paura guadagnata e
 * spesa, scontri, avversari sconfitti, riposi e tiri d'azione per PG (chi ha avuto pochi riflettori).
 * Le voci nuove portano i dati in `entry.data`; per quelle scritte prima si leggono dal testo.
 */
import type { LogData, LogEntry, PC, SessionStats } from '../types.ts'

const ROLL_RE = /^(.+?): tiro( di reazione)?\b.*\(Speranza (\d+), Paura (\d+)\)$/
const FEAR_RE = /^Paura ([+-−]?\d+) →/
const DEFEATED_RE = /^Fine scontro: .*\((\d+)\/\d+ avversari sconfitti\)$/

/** Dati della voce, scritti o ricavati dal testo */
export function entryData(entry: LogEntry): LogData {
  if (entry.data) return entry.data
  if (entry.kind === 'roll') {
    const m = ROLL_RE.exec(entry.text)
    if (!m) return {}
    const hope = Number(m[3])
    const fear = Number(m[4])
    return { roll: { who: m[1], outcome: hope === fear ? 'crit' : hope > fear ? 'hope' : 'fear', reaction: !!m[2] } }
  }
  if (entry.kind === 'fear') {
    const m = FEAR_RE.exec(entry.text)
    return m ? { fear: Number(m[1].replace('−', '-')) } : {}
  }
  if (entry.kind === 'combat') {
    const m = DEFEATED_RE.exec(entry.text)
    return m ? { defeated: Number(m[1]) } : {}
  }
  return {}
}

/** Statistiche degli eventi di una sessione; `pcs` per contare anche chi non ha tirato */
export function sessionStats(events: LogEntry[], pcs: Pick<PC, 'id' | 'name'>[]): SessionStats {
  const stats: SessionStats = { rolls: 0, hope: 0, fear: 0, crit: 0, reactions: 0, fearGained: 0, fearSpent: 0, combats: 0, defeated: 0, rests: 0, perPc: [] }
  const perPc = new Map<string, { id?: string; name: string; actions: number }>()
  for (const pc of pcs) perPc.set(`id:${pc.id}`, { id: pc.id, name: pc.name, actions: 0 })
  const byName = (name: string) => [...perPc.values()].find((p) => p.name === name)

  for (const entry of events) {
    const data = entryData(entry)
    if (data.roll) {
      const r = data.roll
      stats.rolls += 1
      stats[r.outcome] += 1
      if (r.reaction) stats.reactions += 1
      else {
        const known = (r.pcId && perPc.get(`id:${r.pcId}`)) || byName(r.who)
        // «Tiro» senza PG non è di nessuno: conta solo nei totali
        if (known) known.actions += 1
        else if (r.pcId) perPc.set(`id:${r.pcId}`, { id: r.pcId, name: r.who, actions: 1 })
      }
    }
    if (data.fear) {
      if (data.fear > 0) stats.fearGained += data.fear
      else stats.fearSpent += -data.fear
    }
    if (data.defeated) stats.defeated += data.defeated
    if (entry.kind === 'combat' && entry.text.startsWith('Inizia lo scontro:')) stats.combats += 1
    if (entry.kind === 'rest') stats.rests += 1
  }
  stats.perPc = [...perPc.values()]
  return stats
}

/**
 * PG con pochi riflettori: chi ha fatto meno della metà dei tiri d'azione medi, quando la media
 * è almeno 2 (con pochissimi tiri non c'è ancora niente da dire).
 */
export function quietPcs(stats: SessionStats): { name: string; actions: number }[] {
  const list = stats.perPc
  if (list.length < 2) return []
  const avg = list.reduce((sum, p) => sum + p.actions, 0) / list.length
  if (avg < 2) return []
  return list.filter((p) => p.actions < avg / 2).map(({ name, actions }) => ({ name, actions }))
}

/** Percentuale intera, 0 senza tiri */
export const share = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0)
