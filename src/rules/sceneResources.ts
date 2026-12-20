import type { AdventureBestiary } from './adventure.ts'
import type { AdventureScene } from '../types.ts'

/** Stesse fonti per anteprima e avvio: correzioni del compendio, poi copia locale nel documento. */
export function sceneResources(scene: AdventureScene, library: AdventureBestiary, saved?: AdventureBestiary) {
  const ids = scene.encounter ? scene.encounter.entries.map((e) => e.adversaryId) : scene.adversaryIds
  const adversaries = ids.map((id) => library.adversaries.find((a) => a.id === id) ?? saved?.adversaries.find((a) => a.id === id)).filter((a) => a !== undefined)
  const environmentId = scene.encounter?.environmentId ?? scene.environmentId
  const environment = library.environments.find((e) => e.id === environmentId) ?? saved?.environments.find((e) => e.id === environmentId) ?? null
  const problems: string[] = []
  const missing = [...new Set(ids.filter((id) => !adversaries.some((a) => a.id === id)))]
  if (missing.length) problems.push(`Schede avversario mancanti: ${missing.join(', ')}.`)
  if (environmentId && !environment) problems.push(`Scheda ambiente mancante: ${environmentId}.`)
  if (new Set(ids).size !== ids.length) problems.push('Schede ripetute nell’incontro: unisci le quantità nella stessa voce.')
  if (scene.encounter?.entries.some((e) => !Number.isSafeInteger(e.count) || e.count < 1)) problems.push('Quantità delle creature non valida: servono interi positivi.')
  // Limite tecnico dichiarato, non una regola di Punti Battaglia.
  if (scene.encounter && scene.encounter.entries.reduce((n, e) => n + e.count, 0) > 200) problems.push('Più di 200 istanze: dividi la preparazione in gruppi per non bloccare il browser.')
  return { adversaries, environment, problem: problems.join(' ') || null }
}
