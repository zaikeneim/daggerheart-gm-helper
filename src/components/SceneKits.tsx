import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { type KitReference, type SceneKit, kitPrintSections, kitProblem, kitReferenceKey, validKitReference } from '../rules/sceneKits.ts'
import { actOnSceneKits } from '../store/sceneKitActions.ts'
import { actOnGmDesk } from '../store/gmDeskActions.ts'
import { uid, useStore } from '../store/useStore.ts'
import { findScene, sceneList } from '../rules/adventure.ts'
import { useAdventureDoc } from './adventure/adventureHooks.ts'
import { ReadAloudList, SceneTools } from './adventure/SceneParts.tsx'
import { AdventureSceneNotes } from './adventure/AdventureReader.tsx'
import { PinnedContent } from './GmDesk.tsx'
import { Modal } from './common.tsx'
import { confirmDialog } from './ui/dialogStore.ts'
import { TablePortraitsButton } from './TablePortraitsButton.tsx'
import { useBlobUrl } from '../storage/useBlobUrl.ts'
import { listBlobKeys } from '../storage/blobStore.ts'
import { playMood } from '../audio/engine.ts'
import { navigate } from '../router.ts'
import { t } from '../i18n/i18n.ts'

const LABEL = { scene: t('Scena'), environment: t('Ambiente'), countdown: t('Conto'), card: t('Carta PG'), reminder: t('Indizio / promemoria originale'), encounter: t('Incontro salvato'), portrait: t('Ritratto'), atmosphere: t('Atmosfera') }
export function SceneKits({ campaignId, onClose }: { campaignId: string; onClose: () => void }) {
  const raw = useStore((s) => s.campaign.sceneKits), kits = raw ?? []
  const [selected, setSelected] = useState(kits[0]?.id ?? ''), [editing, setEditing] = useState<{ kit: SceneKit; previous?: SceneKit } | null>(null)
  const [problem, setProblem] = useState(''), [keys, setKeys] = useState<Set<string> | null>(null)
  useEffect(() => { let cancelled = false; listBlobKeys().then((k) => { if (!cancelled) setKeys(new Set(k)) }).catch(() => { if (!cancelled) setKeys(null) }); return () => { cancelled = true } }, [])
  const chosen = Array.isArray(kits) ? kits.find((k) => k.id === selected) : undefined
  if (!Array.isArray(kits) || kits.some((k) => kitProblem(k))) return <Modal title={t('Pacchetti scena')} onClose={onClose}><p role="alert">{t('Archivio non valido: nessuna preparazione viene sovrascritta.')}</p></Modal>
  return <Modal title={t('Pacchetti scena · preparazione privata')} onClose={onClose} dirty={!!editing} wide>
    <div className="stack">
      <p className="muted">{t('Preparazioni riutilizzabili per questa campagna: riferimenti, non copie del manuale. Aprire un pacchetto non cambia la scena, non avvia scontri o audio e non mostra immagini ai giocatori. Risorse mancanti segnalate, mai sostituite in silenzio.')}</p>
      {!editing && <div className="row"><button onClick={() => { setEditing({ kit: { id: uid('kit'), name: '', resources: [] } }); setProblem('') }}>{t('Nuovo pacchetto')}</button><label>{t('Pacchetto')}{' '}<select aria-label={t('Pacchetto da consultare')} value={selected} onChange={(e) => { setSelected(e.target.value); setProblem('') }}><option value="">{t('Scegli…')}</option>{kits.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label></div>}
      {problem && <p role="alert">{problem}</p>}
      {editing ? <div className="stack" aria-label={t('Modifica pacchetto')}>
        <label className="field">{t('Nome del pacchetto')}<input value={editing.kit.name} maxLength={120} onChange={(e) => setEditing({ ...editing, kit: { ...editing.kit, name: e.target.value } })} /></label>
        <ReferencePicker onAdd={(ref) => {
          if (!validKitReference(ref)) return setProblem(t('Riferimento non valido.'))
          if (editing.kit.resources.length >= 16) return setProblem(t('Limite tecnico di sedici risorse per pacchetto.'))
          if (editing.kit.resources.some((r) => kitReferenceKey(r) === kitReferenceKey(ref))) return setProblem(t('Risorsa già aggiunta.'))
          setEditing({ ...editing, kit: { ...editing.kit, resources: [...editing.kit.resources, ref] } }); setProblem('')
        }} />
        <ol>{editing.kit.resources.map((r, i) => <li key={kitReferenceKey(r)}><span>{LABEL[r.kind]}{r.kind === 'reminder' ? t(' · {title}', { title: r.title }) : ''}</span> <button className="small ghost" aria-label={t('Togli risorsa {n} dalla bozza', { n: i + 1 })} onClick={() => setEditing({ ...editing, kit: { ...editing.kit, resources: editing.kit.resources.filter((_, index) => index !== i) } })}>{t('Togli dalla bozza')}</button></li>)}</ol>
        <div className="row"><button className="primary" onClick={() => { const error = actOnSceneKits(campaignId, { kind: 'save', ...editing }); setProblem(error ?? ''); if (!error) { setSelected(editing.kit.id); setEditing(null) } }}>{t('Salva pacchetto')}</button><button onClick={() => { setEditing(null); setProblem('') }}>{t('Annulla modifiche')}</button></div>
      </div> : chosen ? <>
        <div className="row"><h3>{chosen.name}</h3><button className="small" onClick={() => setEditing({ kit: structuredClone(chosen), previous: structuredClone(chosen) })}>{t('Modifica pacchetto')}</button><button className="small" onClick={() => setEditing({ kit: { ...structuredClone(chosen), id: uid('kit'), name: t('{name} (copia)', { name: chosen.name }) } })}>{t('Salva una copia…')}</button><button className="small ghost" onClick={async () => {
          if (!await confirmDialog({ title: t('Rimuovere il pacchetto?'), message: t('Si eliminano solo nome e riferimenti del pacchetto. Scene, carte, immagini e file audio originali restano.'), confirmLabel: t('Rimuovi pacchetto') })) return
          const error = actOnSceneKits(campaignId, { kind: 'delete', previous: chosen }); setProblem(error ?? ''); if (!error) setSelected('')
        }}>{t('Rimuovi pacchetto…')}</button></div>
        <KitContents key={chosen.id} kit={chosen} blobKeys={keys} />
      </> : <p className="muted">{t('Scegli una preparazione o crea il primo pacchetto. Nessuna risorsa è obbligatoria: anche una scena sociale con indizi e ritratti è valida.')}</p>}
    </div>
  </Modal>
}
function ReferencePicker({ onAdd }: { onAdd: (ref: KitReference) => void }) {
  const s = useStore(), [kind, setKind] = useState<KitReference['kind']>('scene'), [target, setTarget] = useState(''), [title, setTitle] = useState(''), [text, setText] = useState(''), [problem, setProblem] = useState('')
  const [adventureId, setAdventureId] = useState(s.campaign.adventures?.[0]?.adventureId ?? '')
  const doc = useAdventureDoc(kind === 'scene' || kind === 'environment' ? adventureId : undefined)
  const environments = [...s.environments, ...(doc?.bestiary?.environments ?? []).filter((e) => !s.environments.some((x) => x.id === e.id))]
  const cards = s.pcs.flatMap((pc) => pc.domainCards.map((d) => ({ value: JSON.stringify([pc.id, d.id]), label: `${pc.name} · ${d.card.name}` })))
  const portraits = [...s.pcs.map((p) => ({ value: JSON.stringify(['pc', p.id]), label: `PG · ${p.name}` })), ...(s.campaign.npcs ?? []).map((n) => ({ value: JSON.stringify(['npc', n.id]), label: t('PNG / creatura · {name}', { name: n.name }) })), ...s.adversaries.map((a) => ({ value: JSON.stringify(['adversary', a.id]), label: t('Mostro · {name}', { name: a.name }) }))]
  const options = kind === 'scene' ? (doc ? sceneList(doc).map(({ scene }) => ({ value: scene.id, label: scene.title })) : []) : kind === 'environment' ? environments.map((e) => ({ value: e.id, label: e.name })) : kind === 'countdown' ? s.countdowns.map((c) => ({ value: c.id, label: c.name })) : kind === 'card' ? cards : kind === 'portrait' ? portraits : kind === 'encounter' ? s.encounters.map((e) => ({ value: e.id, label: e.name })) : (s.campaign.atmosphere?.moods ?? []).map((m) => ({ value: m.id, label: m.name }))
  return <form className="panel stack" onSubmit={(e) => {
    e.preventDefault(); setProblem('')
    if (kind !== 'reminder' && !options.some((o) => o.value === target)) return setProblem(t('Scegli una risorsa disponibile.'))
    let ref: KitReference
    if (kind === 'reminder') ref = { kind, title, text }
    else if (kind === 'scene') ref = { kind, adventureId, sceneId: target }
    else if (kind === 'environment') ref = { kind, environmentId: target, ...(s.environments.some((x) => x.id === target) ? {} : { adventureId }) }
    else if (kind === 'card') { const [pcId, cardId] = JSON.parse(target) as [string, string]; ref = { kind, pcId, cardId } }
    else if (kind === 'countdown') ref = { kind, countdownId: target }
    else if (kind === 'encounter') ref = { kind, encounterId: target }
    else if (kind === 'atmosphere') ref = { kind, moodId: target }
    else { const [entityType, entityId] = JSON.parse(target) as ['pc' | 'npc' | 'adversary', string]; ref = { kind, entityType, entityId } }
    if (!validKitReference(ref)) return setProblem(t('Completa i campi del riferimento.'))
    onAdd(ref)
  }}>
    <label className="field">{t('Tipo di risorsa')}<select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setTarget(''); setProblem('') }}>{Object.entries(LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {(kind === 'scene' || kind === 'environment') && <label className="field">{t('Avventura delle risorse')}<select value={adventureId} onChange={(e) => { setAdventureId(e.target.value); setTarget('') }}><option value="">{t('Solo compendio')}</option>{s.campaign.adventures?.map((a) => <option key={a.adventureId} value={a.adventureId}>{a.title}</option>)}</select></label>}
    {kind === 'reminder' ? <><label className="field">{t('Titolo dell’indizio o promemoria')}<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label><label className="field">{t('Testo originale dell’indizio o promemoria')}<textarea rows={3} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} /></label><small className="muted">{t('Solo materiale originale: per il testo delle schede usa i riferimenti, senza ricopiare manuali.')}</small></> : <label className="field">{t('Risorsa da aggiungere')}<select value={target} onChange={(e) => setTarget(e.target.value)}><option value="">{t('Scegli…')}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
    {problem && <p role="alert">{problem}</p>}<div><button type="submit">{t('Aggiungi risorsa alla bozza')}</button></div>
  </form>
}
function KitContents({ kit, blobKeys }: { kit: SceneKit; blobKeys: Set<string> | null }) {
  const [printKeys, setPrintKeys] = useState<string[]>([]), [printing, setPrinting] = useState(false), [problem, setProblem] = useState('')
  return <section className="stack" aria-label={t('Risorse del pacchetto')}>
    <p className="muted">{t('La stampa è locale e privata: seleziona soltanto carte e promemoria da preparare per il GM. Le altre risorse restano consultabili nell’app.')}</p>
    <div><button disabled={!printKeys.length} onClick={() => setPrinting(true)}>{t('Anteprima di stampa selettiva…')}</button></div>
    {problem && <p role="alert">{problem}</p>}
    {kit.resources.map((ref, i) => { const key = kitReferenceKey(ref), printable = ref.kind === 'card' || ref.kind === 'reminder'; return <article className="card stack" key={key} aria-label={t('Risorsa {n}', { n: i + 1 })}>
      <div className="row between"><h4>{LABEL[ref.kind]}</h4><div className="row tight">{printable && <label><input type="checkbox" checked={printKeys.includes(key)} onChange={(e) => setPrintKeys(e.target.checked ? [...printKeys, key] : printKeys.filter((k) => k !== key))} />{t('Seleziona risorsa {n} per la stampa', { n: i + 1 })}</label>}{ref.kind !== 'encounter' && ref.kind !== 'portrait' && ref.kind !== 'atmosphere' && <button className="small" onClick={async () => setProblem(await actOnGmDesk({ kind: 'add', pin: { ...ref, id: uid('pin') } }) ?? '')}>{t('Fissa questo riferimento al tavolo')}</button>}</div></div>
      <div className="gm-desk-body"><KitReferenceView reference={ref} blobKeys={blobKeys} /></div>
    </article> })}
    {printing && <KitPrintPreview kit={kit} selected={printKeys} onClose={() => setPrinting(false)} />}
  </section>
}
function KitReferenceView({ reference: ref, blobKeys }: { reference: KitReference; blobKeys: Set<string> | null }) {
  const s = useStore(), doc = useAdventureDoc(ref.kind === 'scene' ? ref.adventureId : undefined)
  const entity = ref.kind === 'portrait' ? (ref.entityType === 'pc' ? s.pcs : ref.entityType === 'npc' ? s.campaign.npcs ?? [] : s.adversaries).find((e) => e.id === ref.entityId) : undefined
  const { url, missing } = useBlobUrl(entity?.portraitKey ?? null)
  if (ref.kind === 'scene') {
    if (doc === undefined) return <p role="status">{t('Caricamento scena…')}</p>
    const scene = doc && findScene(doc, ref.sceneId)?.scene
    return scene ? <><h4>{scene.title}</h4><ReadAloudList scene={scene} /><SceneTools scene={scene} bestiary={doc?.bestiary} /><AdventureSceneNotes text={scene.gmText} /></> : <p role="status">{t('Scena o documento non disponibile. Nessuna scena sostitutiva selezionata.')}</p>
  }
  if (ref.kind === 'portrait') return <><strong>{entity?.name ?? t('Entità non disponibile')}</strong>{url ? <img src={url} alt={t('Ritratto privato: {n}', { n: entity?.name ?? '' })} style={{ display: 'block', maxWidth: '100%', maxHeight: 240, objectFit: 'contain' }} /> : <p role="status">{!entity?.portraitKey || missing ? t('Ritratto o file locale non disponibile.') : t('Caricamento ritratto…')}</p>}<TablePortraitsButton /></>
  if (ref.kind === 'encounter') {
    const encounter = s.encounters.find((e) => e.id === ref.encounterId)
    const absent = encounter?.entries.filter((e) => !s.adversaries.some((a) => a.id === e.templateId)) ?? []
    return encounter ? <><h4>{encounter.name}</h4>{encounter.entries.map((e) => <p key={e.templateId}>{e.count} × {s.adversaries.find((a) => a.id === e.templateId)?.name ?? t('Scheda avversario mancante')}</p>)}{absent.length > 0 && <p role="status">{t('Riferimenti mancanti: correggi l’incontro prima di avviarlo.')}</p>}{encounter.environmentId && !s.environments.some((e) => e.id === encounter.environmentId) && <p role="status">{t('Ambiente dell’incontro mancante.')}</p>}<button className="small" onClick={() => navigate({ view: 'encounters' })}>{t('Apri preparazione degli scontri')}</button></> : <p role="status">{t('Incontro salvato non disponibile.')}</p>
  }
  if (ref.kind === 'atmosphere') {
    const mood = s.campaign.atmosphere?.moods.find((m) => m.id === ref.moodId)
    if (!mood) return <p role="status">{t('Atmosfera non disponibile.')}</p>
    const ids = [...(mood.musicIds.length ? mood.musicIds : mood.musicTag ? s.audioTracks.filter((song) => song.kind === 'music' && song.tags.includes(mood.musicTag!)).map((song) => song.id) : []), ...mood.ambients.map((l) => l.trackId)]
    const absent = ids.filter((id) => { const track = s.audioTracks.find((song) => song.id === id); return !track || !!blobKeys && !blobKeys.has(track.blobKey) })
    return <><h4>{mood.name}</h4>{!blobKeys && <p role="status">{t('File audio non verificati: controlla la Biblioteca.')}</p>}{(!ids.length || absent.length > 0) && <p role="status">{t('Tracce o file non disponibili; nessuna sostituzione automatica.')}</p>}<button className="small" disabled={!blobKeys || !ids.length || !!absent.length} onClick={() => void playMood(mood.id)}>{t('Riproduci questa atmosfera')}</button><button className="small ghost" onClick={() => navigate({ view: 'atmosphere' })}>{t('Apri Atmosfera')}</button></>
  }
  return <PinnedContent pin={{ ...ref, id: 'kit-reference' }} />
}
function KitPrintPreview({ kit, selected, onClose }: { kit: SceneKit; selected: string[]; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), result = kitPrintSections(kit, selected, pcs)
  const ready = result.sections.length > 0 && !result.problems.length
  return <Modal title={t('Stampa selettiva · solo GM')} onClose={onClose} wide>
    <p>{t('Solo i contenuti selezionati sotto. Non è un export pubblico: usa localmente le tue carte. Nessuna stampa o download è avviata aprendo l’anteprima.')}</p>
    {result.problems.map((p, i) => <p role="alert" key={i}>{p}</p>)}
    {result.sections.map((section) => <section className="callout" key={section.key}><h3>{section.title}</h3><p style={{ whiteSpace: 'pre-wrap' }}>{section.text}</p></section>)}
    <button className="primary" disabled={!ready} onClick={() => window.print()}>{t('Stampa i contenuti selezionati')}</button>
    {ready && createPortal(<div className="print-only" data-testid="kit-print"><h1>{t('{name} · preparazione privata del GM', { name: kit.name })}</h1>{result.sections.map((section) => <section className="print-entry" key={section.key}><h2>{section.title}</h2><p style={{ whiteSpace: 'pre-wrap' }}>{section.text}</p></section>)}</div>, document.body)}
  </Modal>
}
