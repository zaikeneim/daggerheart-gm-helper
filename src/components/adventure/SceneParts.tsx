import { TRAITS } from '../../rules/constants.ts'
import type { AdventureScene } from '../../types.ts'
import { useSceneActions } from './adventureHooks.ts'
import { Icon } from '../ui/Icon.tsx'
import type { AdventureBestiary } from '../../rules/adventure.ts'
import { t } from '../../i18n/i18n.ts'

const traitName = (label: string) => (label === 'Difficulty' ? t('Difficoltà') : (TRAITS.find((trait) => trait.nameEn === label)?.name ?? label))

/** Testi da leggere, ciascuno con il pulsante per lo schermo dei giocatori */
export function ReadAloudList({ scene, limit }: { scene: AdventureScene; limit?: number }) {
  const { show, isShown } = useSceneActions(scene)
  if (scene.readAloud.length === 0) return null
  const all = scene.readAloud.join('\n\n')
  const shown = limit ? scene.readAloud.slice(0, limit) : scene.readAloud
  return (
    <div className="stack tight">
      <div className="row between">
        <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.055em', fontSize: '0.9rem' }}>
          <span aria-hidden="true" style={{ color: 'var(--ok)', display: 'inline-flex' }}><Icon name="book" /></span>
          {t('Da leggere ai giocatori')}
        </h4>
        {scene.readAloud.length > 1 && (
          <button className="small ghost" onClick={() => show(all)}>
            {isShown(all) ? <>{t('Sullo schermo')}{' '}<Icon name="check" /></> : t('Mostra tutto sullo schermo')}
          </button>
        )}
      </div>
      {shown.map((p, i) => (
        <div key={i} className="callout adventure-read-aloud">
          <p style={{ margin: 0 }}>{p}</p>
          <button className="small ghost" onClick={() => show(p)}>
            {isShown(p) ? <>{t('Sullo schermo')}{' '}<Icon name="check" /></> : t('Mostra sullo schermo giocatori')}
          </button>
        </div>
      ))}
      {limit && scene.readAloud.length > limit && <small className="muted">{t('Altri {n} testi nella scheda dell’avventura.', { n: scene.readAloud.length - limit })}</small>}
    </div>
  )
}

/** Difficoltà, avversari e ambiente in scena, conti alla rovescia */
export function SceneTools({ scene, bestiary, onEnvironmentClick }: { scene: AdventureScene; bestiary?: AdventureBestiary; onEnvironmentClick?: () => void }) {
  const { adversaries, environment, problem, beginCombat, countOf, isCountdownOpen, openCountdown } = useSceneActions(scene, bestiary)
  if (scene.difficulties.length === 0 && adversaries.length === 0 && !environment && scene.countdowns.length === 0 && !problem) return null
  return (
    <div className="stack tight">
      {scene.difficulties.length > 0 && (
        <div className="row tight">
          <small className="muted">{t('Difficoltà:')}</small>
          {scene.difficulties.map((d) => (
            <span key={`${d.label}${d.value}`} className="tag">
              {traitName(d.label)} {d.value}
            </span>
          ))}
        </div>
      )}
      {(adversaries.length > 0 || environment) && (
        <div className="row tight">
          <small className="muted">{t('In scena:')}</small>
          {adversaries.map((a) => (
            <span key={a.id} className="tag fear">
              {scene.encounter ? t('{countOf}× ', { countOf: countOf(a.id, a.type) }) : ''}
              {a.name}
            </span>
          ))}
          {environment && (onEnvironmentClick ? (
            <button type="button" className="small ghost tag" onClick={onEnvironmentClick} title={t('Apri i dettagli dell’ambiente')} style={{ color: 'var(--ok)', borderColor: 'var(--ok-border)' }}>
              <Icon name="session-environment" />
              {environment.name}
            </button>
          ) : <span className="tag">{environment.name}</span>)}
          {adversaries.length > 0 && (
            <button className="small" disabled={!!problem} onClick={beginCombat} title={problem ?? (scene.encounter ? t('Con le creature indicate dall’avventura') : undefined)}>
              {scene.encounter ? t('Avvia lo scontro preparato') : t('Avvia scontro')}
            </button>
          )}
        </div>
      )}
      {problem && <small role="status">{t('{problem} Correggi i riferimenti prima di avviare lo scontro.', { problem })}</small>}
      {scene.countdowns.map((c) => {
        const open = isCountdownOpen(c.name)
        return (
          <div key={c.name} className="row tight">
            <small>
              {t('Conto alla rovescia')}{' '}<b>{c.name}</b> ({c.start}){c.kind === 'progress' ? t(' · progresso') : c.kind === 'consequence' ? t(' · conseguenza') : ''}
            </small>
            <button className="small" disabled={open} onClick={() => openCountdown(c)}>
              {open ? t('Già aperto') : t('Apri')}
            </button>
          </div>
        )
      })}
    </div>
  )
}
