import { useRef, useState } from 'react'
import { activeAdventure, findScene, neighbourScene, sceneCount } from '../../rules/adventure.ts'
import { useStore } from '../../store/useStore.ts'
import { useAdventureDoc } from './adventureHooks.ts'
import { ReadAloudList, SceneTools } from './SceneParts.tsx'
import { EnvironmentAtTable } from './EnvironmentAtTable.tsx'
import { useSceneActions } from './adventureHooks.ts'
import type { AdventureScene } from '../../types.ts'
import type { AdventureBestiary } from '../../rules/adventure.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

/** Riquadro della vista Sessione: la scena corrente dell'avventura attiva, con gli strumenti per il tavolo */
export function CurrentScene({ onOpen }: { onOpen: () => void }) {
  const link = useStore((s) => activeAdventure(s.campaign))
  const { updateCampaignAdventure, toggleAdventureScenePlayed } = useStore.getState()
  const doc = useAdventureDoc(link?.adventureId)
  if (!link) return null

  if (doc === undefined) return <section className="panel"><small className="muted">{t('Caricamento di «{title}', { title: link.title })}»…</small></section>
  if (doc === null)
    return (
      <section className="panel row between">
        <small className="muted">{t('Il documento di «{title}» non è in questo browser.', { title: link.title })}</small>
        <button className="small" onClick={onOpen}>
          {t('Apri l’avventura')}
        </button>
      </section>
    )

  const current = findScene(doc, link.currentSceneId)
  const next = neighbourScene(doc, link.currentSceneId, 1)
  const prev = neighbourScene(doc, link.currentSceneId, -1)
  const total = sceneCount(doc)
  const go = (id: string | undefined) => id && updateCampaignAdventure(link.adventureId, { currentSceneId: id })

  return (
    <section className="panel stack">
      <div className="row between">
        <div className="stack tight">
          <small className="muted">
            {link.title}
            {current ? t(' · {partTitle} · scena {n} di {total}', { partTitle: current.partTitle, n: current.index + 1, total }) : ''}
          </small>
          <h3 style={{ margin: 0 }}>{current ? current.scene.title : t('Nessuna scena corrente')}</h3>
        </div>
        <span className="row tight">
          <button className="small" disabled={!prev} onClick={() => go(prev?.id)} aria-label={t('Scena precedente')}>
            <Icon name="previous" />
          </button>
          {current && (
            <button
              className="small"
              onClick={() => {
                if (!link.playedSceneIds.includes(current.scene.id)) toggleAdventureScenePlayed(link.adventureId, current.scene.id, current.scene.title)
                go(next?.id)
              }}
            >
              {next ? <>{t('Giocata, avanti')}{' '}<Icon name="forward" /></> : t('Segna come giocata')}
            </button>
          )}
          {!current && next && (
            <button className="small" onClick={() => go(next.id)}>
              {t('Inizia dalla prima scena')}
            </button>
          )}
          <button className="small ghost" onClick={onOpen}>
            {t('Apri l’avventura')}
          </button>
        </span>
      </div>
      {current && (
        <>
          <CurrentSceneTabs
            key={current.scene.id}
            scene={current.scene}
            notes={link.sceneNotes[current.scene.id]}
            bestiary={doc.bestiary}
          />
        </>
      )}
    </section>
  )
}

function CurrentSceneTabs({ scene, notes, bestiary }: { scene: AdventureScene; notes?: string; bestiary?: AdventureBestiary }) {
  const [showEnvironment, setShowEnvironment] = useState(true)
  const environmentRef = useRef<HTMLElement>(null)
  const { environment } = useSceneActions(scene, bestiary)
  const revealEnvironment = () => {
    setShowEnvironment(true)
    requestAnimationFrame(() => {
      environmentRef.current?.focus({ preventScroll: true })
      environmentRef.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  return (
    <div className="stack">
      {environment && (
        <div className="row tight">
          <button className="small" aria-expanded={showEnvironment} onClick={() => setShowEnvironment((open) => !open)}>
            {showEnvironment ? t('Nascondi ambiente') : t('Mostra ambiente')} · {environment.name}
          </button>
        </div>
      )}
      <div className={`scene-with-environment ${environment && showEnvironment ? 'has-environment' : ''}`}>
        <div className="stack scene-primary">
          <ReadAloudList scene={scene} limit={2} />
          <SceneTools scene={scene} bestiary={bestiary} onEnvironmentClick={revealEnvironment} />
          {notes && <small className="muted" style={{ whiteSpace: 'pre-line' }}>{t('Appunti: {notes}', { notes })}</small>}
        </div>
        {environment && showEnvironment && <aside ref={environmentRef} tabIndex={-1} className="scene-environment" aria-label={t('Ambiente affiancato: {name}', { name: environment.name })}><EnvironmentAtTable environment={environment} /></aside>}
      </div>
    </div>
  )
}
