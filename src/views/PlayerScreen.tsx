import { useEffect } from 'react'
import { Pips } from '../components/common.tsx'
import { Icon } from '../components/ui/Icon.tsx'
import { CONDITIONS, MAX_FEAR } from '../rules/constants.ts'
import { isHomebrewAdversary } from '../rules/adversaryBuilder.ts'
import { pcStats } from '../rules/equipment.ts'
import { classFlight } from '../rules/classBenefits.ts'
import { conditionsOf } from '../rules/effects.ts'
import { dieLabel, NO_NPCS } from '../rules/npcs.ts'
import { useBlobUrl } from '../storage/useBlobUrl.ts'
import { hopeMax, PERSIST_KEY, useStore } from '../store/useStore.ts'
import { isPersistKey } from '../store/layeredStorage.ts'
import { visiblePins } from '../rules/mapPins.ts'
import type { AdversaryInstance, Campaign, Condition, Countdown, DeathMoveScene, PC, PlayerScreenSettings, RollRequest } from '../types.ts'
import { requestDetails, requestTitle } from '../rules/rollRequest.ts'
import { useWakeLock } from '../wakeLock.ts'
import { companionStressMax, isBeastbound } from '../rules/companion.ts'
import { classInfo } from '../rules/classes.ts'
import { pcsInPlay } from '../rules/party.ts'
import { parseRangeKey } from '../rules/stage.ts'
import { usePcsInPlay } from '../components/usePcsInPlay.ts'
import { MapPointerMarker } from '../components/MapPointerMarker.tsx'
import { projectedRecaps } from '../rules/campaignHistory.ts'
import { HistoryMarkdown } from '../components/HistoryMarkdown.tsx'
import { rangeLabel } from '../i18n/labels.ts'

/**
 * Finestra per i giocatori (secondo schermo o TV). Legge i dati salvati dalla finestra del GM
 * e si aggiorna quando cambiano; non modifica nulla.
 */
export function PlayerScreen({
  settings: settingsProp,
  campaign: campaignProp,
  pcs: pcsProp,
}: {
  settings?: PlayerScreenSettings
  campaign?: Campaign
  pcs?: PC[]
} = {}) {
  useLiveSync()
  useWakeLock()
  const storeSettings = useStore((s) => s.playerScreen)
  const storeCampaign = useStore((s) => s.campaign)
  const storePcs = useStore((s) => s.pcs)

  const settings = settingsProp ?? storeSettings
  const campaign = campaignProp ?? storeCampaign
  // sullo schermo solo il gruppo dell'avventura attiva
  const pcs = pcsInPlay(pcsProp ?? storePcs, campaign)

  useEffect(() => {
    document.title = `${campaign.name} — schermo giocatori`
  }, [campaign.name])

  if (settings.blackout) {
    return (
      <div className="ps ps-blackout">
        <h1>{campaign.name}</h1>
      </div>
    )
  }

  const publicRecaps = projectedRecaps(campaign.history, settings)

  const hasScene = settings.sceneTitle || settings.sceneText || settings.image !== 'none'
  const hasContent = hasScene || publicRecaps.length > 0

  return (
    <div className="ps">
      <header className="ps-top">
        <div>
          <h1>{campaign.name}</h1>
          {campaign.frame && <small className="muted">{campaign.frame.name}</small>}
        </div>
        {settings.showFear && <FearPool />}
      </header>
      <div className={`ps-main ${hasContent ? '' : 'no-scene'}`}>
        {hasContent && (
          <div className="stack" style={{ gap: '1.2rem' }}>
            {hasScene && <Scene settings={settings} campaign={campaign} />}
            {publicRecaps.map((publicRecap) => (
              <CampaignRecap
                key={publicRecap.id}
                session={publicRecap.session}
                title={publicRecap.title}
                playerRecap={publicRecap.playerRecap}
              />
            ))}
          </div>
        )}
        <section className="ps-party">
          {pcs.length === 0 ? <p className="muted">Nessun personaggio.</p> : pcs.map((pc) => <PartyCard key={pc.id} pc={pc} />)}
        </section>
      </div>
      <footer className="ps-bottom">
        {settings.showLastRoll && <LastRollBox />}
        <Countdowns />
        {settings.adversaries !== 'none' && <Adversaries />}
        <Stage />
        <SharedNpcs />
      </footer>
      {settings.rollRequest && <RollRequestOverlay request={settings.rollRequest} pcs={pcs} />}
      {settings.deathMove && <DeathMoveOverlay scene={settings.deathMove} />}
    </div>
  )
}

/** Richiesta di tiro del GM, a tutta pagina finché il tiro non arriva */
function RollRequestOverlay({ request, pcs }: { request: RollRequest; pcs: PC[] }) {
  const details = requestDetails(request)
  return (
    <div className="ps-overlay" role="status" aria-live="polite">
      <div className="ps-request">
        <small className="muted">Il GM chiede</small>
        <h1>{requestTitle(request)}</h1>
        <h2>{request.pcName ?? 'Tutto il gruppo'}</h2>
        {request.reason && <p className="ps-text">{request.reason}</p>}
        {details.length > 0 && <p className="ps-request-details">{details.join(' · ')}</p>}
        {!request.pcName && (
          <ul className="ps-request-party">
            {pcs.map((p) => (
              <li key={p.id} className={request.rolled.includes(p.name) ? 'done' : ''}>
                {request.rolled.includes(p.name) && <><Icon name="check" /> </>}
                {p.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/** Mossa di morte: prima la scelta in sospeso, poi l'esito */
function DeathMoveOverlay({ scene }: { scene: DeathMoveScene }) {
  return (
    <div className="ps-overlay death" role="status" aria-live="assertive">
      <div className="ps-request">
        <small className="muted">Mossa di morte</small>
        <h1>{scene.pcName}</h1>
        {scene.stage === 'choosing' ? (
          <p className="ps-text">Sceglie il proprio destino…</p>
        ) : (
          <>
            {scene.choice && <h2>{scene.choice}</h2>}
            {scene.outcome && <p className="ps-text">{scene.outcome}</p>}
          </>
        )}
      </div>
    </div>
  )
}

export function CampaignRecap({ session, title, playerRecap }: { session: number; title: string; playerRecap: string }) {
  return (
    <section className="ps-recap">
      <div className="ps-recap-header">
        <span className="ps-recap-session">{`Sessione ${session}`}</span>
        <h2>{title}</h2>
      </div>
      <div className="ps-recap-body">
        <HistoryMarkdown text={playerRecap} />
      </div>
    </section>
  )
}

/** Rilegge lo stato quando la finestra del GM salva (evento "storage" tra finestre) */
function useLiveSync() {
  useEffect(() => {
    let timer: number | undefined
    const onStorage = (e: StorageEvent) => {
      if (!isPersistKey(e.key, PERSIST_KEY)) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void useStore.persist.rehydrate(), 80)
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.clearTimeout(timer)
    }
  }, [])
}

function FearPool() {
  const fear = useStore((s) => s.fear)
  return (
    <div className="ps-fear" aria-label={`Paura del GM: ${fear}`}>
      <span>Paura</span>
      <Pips max={MAX_FEAR} filled={fear} kind="fear" round big title="Paura" />
      <b>{fear}</b>
    </div>
  )
}

function Scene({ settings: s, campaign }: { settings: PlayerScreenSettings; campaign: Campaign }) {
  const key = s.image === 'map' ? campaign.mapKey : s.image === 'handout' ? s.handoutKey : s.image === 'portrait' ? s.portraitKey ?? null : null
  const { url } = useBlobUrl(key)
  return (
    <section className="ps-scene">
      {s.sceneTitle && <h2>{s.sceneTitle}</h2>}
      {s.sceneText && (
        <div className="ps-text">
          {s.sceneText.split(/\n{2,}/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {url && (
        <div className="ps-image map-wrap">
          <img src={url} alt={s.image === 'map' ? 'Mappa della campagna' : s.image === 'portrait' ? `Ritratto di ${s.portraitName || 'un personaggio'}` : 'Immagine della scena'} />
          {s.image === 'portrait' && s.portraitName && <span className="ps-portrait-name">{s.portraitName}</span>}
          {s.image === 'map' && <MapPointerMarker key={s.mapPointer?.id} settings={s} mapKey={campaign.mapKey} />}
          {s.image === 'map' &&
            s.showPins &&
            visiblePins(campaign.pins).map((p) => (
              <span key={p.id} className="map-pin" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                {p.label}
              </span>
            ))}
        </div>
      )}
    </section>
  )
}

function conditionNames(list: Condition[]): string[] {
  return list.map((c) => CONDITIONS.find((x) => x.key === c)?.name ?? c)
}

function PartyCard({ pc }: { pc: PC }) {
  const stats = pcStats(pc)
  const cls = classInfo(pc.classId)
  const state = pc.dead ? 'Morto' : pc.unconscious ? 'Privo di sensi' : pc.hpMarked >= pc.hpMax ? 'Ultimo PF' : null
  return (
    <article className={`ps-pc ${pc.dead || pc.unconscious ? 'down' : ''}`}>
      <div className="row between">
        <h3>{pc.name}</h3>
        <small className="muted">
          {cls.name} · liv. {pc.level}
        </small>
      </div>
      <div className="ps-tracks">
        <span>PF</span>
        <Pips max={pc.hpMax} filled={pc.hpMarked} kind="hp" title="Punti Ferita" />
        <span>Stress</span>
        <Pips max={pc.stressMax} filled={pc.stressMarked} kind="stress" title="Stress" />
        <span>Speranza</span>
        <Pips max={Math.max(6, hopeMax(pc))} filled={pc.hope} kind="hope" round disabledFrom={hopeMax(pc)} title="Speranza" />
        {stats.armorScore > 0 && (
          <>
            <span>Armatura</span>
            <Pips max={stats.armorScore} filled={pc.armorMarked} kind="armor" title="Caselle Armatura" />
          </>
        )}
      </div>
      <div className="row tight">
        <span className="tag">Evasione {stats.evasion}</span>
        <span className="tag">
          Soglie {stats.major}/{stats.severe}
        </span>
        {pc.classState?.cloaked && <span className="tag cond">Ammantato</span>}
        {classFlight(pc) && <span className="tag cond">In volo</span>}
        {conditionNames(conditionsOf(pc).filter((c) => !(c === 'hidden' && pc.classState?.cloaked))).map((c) => (
          <span key={c} className="tag cond">
            {c}
          </span>
        ))}
        {state && <span className="tag danger">{state}</span>}
        {pc.beastform && <span className="tag hope wrap">Forma Bestiale: {pc.beastform.name}</span>}
      </div>
      {pc.companion && isBeastbound(pc) && (
        <div className="row tight ps-companion">
          <span>{pc.companion.name || 'Compagno'} · Stress</span>
          <Pips max={companionStressMax(pc.companion)} filled={pc.companion.stressMarked} kind="stress" title={`Stress di ${pc.companion.name || 'compagno'}`} />
          {pc.companion.away && <span className="tag warn">fuori scena</span>}
        </div>
      )}
    </article>
  )
}

function LastRollBox() {
  const roll = useStore((s) => s.lastRoll)
  if (!roll) return null
  return (
    <section className={`ps-roll ${roll.kind}`}>
      <small className="muted">
        Ultimo tiro{roll.reaction ? ' (reazione)' : ''} · {roll.who}
      </small>
      <div className="row">
        <span className="die hope">{roll.hope}</span>
        <span className="die fear">{roll.fear}</span>
        <b className="ps-total">{roll.total}</b>
      </div>
      <b>{roll.label}</b>
    </section>
  )
}

function Countdowns() {
  const ids = useStore((s) => s.playerScreen.countdownIds)
  const countdowns = useStore((s) => s.countdowns)
  const visible: Countdown[] = countdowns.filter((c) => ids.includes(c.id))
  if (visible.length === 0) return null
  return (
    <section className="ps-countdowns">
      {visible.map((c) => (
        <div key={c.id} className="ps-countdown">
          <small>{c.name}</small>
          <b>{c.current}</b>
          <Pips max={Math.min(c.start, 20)} filled={Math.min(c.current, 20)} kind="fear" round title={c.name} />
        </div>
      ))}
    </section>
  )
}

function adversaryState(a: AdversaryInstance): { label: string; tone: string } {
  if (a.defeated || a.hpMarked >= a.template.hp) return { label: 'sconfitto', tone: 'muted' }
  if (a.hpMarked === 0) return { label: 'illeso', tone: 'ok' }
  if (a.hpMarked * 2 < a.template.hp) return { label: 'ferito', tone: 'warn' }
  return { label: 'gravemente ferito', tone: 'danger' }
}

/** PNG con caratteristiche condivise dal GM: nome e caratteristiche, mai le note */
function SharedNpcs() {
  const shared = useStore((s) => s.campaign.npcs ?? NO_NPCS).filter((n) => n.shared && n.features.length > 0)
  if (shared.length === 0) return null
  return (
    <section className="ps-adversaries">
      <h3>PNG</h3>
      <div className="stack tight">
        {shared.map((npc) => (
          <div key={npc.id} className="stack tight">
            <b>
              {npc.name}
              {npc.ally ? ' (alleato)' : ''}
            </b>
            {npc.features.map((f) => (
              <small key={f.id}>
                <b>{f.name}</b> [{dieLabel(f)}] — {f.choice ? `Scelta: ${f.choice} ` : ''}Innesco: {f.trigger} Effetto: {f.effect}
              </small>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function Stage() {
  const combat = useStore((s) => s.combat)
  const pcs = usePcsInPlay()
  const ps = useStore((s) => s.playerScreen)
  const stage = combat?.stage
  if (!combat || !stage || ps.showStage === false) return null
  const nameOf = (id: string) => pcs.find((p) => p.id === id)?.name ?? (ps.adversaries !== 'none' ? combat.adversaries.find((a) => a.id === id && !a.defeated)?.label : undefined)
  return (
    <section className="ps-adversaries">
      <h3>Chi è dove</h3>
      <div className="stage">
        {stage.zones.map((z) => {
          const here = Object.keys(stage.where)
            .filter((id) => stage.where[id] === z.id)
            .map((id) => ({ id, name: nameOf(id), fighting: stage.engaged.some(([a, b]) => a === id || b === id), flying: stage.airborne?.includes(id) }))
            .filter((x) => x.name)
          return (
            <div key={z.id} className="stage-zone">
              <b>{z.name}</b>
              {z.feature && <small className="muted">{z.feature}</small>}
              {here.map((x) => (
                <span key={x.id}>
                  {x.name}
                  {x.fighting && <> <Icon name="session-encounter" label="In mischia" /></>}
                  {x.flying ? ' · In volo' : ''}
                </span>
              ))}
            </div>
          )
        })}
      </div>
      {Object.entries(stage.ranges ?? {}).map(([key, range]) => {
        const pair = parseRangeKey(key)
        if (!pair) return null
        const first = nameOf(pair[0])
        const second = nameOf(pair[1])
        return first && second ? <small key={key}>{first} ↔ {second}: {rangeLabel(range)}</small> : null
      })}
    </section>
  )
}

function Adversaries() {
  const combat = useStore((s) => s.combat)
  const mode = useStore((s) => s.playerScreen.adversaries)
  if (!combat || combat.adversaries.length === 0) return null
  return (
    <section className="ps-adversaries">
      <h3>{combat.name}</h3>
      <div className="row">
        {combat.adversaries.map((a) => {
          const st = adversaryState(a)
          return (
            <span key={a.id} className={`ps-adv ${a.defeated ? 'defeated' : ''}`}>
              <b>{a.label}</b>
              {isHomebrewAdversary(a.template) && <span className="tag">homebrew</span>}
              {mode === 'status' && <span className={`tag ${st.tone}`}>{st.label}</span>}
              {conditionNames(a.conditions).map((c) => (
                <span key={c} className="tag cond">
                  {c}
                </span>
              ))}
            </span>
          )
        })}
      </div>
    </section>
  )
}
