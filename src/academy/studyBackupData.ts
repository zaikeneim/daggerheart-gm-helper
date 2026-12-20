import type { Study } from './model.ts'

export function parseStudyBackup(text: string): Study {
  const data = JSON.parse(text) as { format?: unknown; version?: unknown; study?: Partial<Record<keyof Study, unknown>> }
  if (data?.format !== 'daggerheart-academy-study' || data.version !== 1 || !data.study || typeof data.study !== 'object') throw Error('Formato del backup Academy non riconosciuto.')
  const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(id)
    && !Object.hasOwn(Object.prototype, id)
  const list = (value: unknown, limit = 5000): string[] => {
    if (!Array.isArray(value) || value.length > limit || value.some((id) => !validId(id))) throw Error('La lista delle lezioni contiene dati non validi.')
    return [...new Set(value)]
  }
  const { study } = data
  if (!study.attempts || typeof study.attempts !== 'object' || Array.isArray(study.attempts)) throw Error('Elenco tentativi non valido.')
  const attempts = Object.entries(study.attempts).map(([id, value]) => {
    const item = value as Study['attempts'][string] | undefined
    if (!validId(id) || !item || (typeof item.passed !== 'boolean' && item.passed !== null)
      || !Number.isSafeInteger(item.count) || item.count < 1 || typeof item.date !== 'string'
      || item.date.length > 30 || !Number.isFinite(Date.parse(item.date))) throw Error('Tentativo non valido.')
    return [id, { passed: item.passed, count: item.count, date: item.date }] as const
  })
  return { started: list(study.started), done: list(study.done), bookmarks: list(study.bookmarks),
    recent: list(study.recent, 25), attempts: Object.fromEntries(attempts) }
}
