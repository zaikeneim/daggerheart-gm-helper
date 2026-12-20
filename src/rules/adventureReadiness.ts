import type { Adventure, CampaignAdventure } from '../types.ts'
import type { State } from '../store/core.ts'
import { bestiaryFor, sceneList } from './adventure.ts'
import { sceneResources } from './sceneResources.ts'
import { nameKey } from './compendiumMatch.ts'
import { atmosphereOf, sceneLinkKey } from '../audio/atmosphere.ts'

export interface ReadinessIssue {
  id: string
  level: 'error' | 'warning' | 'info'
  area: 'scene' | 'environment' | 'adversary' | 'place' | 'media' | 'link'
  sceneId?: string
  message: string
  fix: string
  action?: 'atmosphere' | 'map'
}
export type ReadinessContext = Pick<State, 'adversaries' | 'environments' | 'campaign' | 'pcs' | 'encounters' | 'audioTracks'>
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Controlli espliciti e locali: non deduce luoghi dalla prosa, non apre URL o file esterni. */
export function adventureReadiness(adventure: Adventure, link: CampaignAdventure, context: ReadinessContext, blobKeys: ReadonlySet<string> | null): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [], seen = new Set<string>()
  const add = (level: ReadinessIssue['level'], area: ReadinessIssue['area'], message: string, fix: string, sceneId?: string, action?: ReadinessIssue['action']) => {
    const id = JSON.stringify([level, area, sceneId, message])
    if (!seen.has(id)) { seen.add(id); issues.push({ id, level, area, message, fix, ...(sceneId ? { sceneId } : {}), ...(action ? { action } : {}) }) }
  }
  const scenes = sceneList(adventure).map((entry) => entry.scene), ids = new Set(scenes.map((s) => s.id))
  const bestiary = bestiaryFor(adventure, context)
  const places = new Set([...adventure.locations.map((p) => p.name), ...(context.campaign.locations ?? []).map((p) => p.name), ...context.campaign.pins.map((p) => p.label)].map(nameKey))
  const anchors = new Set([...scenes.flatMap((s) => [s.id.toLowerCase(), slug(s.title)]), ...adventure.parts.flatMap((p) => [p.id.toLowerCase(), slug(p.title)]), ...adventure.locations.flatMap((p) => [p.id.toLowerCase(), slug(p.name)])])
  const checkText = (text: string, sceneId?: string) => {
    for (const m of text.matchAll(/\[[^\]\n]*\]\(([^)\n]*)\)/g)) {
      const target = m[1].trim()
      if (target.startsWith('#')) {
        let anchor = target.slice(1)
        try { anchor = decodeURIComponent(anchor).toLowerCase() } catch { anchor = '' }
        if (!anchor || !anchors.has(anchor)) add('warning', 'link', `Destinazione interna non trovata: ${target}.`, 'Correggi il riferimento usando l’ID o il titolo di una scena, parte o luogo esistente.', sceneId)
      } else {
        try {
          const url = new URL(target)
          if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) throw new Error('protocol')
        } catch { add('warning', 'link', `Collegamento non risolvibile dal documento: ${target || '(vuoto)'}.`, 'Usa un URL completo supportato o un riferimento interno. Non viene eseguita alcuna richiesta per verificarne la raggiungibilità.', sceneId) }
      }
    }
  }
  const checkBlob = (key: string | null | undefined, label: string, sceneId?: string, action?: ReadinessIssue['action']) => {
    if (key && blobKeys && !blobKeys.has(key)) add('warning', 'media', `File locale assente: ${label}.`, `Ricarica il file ${action === 'map' ? 'in Campagna → Mappa' : action === 'atmosphere' ? 'nella biblioteca Atmosfera' : 'dalla scheda o da «Immagini al tavolo…»'} e premi «Ricontrolla i file». Nessun file viene sostituito o rivelato da questo controllo.`, sceneId, action)
  }
  if (!scenes.length) add('info', 'scene', 'Nessuna scena strutturata nel documento.', 'Se è un riferimento di sola consultazione può andare bene; altrimenti aggiungi parti e scene dalla modifica o reimporta il file corretto.')
  const seenSceneIds = new Set<string>()
  for (const scene of scenes) {
    if (!scene.id || seenSceneIds.has(scene.id)) add('error', 'scene', `Identificatore scena vuoto o duplicato: ${scene.id || '(vuoto)'}.`, 'Correggi la struttura o reimporta il documento prima di gestire avanzamento e appunti.', scene.id)
    seenSceneIds.add(scene.id)
    const resources = sceneResources(scene, context, adventure.bestiary)
    if (resources.problem) add('error', 'scene', resources.problem, 'Apri la scena: ricollega ambiente e schede o correggi le quantità. Lo scontro incompleto non viene avviato.', scene.id)
    if (!scene.encounter && scene.adversaryIds.length) add('info', 'adversary', 'Avversari citati senza quantità di un incontro preparato.', 'Puoi usarli durante la narrazione; se prevedi uno scontro, conferma quante creature servono nella modifica della scena.', scene.id)
    if (scene.encounter?.environmentId && scene.environmentId && scene.encounter.environmentId !== scene.environmentId) add('warning', 'environment', 'Ambiente della scena diverso da quello dell’incontro.', 'Nel lettore prevale l’ambiente dell’incontro. Usa «Modifica ambiente della scena…» per riallineare i due riferimenti.', scene.id)
    for (const m of scene.gmText.replace(/\*\*/g, '').matchAll(/^(?:\s*[-•]\s*)?(?:Luogo|Location):\s*(.+)$/gmi)) {
      const place = m[1].trim().replace(/\.$/, '').replace(/^@\[([^\]]+)\]$/, '$1')
      if (place && !places.has(nameKey(place))) add('warning', 'place', `Luogo dichiarato non trovato: ${place}.`, 'Aggiungi la voce in Luoghi dell’avventura, della campagna o nella mappa, oppure correggi la riga «Luogo: …».', scene.id)
    }
    checkText([...scene.readAloud, scene.gmText, link.sceneNotes[scene.id] ?? ''].join('\n\n'), scene.id)
  }
  if (link.currentSceneId && !ids.has(link.currentSceneId)) add('warning', 'scene', 'La scena corrente non esiste più nel documento.', 'Apri una scena esistente e impostala come corrente: non vengono cancellati automaticamente gli appunti.')
  for (const id of [...new Set([...link.playedSceneIds, ...Object.keys(link.sceneNotes)])]) if (!ids.has(id)) add('info', 'scene', `Avanzamento o appunti riferiti a una scena non più presente: ${id}.`, 'Controlla l’aggiornamento da file e conserva gli appunti prima di riallinearli. Nessun dato viene rimosso da questo controllo.')
  for (const id of adventure.adversaryIds) if (!bestiary.adversaries.some((a) => a.id === id)) add('warning', 'adversary', `Scheda dichiarata nell’avventura ma assente: ${id}.`, 'Reimporta o ricollega la scheda; controlla se viene ancora usata in una scena.')
  for (const id of adventure.environmentIds) if (!bestiary.environments.some((e) => e.id === id)) add('warning', 'environment', `Ambiente dichiarato nell’avventura ma assente: ${id}.`, 'Ricollega un ambiente disponibile o recupera la sua copia locale.')
  for (const id of link.encounterIds ?? []) if (!context.encounters.some((e) => e.id === id)) add('warning', 'adversary', `Piano di scontro collegato ma non più presente: ${id}.`, 'Puoi prepararlo di nuovo dalla scena o controllare gli scontri salvati; non ne viene inventato uno sostitutivo.')
  for (const id of link.pcIds ?? []) if (!context.pcs.some((p) => p.id === id)) add('warning', 'scene', `PG assegnato all’avventura ma non più presente: ${id}.`, 'Controlla il gruppo dell’avventura prima di iniziare: il controllo non crea PG né modifica le assegnazioni.')
  checkText([adventure.premise, adventure.gmTruth, adventure.safety.contentNotes, ...adventure.safety.questions, ...adventure.parts.map((p) => p.summary), ...adventure.rules.map((r) => r.text), ...[...adventure.cast, ...adventure.locations, ...(adventure.factions ?? []), ...adventure.epilogues, ...adventure.rewards, ...adventure.appendix].map((e) => e.text)].join('\n\n'))
  checkBlob(context.campaign.mapKey, 'mappa della campagna', undefined, 'map')
  for (const pc of context.pcs.filter((p) => !link.pcIds || link.pcIds.includes(p.id))) checkBlob(pc.portraitKey, `ritratto PG ${pc.name}`)
  const cast = new Set(adventure.cast.map((e) => nameKey(e.name)))
  for (const npc of context.campaign.npcs ?? []) if (cast.has(nameKey(npc.name))) checkBlob(npc.portraitKey, `ritratto PNG ${npc.name}`)
  for (const monster of bestiary.adversaries) checkBlob(monster.portraitKey, `ritratto avversario ${monster.name}`)
  const atmosphere = atmosphereOf(context.campaign)
  for (const scene of scenes) {
    const moodId = atmosphere.links[sceneLinkKey(adventure.id, scene.id)]
    if (!moodId) continue
    const mood = atmosphere.moods.find((m) => m.id === moodId)
    if (!mood) { add('warning', 'media', 'Atmosfera collegata alla scena non più presente.', 'Ricollega un’atmosfera in Atmosfera → Automatismi, oppure rimuovi il vecchio collegamento.', scene.id, 'atmosphere'); continue }
    const tracks = new Set([...mood.musicIds, ...mood.ambients.map((a) => a.trackId)])
    if (!mood.musicIds.length && mood.musicTag) {
      const matches = context.audioTracks.filter((t) => t.kind === 'music' && t.tags.includes(mood.musicTag!))
      matches.forEach((t) => tracks.add(t.id))
      if (!matches.length) add('warning', 'media', `Nessun brano per l’etichetta dell’atmosfera «${mood.name}».`, 'Carica un brano con l’etichetta scelta o cambia la scaletta dell’atmosfera.', scene.id, 'atmosphere')
    }
    for (const id of tracks) {
      const track = context.audioTracks.find((t) => t.id === id)
      if (!track) add('warning', 'media', `Traccia non più in biblioteca per «${mood.name}»: ${id}.`, 'Scegli una traccia disponibile nell’editor dell’atmosfera.', scene.id, 'atmosphere')
      else checkBlob(track.blobKey, `audio ${track.name}`, scene.id, 'atmosphere')
    }
  }
  return issues
}
