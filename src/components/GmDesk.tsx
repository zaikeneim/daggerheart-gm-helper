import { useState } from 'react'
import { emptyGmDesk, validGmDesk, type GmPin, type GmReference } from '../rules/gmDesk.ts'
import { actOnGmDesk } from '../store/gmDeskActions.ts'
import { uid, useStore } from '../store/useStore.ts'
import { findScene, sceneList } from '../rules/adventure.ts'
import { navigate } from '../router.ts'
import { useAdventureDoc } from './adventure/adventureHooks.ts'
import { ReadAloudList } from './adventure/SceneParts.tsx'
import { AdventureSceneNotes } from './adventure/AdventureReader.tsx'
import { AdventureText } from './adventure/AdventureText.tsx'
import { EnvironmentAtTable } from './adventure/EnvironmentAtTable.tsx'
import { CountdownCard } from './CountdownCard.tsx'
import { confirmDialog } from './ui/dialogStore.ts'
import { t } from '../i18n/i18n.ts'

export function GmDesk() {
  const raw = useStore((s) => s.campaign.gmDesk), desk = raw ?? emptyGmDesk()
  const [problem, setProblem] = useState('')
  if (!validGmDesk(desk)) return <p role="alert">{t('Configurazione dei riferimenti non valida. Nessun dato viene eliminato.')}</p>
  const act = async (action: Parameters<typeof actOnGmDesk>[0]) => setProblem(await actOnGmDesk(action) ?? '')
  return <section className="panel stack" aria-label={t('Riferimenti fissati del GM')}>
    <div className="row between"><h3>{t('Riferimenti fissati · solo GM')}</h3><label>{t('Colonne')}{' '}<select aria-label={t('Colonne dei riferimenti')} value={desk.columns} onChange={(e) => void act({ kind: 'columns', columns: Number(e.target.value) as 2 | 3 })}><option value={2}>2</option><option value={3}>3</option></select></label></div>
    <small className="muted">{t('Fino a quattro pannelli per campagna. Consultarli non cambia la scena corrente e non pubblica nulla. Gli eventuali pulsanti di proiezione e le mosse rimangono scelte esplicite.')}</small>
    <details><summary>{t('Gestisci riferimenti ({pinsCount}', { pinsCount: desk.pins.length })}/4)</summary><PinForm onProblem={setProblem} /></details>
    {problem && <p role="alert">{problem}</p>}
    {!desk.pins.length && <p className="muted">{t('Nessun pannello fissato. Apri «Gestisci riferimenti» per scegliere una scena, ambiente, conto, carta o promemoria.')}</p>}
    <div className="gm-desk-grid" style={{ gridTemplateColumns: `repeat(${desk.columns}, minmax(0, 1fr))` }}>
      {desk.pins.map((pin, i) => <article className="card stack gm-desk-pin" key={pin.id} aria-label={t('Riferimento {n}', { n: i + 1 })}>
        <div className="row between"><strong>{t('Pannello {n}', { n: i + 1 })} · {({ scene: t('Scena'), environment: t('Ambiente'), countdown: t('Conto'), card: t('Carta'), reminder: t('Promemoria') })[pin.kind]}</strong><span className="row tight">
          <button className="small ghost" aria-label={t('Pannello {n}: sposta prima', { n: i + 1 })} disabled={i === 0} onClick={() => void act({ kind: 'up', id: pin.id })}>↑</button>
          <button className="small ghost" aria-label={t('Pannello {n}: sposta dopo', { n: i + 1 })} disabled={i === desk.pins.length - 1} onClick={() => void act({ kind: 'down', id: pin.id })}>↓</button>
          <button className="small ghost" aria-label={t('Pannello {n}: rimuovi', { n: i + 1 })} onClick={async () => { if (await confirmDialog({ title: t('Rimuovere il riferimento?'), message: t('La scheda originale non cambia. Il testo di un promemoria va ricopiato prima di rimuoverlo.'), confirmLabel: t('Rimuovi riferimento') })) void act({ kind: 'remove', id: pin.id }) }}>×</button>
        </span></div><div className="gm-desk-body"><PinnedContent pin={pin} /></div>
      </article>)}
    </div>
  </section>
}
function PinForm({ onProblem }: { onProblem: (s: string) => void }) {
  const campaign = useStore((s) => s.campaign), environments = useStore((s) => s.environments), countdowns = useStore((s) => s.countdowns), pcs = useStore((s) => s.pcs)
  const [kind, setKind] = useState<GmReference['kind']>('reminder'), [target, setTarget] = useState(''), [title, setTitle] = useState(''), [text, setText] = useState('')
  const [adventureId, setAdventureId] = useState(campaign.adventures?.[0]?.adventureId ?? '')
  const doc = useAdventureDoc(kind === 'scene' || kind === 'environment' ? adventureId : undefined)
  const envs = [...environments, ...(doc?.bestiary?.environments ?? []).filter((e) => !environments.some((x) => x.id === e.id))]
  const cards = pcs.flatMap((pc) => pc.domainCards.map((d) => ({ value: JSON.stringify([pc.id, d.id]), label: `${pc.name} · ${d.card.name}` })))
  const options = kind === 'scene' ? (doc ? sceneList(doc).map(({ scene }) => ({ value: scene.id, label: scene.title })) : []) : kind === 'environment' ? envs.map((e) => ({ value: e.id, label: e.name })) : kind === 'countdown' ? countdowns.map((c) => ({ value: c.id, label: c.name })) : cards
  return <form className="stack" onSubmit={async (e) => {
    e.preventDefault()
    let ref: GmReference
    if (kind === 'reminder') ref = { kind, title: title.trim(), text: text.trim() }
    else if (kind === 'scene') ref = { kind, adventureId, sceneId: target }
    else if (kind === 'environment') ref = { kind, environmentId: target, ...(environments.some((x) => x.id === target) ? {} : { adventureId }) }
    else if (kind === 'countdown') ref = { kind, countdownId: target }
    else { const card = cards.find((c) => c.value === target); if (!card) return onProblem(t('Scegli una carta del PG.')); const [pcId, cardId] = JSON.parse(card.value) as [string, string]; ref = { kind, pcId, cardId } }
    const error = await actOnGmDesk({ kind: 'add', pin: { ...ref, id: uid('pin') } })
    onProblem(error ?? ''); if (!error) { setTarget(''); setTitle(''); setText('') }
  }}>
    <label className="field">{t('Tipo di riferimento')}<select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setTarget('') }}><option value="reminder">{t('Promemoria originale')}</option><option value="scene">{t('Scena')}</option><option value="environment">{t('Ambiente')}</option><option value="countdown">{t('Conto alla rovescia')}</option><option value="card">{t('Carta dominio di un PG')}</option></select></label>
    {(kind === 'scene' || kind === 'environment') && <label className="field">{t('Avventura per le copie locali')}<select value={adventureId} onChange={(e) => { setAdventureId(e.target.value); setTarget('') }}><option value="">{t('Solo compendio')}</option>{campaign.adventures?.map((a) => <option key={a.adventureId} value={a.adventureId}>{a.title}</option>)}</select></label>}
    {kind === 'reminder' ? <><label className="field">{t('Titolo del promemoria')}<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label><label className="field">{t('Testo originale del promemoria')}<textarea rows={3} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} /></label></> : <label className="field">{t('Riferimento da fissare')}<select value={target} onChange={(e) => setTarget(e.target.value)}><option value="">{t('Scegli…')}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
    {(kind === 'scene' || kind === 'environment') && adventureId && doc === null && <small role="status">{t('Documento locale non disponibile: le copie non vengono inventate.')}</small>}
    <div><button className="primary" type="submit">{t('Fissa al tavolo')}</button></div>
  </form>
}
export function PinnedContent({ pin }: { pin: GmPin }) {
  const environments = useStore((s) => s.environments), countdowns = useStore((s) => s.countdowns), pcs = useStore((s) => s.pcs)
  const current = useStore((s) => s.campaign.adventures?.find((a) => a.status === 'active'))
  const doc = useAdventureDoc(pin.kind === 'scene' || pin.kind === 'environment' ? pin.adventureId : undefined)
  const missing = <p role="status">{t('Riferimento non disponibile: controlla la scheda originale o rimuovi soltanto questo pannello.')}</p>
  if (pin.kind === 'reminder') return <><h4>{pin.title}</h4><p style={{ whiteSpace: 'pre-wrap' }}>{pin.text}</p></>
  if (pin.kind === 'countdown') { const cd = countdowns.find((c) => c.id === pin.countdownId); return cd ? <CountdownCard cd={cd} compact /> : missing }
  if (pin.kind === 'card') { const pc = pcs.find((p) => p.id === pin.pcId), card = pc?.domainCards.find((d) => d.id === pin.cardId); return pc && card ? <><h4>{pc.name} · {card.card.name}</h4><small>{card.permanentVault ? t('Riserva permanente') : card.inLoadout ? t('In dotazione') : t('In riserva')} · {card.exhausted ? t('Usata') : t('Disponibile')} · {t('{tokens} segnalini', { tokens: card.tokens })}</small><AdventureText text={card.card.text} /><button className="small" onClick={() => navigate({ view: 'party', id: pc.id, tab: 'origini' })}>{t('Apri la scheda del PG')}</button></> : missing }
  if (pin.kind === 'environment') { const env = environments.find((e) => e.id === pin.environmentId) ?? doc?.bestiary?.environments.find((e) => e.id === pin.environmentId); return env ? <EnvironmentAtTable environment={env} /> : doc === undefined ? <p role="status">{t('Caricamento ambiente…')}</p> : missing }
  if (doc === undefined) return <p role="status">{t('Caricamento scena…')}</p>
  const scene = doc && findScene(doc, pin.sceneId)?.scene
  if (scene && current?.adventureId === pin.adventureId && current.currentSceneId === pin.sceneId) return <p className="muted">{t('Questa è la scena in atto, già aperta nel riquadro sopra. Il riferimento resta fissato e mostrerà la sua scheda quando passi a un’altra scena.')}</p>
  return scene ? <><h4>{scene.title}</h4><ReadAloudList scene={scene} /><AdventureSceneNotes text={scene.gmText} /><button className="small" onClick={() => navigate({ view: 'campaign', tab: 'avventura' })}>{t('Apri l’avventura')}</button></> : missing
}
