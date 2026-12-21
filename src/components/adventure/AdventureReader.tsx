import { lazy, Suspense, useRef, useState } from 'react'
import { bestiaryFor, findScene, locationFromAdventure, neighbourScene, npcFromAdventure, sceneList } from '../../rules/adventure.ts'
import { nameKey } from '../../rules/compendiumMatch.ts'
import { renamePart, type EntryListKey } from '../../rules/adventureEdit.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { Adventure, AdventureEntry, AdventureScene, CampaignAdventure, EnvironmentTemplate } from '../../types.ts'
import { Empty, Field, Modal } from '../common.tsx'
import { Icon } from '../ui/Icon.tsx'
import { SceneLegend, SceneSymbol } from '../SceneSymbols.tsx'
import { sceneNoteVisual } from '../../data/sceneSymbols.ts'
import { AdventureMetaEditor, type ApplyEdit, CommitInput, EntryEditor, SceneEditor } from './AdventureEditor.tsx'
import { AdventureText } from './AdventureText.tsx'
import { addPregensToParty } from './adventureHooks.ts'
import { PregenModePicker, PregenSummary } from './PregenPanel.tsx'
import { ReadAloudList, SceneTools } from './SceneParts.tsx'
import type { PregenMode } from '../../rules/pregen.ts'
import { MentionTextarea } from '../mentions/Mentions.tsx'
import { EnvironmentAtTable } from './EnvironmentAtTable.tsx'
import { TablePortraitsButton } from '../TablePortraitsButton.tsx'
import { GroupedTabs } from '../ui/GroupedTabs.tsx'
import { t } from '../../i18n/i18n.ts'

type Tab = 'scenes' | 'readiness' | 'environments' | 'premise' | 'pregens' | 'cast' | 'locations' | 'factions' | 'rules' | 'epilogues' | 'rewards' | 'appendix'
const AdventureReadiness = lazy(() => import('./AdventureReadiness.tsx').then((m) => ({ default: m.AdventureReadiness })))

/** Dalle 6 scene in su l'indice ha la ricerca */
const SCENE_SEARCH_FROM = 6

/** Parole minuscole senza accenti, per cercare nelle scene */
function foldWords(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** Schede del lettore per compito: cosa serve al tavolo, il mondo dell'avventura, i materiali */
const READER_GROUPS: { label: string; keys: Tab[] }[] = [
  { label: t('Al tavolo'), keys: ['scenes', 'environments', 'readiness'] },
  { label: t('Mondo'), keys: ['cast', 'locations', 'factions'] },
  { label: t('Materiali'), keys: ['premise', 'pregens', 'rules', 'epilogues', 'rewards', 'appendix'] },
]

/**
 * Lettore di un'avventura importata: scene con strumenti per il tavolo e schede di consultazione.
 * Con `edit` è in modifica: titoli, paragrafi, scene e collegamenti si correggono sul posto.
 */
/** Segno della scena (▶ in corso, ✓ giocata): il simbolo è nascosto, lo stato si legge a parole */
function SceneState({ link, sceneId, title }: { link: CampaignAdventure; sceneId: string; title: string }) {
  const current = link.currentSceneId === sceneId
  const played = link.playedSceneIds.includes(sceneId)
  return (
    <>
      {current ? <Icon name="forward" /> : played ? <Icon name="check" /> : <span aria-hidden>·</span>} {title}
      {(current || played) && <span className="sr-only">{current ? t(' (in corso)') : t(' (giocata)')}</span>}
    </>
  )
}

export function AdventureReader({ adventure, link, edit, onEdit }: { adventure: Adventure; link: CampaignAdventure; edit?: ApplyEdit | null; onEdit?: () => void }) {
  const [tab, setTab] = useState<Tab>('scenes')
  const [selectedId, setSelectedId] = useState<string | null>(link.currentSceneId ?? sceneList(adventure)[0]?.scene.id ?? null)
  const [showEnvironment, setShowEnvironment] = useState(true)
  // ricerca nell'indice delle scene: titolo, testo da leggere e note del GM
  const [sceneQuery, setSceneQuery] = useState('')
  const allScenes = sceneList(adventure).map((x) => x.scene)
  const sceneCount = allScenes.length
  const words = foldWords(sceneQuery)
  const visible = new Set(allScenes.filter((sc) => words.every((w) => foldWords([sc.title, ...sc.readAloud, sc.gmText].join(' ')).some((x) => x.includes(w)))).map((sc) => sc.id))
  const environmentRef = useRef<HTMLElement>(null)
  const revealEnvironment = () => {
    setShowEnvironment(true)
    requestAnimationFrame(() => {
      environmentRef.current?.focus({ preventScroll: true })
      environmentRef.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  const selected = findScene(adventure, selectedId)
  const environmentsInLibrary = useStore((s) => s.environments)
  const environments = bestiaryFor(adventure, { adversaries: [], environments: environmentsInLibrary }).environments
  const environmentById = new Map(environments.map((environment) => [environment.id, environment]))

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'scenes', label: t('Scene') },
    { key: 'readiness', label: t('Prontezza') },
    { key: 'environments', label: t('Ambienti'), count: environments.length },
    { key: 'premise', label: t('Premessa') },
    { key: 'pregens', label: t('Pregenerati'), count: adventure.pregens?.length ?? 0 },
    { key: 'cast', label: t('PNG'), count: adventure.cast.length },
    { key: 'locations', label: t('Luoghi'), count: adventure.locations.length },
    { key: 'factions', label: t('Fazioni'), count: adventure.factions?.length ?? 0 },
    { key: 'rules', label: t('Regole'), count: adventure.rules.length },
    { key: 'epilogues', label: t('Epiloghi'), count: adventure.epilogues.length },
    { key: 'rewards', label: t('Ricompense'), count: adventure.rewards.length },
    { key: 'appendix', label: t('Appendice'), count: adventure.appendix.length },
  ]

  const entries = (key: EntryListKey, list: AdventureEntry[]) => (edit ? <EntryEditor adventure={adventure} list={key} entries={list} apply={edit} /> : <EntryList entries={list} />)

  return (
    <div className="stack">
      {edit && <AdventureMetaEditor adventure={adventure} apply={edit} />}
      <div className="row between">
        <GroupedTabs
          groups={READER_GROUPS.map((g) => ({
            label: g.label,
            tabs: tabs
              .filter((item) => g.keys.includes(item.key) && (item.count === undefined || item.count > 0))
              .map((item) => ({ key: item.key, label: `${item.label}${item.count !== undefined ? ` (${item.count})` : ''}` })),
          }))}
          active={tab}
          onSelect={setTab}
          label={t('Sezioni dell’avventura')}
        />
        <TablePortraitsButton />
      </div>

      {tab === 'scenes' && (
        <div className="split">
          <nav className="panel stack tight adventure-index" aria-label={t('Scene dell’avventura')}>
            {sceneCount >= SCENE_SEARCH_FROM && (
              <input type="search" value={sceneQuery} onChange={(e) => setSceneQuery(e.target.value)} placeholder={t('Cerca nelle scene…')} aria-label={t('Cerca nelle scene')} />
            )}
            {sceneQuery.trim() && visible.size === 0 && <small className="muted">{t('Nessuna scena con queste parole.')}</small>}
            {adventure.parts
              .filter((p) => edit || p.scenes.some((s) => visible.has(s.id)))
              .map((p) =>
                edit ? (
                  <div key={p.id} className="stack tight">
                    <CommitInput label={t('Titolo della parte')} value={p.title} onCommit={(item) => edit(renamePart(adventure, p.id, item))} />
                {p.scenes.map((s) => {
                  const environment = environmentById.get(s.encounter?.environmentId ?? s.environmentId ?? '')
                  return (
                    <div key={s.id} className="row tight adventure-scene-link-row">
                      <button className={`small ghost adventure-scene-link ${s.id === selectedId ? 'active' : ''}`} aria-current={s.id === selectedId ? 'true' : undefined} onClick={() => setSelectedId(s.id)}>
                        <SceneState link={link} sceneId={s.id} title={s.title} />
                      </button>
                      {environment && (
                        <button
                          className={`small ghost adventure-environment-link ${s.id === selectedId && showEnvironment ? 'active' : ''}`}
                          aria-label={t('Apri ambiente {name} nella scena {title}', { name: environment.name, title: s.title })}
                          aria-pressed={s.id === selectedId && showEnvironment}
                          onClick={() => { setSelectedId(s.id); revealEnvironment() }}
                        >
                          {environment.name}
                        </button>
                      )}
                    </div>
                  )
                })}
                  </div>
                ) : (
                  // aperta per default e richiudibile; una ricerca la riapre (chiave nuova)
                  <details key={sceneQuery.trim() ? `${p.id}-ricerca` : p.id} className="adventure-part" open>
                    <summary>
                      <b>{p.title}</b> <small className="muted">{p.scenes.filter((s) => link.playedSceneIds.includes(s.id)).length}/{p.scenes.length}</small>
                    </summary>
                    <div className="stack tight">
                {p.scenes.filter((s) => visible.has(s.id)).map((s) => {
                  const environment = environmentById.get(s.encounter?.environmentId ?? s.environmentId ?? '')
                  return (
                    <div key={s.id} className="row tight adventure-scene-link-row">
                      <button className={`small ghost adventure-scene-link ${s.id === selectedId ? 'active' : ''}`} aria-current={s.id === selectedId ? 'true' : undefined} onClick={() => setSelectedId(s.id)}>
                        <SceneState link={link} sceneId={s.id} title={s.title} />
                      </button>
                      {environment && (
                        <button
                          className={`small ghost adventure-environment-link ${s.id === selectedId && showEnvironment ? 'active' : ''}`}
                          aria-label={t('Apri ambiente {name} nella scena {title}', { name: environment.name, title: s.title })}
                          aria-pressed={s.id === selectedId && showEnvironment}
                          onClick={() => { setSelectedId(s.id); revealEnvironment() }}
                        >
                          {environment.name}
                        </button>
                      )}
                    </div>
                  )
                })}
                    </div>
                  </details>
                ),
              )}
            {adventure.parts.length === 0 && <small className="muted">{t('Nessuna scena riconosciuta: il testo è in Premessa e Appendice.')}</small>}
          </nav>
          {selected ? (() => {
            const environment = environmentById.get(selected.scene.encounter?.environmentId ?? selected.scene.environmentId ?? '')
            return (
              <div className="stack">
                {environment && (
                  <div className="row tight">
                    <button className="small" aria-expanded={showEnvironment} onClick={() => setShowEnvironment((open) => !open)}>{showEnvironment ? t('Nascondi ambiente') : t('Mostra ambiente')} · {environment.name}</button>
                  </div>
                )}
                <div className={`scene-with-environment ${environment && showEnvironment ? 'has-environment' : ''}`}>
                  <div className="scene-primary">
                    {edit ? (
                      <SceneEditor key={selected.scene.id} adventure={adventure} link={link} scene={selected.scene} partTitle={selected.partTitle} onSelect={setSelectedId} apply={edit} />
                    ) : (
                      <SceneView key={selected.scene.id} adventure={adventure} link={link} scene={selected.scene} partTitle={selected.partTitle} onSelect={setSelectedId} onOpenEnvironment={revealEnvironment} onEditEnvironment={onEdit} />
                    )}
                  </div>
                  {environment && showEnvironment && <aside ref={environmentRef} tabIndex={-1} className="scene-environment" aria-label={t('Ambiente affiancato: {name}', { name: environment.name })}><EnvironmentAtTable environment={environment} /></aside>}
                </div>
              </div>
            )
          })() : <Empty>{t('Scegli una scena.')}</Empty>}
        </div>
      )}

      {tab === 'environments' && <AdventureEnvironmentList title={adventure.title} environments={environments} />}
      {tab === 'readiness' && <Suspense fallback={<p role="status">{t('Caricamento dei controlli…')}</p>}><AdventureReadiness adventure={adventure} link={link} onScene={(id) => { setSelectedId(id); setTab('scenes') }} /></Suspense>}

      {tab === 'premise' && (
        <section className="panel stack reading">
          {adventure.subtitle && <small className="muted">{adventure.subtitle}</small>}
          <div className="row tight">
            {adventure.meta.partySize && <span className="tag">{t('{partySize} PG', { partySize: adventure.meta.partySize })}</span>}
            {adventure.meta.level && <span className="tag">{t('livello {level}', { level: adventure.meta.level })}</span>}
            {adventure.meta.tier && <span className="tag">{t('Tier {tier}', { tier: adventure.meta.tier })}</span>}
            {adventure.meta.sessions && <span className="tag">{t('{sessions} sessioni', { sessions: adventure.meta.sessions })}</span>}
            {adventure.meta.tone && <span className="tag">{adventure.meta.tone}</span>}
          </div>
          <AdventureText text={adventure.premise} />
          {adventure.gmTruth && (
            <div className="callout fear">
              <b>{t('Solo per il GM')}</b>
              <AdventureText text={adventure.gmTruth} />
            </div>
          )}
          {(adventure.safety.contentNotes || adventure.safety.questions.length > 0) && (
            <>
              <h4>{t('Sicurezza e sessione zero')}</h4>
              <AdventureText text={adventure.safety.contentNotes} />
              {adventure.safety.questions.length > 0 && (
                <ul>
                  {adventure.safety.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'rules' && (
        <section className="stack">
          {adventure.rules.map((r) => (
            <article key={r.id} className="panel stack tight reading">
              <h4>{r.title}</h4>
              <AdventureText text={r.text} />
            </article>
          ))}
        </section>
      )}

      {tab === 'pregens' && <PregenList adventure={adventure} />}
      {tab === 'cast' && (
        <>
          {!edit && <ToCampaign adventure={adventure} kind="npcs" />}
          {entries('cast', adventure.cast)}
        </>
      )}
      {tab === 'factions' && entries('factions', adventure.factions ?? [])}
      {tab === 'locations' && (
        <>
          {!edit && <ToCampaign adventure={adventure} kind="locations" />}
          {entries('locations', adventure.locations)}
        </>
      )}
      {tab === 'epilogues' && entries('epilogues', adventure.epilogues)}
      {tab === 'rewards' && entries('rewards', adventure.rewards)}
      {tab === 'appendix' && entries('appendix', adventure.appendix)}
    </div>
  )
}

function AdventureEnvironmentList({ title, environments }: { title: string; environments: EnvironmentTemplate[] }) {
  const kindLabel = { Exploration: t('Esplorazione'), Social: t('Contesto sociale'), Traversal: t('Attraversamento'), Event: t('Evento') } as const
  return (
    <section className="stack" aria-label={t('Ambienti di {title}', { title })}>
      <p className="muted">{t('Ambienti raccolti da «{title}». Apri una scheda per consultare descrizione e caratteristiche durante la narrazione.', { title })}</p>
      {environments.map((environment) => (
        <details key={environment.id} className="panel">
          <summary className="row tight" style={{ cursor: 'pointer' }}>
            <b>{environment.name}</b>
            <span className="tag">{t('Rango {tier}', { tier: environment.tier })}</span>
            <span className="tag">{kindLabel[environment.type]}</span>
            {environment.difficulty !== null && <span className="tag">{t('Difficoltà {difficulty}', { difficulty: environment.difficulty })}</span>}
          </summary>
          <div style={{ marginTop: '0.75rem' }}><EnvironmentAtTable environment={environment} embedded /></div>
        </details>
      ))}
      {environments.length === 0 && <p className="muted">{t('Questa avventura non ha ambienti associati.')}</p>}
    </section>
  )
}

function EntryList({ entries }: { entries: AdventureEntry[] }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const shown = needle ? entries.filter((e) => `${e.name} ${e.tag} ${e.text}`.toLowerCase().includes(needle)) : entries
  return (
    <section className="stack">
      {entries.length > 4 && <input placeholder={t('Cerca…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Cerca')} style={{ maxWidth: 320 }} />}
      {shown.map((e) => (
        <article key={e.id} className="panel stack tight reading">
          {(e.name || e.tag) && (
            <div className="row tight">
              {e.name && <b>{e.name}</b>}
              {e.tag && <span className="muted">— {e.tag}</span>}
            </div>
          )}
          <AdventureText text={e.text} />
        </article>
      ))}
      {shown.length === 0 && <Empty>{t('Nessun risultato.')}</Empty>}
    </section>
  )
}

function SceneView({
  adventure,
  link,
  scene,
  partTitle,
  onSelect,
  onOpenEnvironment,
  onEditEnvironment,
}: {
  adventure: Adventure
  link: CampaignAdventure
  scene: AdventureScene
  partTitle: string
  onSelect: (id: string) => void
  onOpenEnvironment: () => void
  onEditEnvironment?: () => void
}) {
  const { updateCampaignAdventure, toggleAdventureScenePlayed, setAdventureSceneNote } = useStore.getState()
  const [legendOpen, setLegendOpen] = useState(false)
  const prev = neighbourScene(adventure, scene.id, -1)
  const next = neighbourScene(adventure, scene.id, 1)
  const isCurrent = link.currentSceneId === scene.id
  const played = link.playedSceneIds.includes(scene.id)

  return (
    <section className="panel stack reading">
      <div className="row between">
        <div className="stack tight">
          <small className="muted">{partTitle}</small>
          <h3 style={{ margin: 0 }}>{scene.title}</h3>
        </div>
        <span className="row tight">
          <button className="small ghost" onClick={() => setLegendOpen(true)} aria-haspopup="dialog" title={t('Significato dei simboli nelle sezioni della scena')}>
            <Icon name="book" />{' '}{t('Legenda')}
          </button>
          <button className="small" disabled={!prev} onClick={() => prev && onSelect(prev.id)} aria-label={t('Scena precedente')}>
            <Icon name="previous" />
          </button>
          <button className="small" disabled={!next} onClick={() => next && onSelect(next.id)} aria-label={t('Scena successiva')}>
            <Icon name="forward" />
          </button>
        </span>
      </div>
      <div className="row tight">
        <button className={`small ${isCurrent ? 'active' : ''}`} disabled={isCurrent} onClick={() => updateCampaignAdventure(adventure.id, { currentSceneId: scene.id })}>
          {isCurrent ? t('Scena corrente') : t('Imposta come scena corrente')}
        </button>
        <button className="small" onClick={() => toggleAdventureScenePlayed(adventure.id, scene.id, scene.title)}>
          {played ? <><Icon name="check" />{' '}{t('Giocata (annulla)')}</> : t('Segna come giocata')}
        </button>
      </div>

      <ReadAloudList scene={scene} />
      <SceneTools scene={scene} bestiary={adventure.bestiary} onEnvironmentClick={onOpenEnvironment} />
      {onEditEnvironment && <button className="small ghost" onClick={onEditEnvironment}>{t('Modifica ambiente della scena…')}</button>}

      <AdventureSceneNotes text={scene.gmText} />

      <Field label={t('Appunti del GM per questa scena')}>
        <MentionTextarea rows={3} value={link.sceneNotes[scene.id] ?? ''} onChange={(v) => setAdventureSceneNote(adventure.id, scene.id, v)} aria-label={t('Appunti del GM per questa scena')} />
      </Field>
      {legendOpen && (
        <Modal title={t('Legenda dei simboli della scena')} onClose={() => setLegendOpen(false)} wide>
          <p className="muted" style={{ margin: 0 }}>{t('Icone e colori aiutano a riconoscere al volo le parti della scena. Le sezioni vuote vengono omesse.')}</p>
          <SceneLegend />
        </Modal>
      )}
    </section>
  )
}

interface AdventureSceneNoteBlock {
  heading: string | null
  text: string
  isGmOnly: boolean
}

/** Distingue le intestazioni narrative dalle note GM senza cambiare il testo importato. */
export function AdventureSceneNotes({ text }: { text: string }) {
  const blocks: AdventureSceneNoteBlock[] = []
  let plain: string[] = []
  let heading: string | null = null
  let body: string[] = []
  let isGmOnly = false

  const flushPlain = () => {
    if (plain.some((line) => line.trim())) blocks.push({ heading: null, text: plain.join('\n').trim(), isGmOnly: false })
    plain = []
  }
  const flushSection = () => {
    const content = body.join('\n').trim()
    if (heading && content) blocks.push({ heading, text: content, isGmOnly })
    body = []
    heading = null
    isGmOnly = false
  }

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    const match = trimmed.match(/^(?:[-•]\s*)?(?:#{1,6}\s*)?(?:\*\*)?([^:\n]{1,64}?)(?:\*\*)?:\s*(.*)$/)
    const bareHeading = trimmed.replace(/^(?:[-•]\s*)?(?:#{1,6}\s*)/, '').replace(/^\*\*(.*?)\*\*$/, '$1')
    const isKnownBareHeading = /^(?:che cosa chiedere ai pg|cosa chiedere ai pg|chiedi ai giocatori|parte gm|gm|porte aperte|punti fissi|se i pg vanno altrove|indizi senza tiro|mossa e conseguenza|scontro preparabile|scena facoltativa|bottino|intensita|conto alla rovescia|esiti|mappa|ambiente|ambiente attivo|uscita non violenta|fine della sessione|da leggere ai giocatori)$/i.test(bareHeading)
    if (!match && !isKnownBareHeading) {
      if (heading) body.push(line)
      else plain.push(line)
      continue
    }

    flushSection()
    flushPlain()
    heading = match ? match[1].trim().replace(/\*\*/g, '') : bareHeading
    body = match?.[2].trim() ? [match[2]] : []
    isGmOnly = /^(?:parte\s+)?gm$|solo per il gm|note del gm/i.test(heading)
  }
  flushSection()
  flushPlain()

  return (
    <div className="stack tight adventure-scene-notes">
      {blocks.map((block, index) => block.heading ? (() => {
        const visual = sceneNoteVisual(block.heading)
        const accent = block.isGmOnly ? 'var(--fear)' : visual.color
        return (
        <section key={index} className="callout stack tight adventure-scene-note" style={{ gap: '0.45rem', borderColor: 'var(--line)', borderLeftColor: accent, background: 'var(--bg-2)', padding: '0.65rem 0.8rem' }}>
          <div className="row tight" style={{ alignItems: 'center' }}>
            <SceneSymbol visual={{ ...visual, color: accent }} />
            <h4 style={{ margin: 0, color: 'var(--text)', fontSize: '0.9rem', letterSpacing: '0.055em', textTransform: 'uppercase' }}>{block.heading}</h4>
          </div>
          {block.text && <AdventureText text={block.text} />}
        </section>
        )
      })() : <AdventureText key={index} text={block.text} />)}
    </div>
  )
}

/** Pregenerati dell'avventura: scheda in sintesi, testo completo e aggiunta al gruppo */
function PregenList({ adventure }: { adventure: Adventure }) {
  const pcNames = useStore((s) => s.pcs.map((p) => p.name.toLowerCase()).join('|'))
  const hasCompendium = useStore((s) => s.domainCards.length + s.weapons.length > 0)
  const [mode, setMode] = useState<PregenMode>(hasCompendium ? 'manual' : 'document')
  const [added, setAdded] = useState<string[]>([])
  const inParty = (name: string) => pcNames.split('|').includes(name.toLowerCase())
  return (
    <section className="stack">
      <div className="panel stack tight">
        <PregenModePicker mode={mode} onChange={setMode} />
        {added.length > 0 && <small>{t('Aggiunti al gruppo: {join}', { join: added.join('; ') })}.</small>}
      </div>
      {(adventure.pregens ?? []).map((p) => (
        <article key={p.id} className="panel stack tight reading">
          <div className="row between">
            <PregenSummary p={p} />
            <button className="small" disabled={inParty(p.name)} onClick={() => setAdded((a) => [...a, ...addPregensToParty([p], mode, adventure.title)])}>
              {inParty(p.name) ? t('Già nel gruppo') : t('Aggiungi al gruppo')}
            </button>
          </div>
          {p.intro && <AdventureText text={p.intro} />}
          {p.features.length > 0 && (
            <details>
              <summary>{t('Privilegi di classe ({featuresCount})', { featuresCount: p.features.length })}</summary>
              {p.features.map((f) => (
                <p key={f.name}>
                  <b>{f.name}</b>
                  {f.tag ? t(' ({tag})', { tag: f.tag }) : ''}: {f.text}
                </p>
              ))}
            </details>
          )}
          {p.cards.length > 0 && (
            <details>
              <summary>{t('Carte della dotazione ({cardsCount})', { cardsCount: p.cards.length })}</summary>
              {p.cards.map((c) => (
                <p key={`${c.kind}-${c.name}`}>
                  <b>
                    {c.name}
                    {c.altName ? t(' ({altName})', { altName: c.altName }) : ''}
                  </b>
                  {c.level ? t(' · livello {level}', { level: c.level }) : ''}
                  {c.recallCost !== null ? t(' · recupero {recallCost}', { recallCost: c.recallCost }) : ''}: {c.text}
                </p>
              ))}
            </details>
          )}
        </article>
      ))}
    </section>
  )
}

/** PNG o luoghi dell'avventura che mancano nella campagna: si portano con un clic */
function ToCampaign({ adventure, kind }: { adventure: Adventure; kind: 'npcs' | 'locations' }) {
  const inCampaign = useStore((s) => (kind === 'npcs' ? s.campaign.npcs : s.campaign.locations))
  const source = kind === 'npcs' ? adventure.cast : adventure.locations
  const have = new Set((inCampaign ?? []).map((x) => nameKey(x.name)))
  const missing = source.filter((e) => e.name && !have.has(nameKey(e.name)))
  const label = kind === 'npcs' ? t('PNG importanti') : t('Luoghi')
  if (source.length === 0) return null
  return (
    <div className="row tight">
      {missing.length === 0 ? (
        <small className="muted">{t('Tutti già in Campagna → {label}', { label })}.</small>
      ) : (
        <>
          <button
            className="small"
            onClick={() => {
              const { campaign, setCampaign } = useStore.getState()
              if (kind === 'npcs') setCampaign({ npcs: [...(campaign.npcs ?? []), ...missing.map((e) => npcFromAdventure(e, uid('npc'), adventure.title))] })
              else setCampaign({ locations: [...(campaign.locations ?? []), ...missing.map((e) => locationFromAdventure(e, uid('loc'), adventure.title))] })
            }}
          >
            + {t('{missingCount} in Campagna → {label}', { missingCount: missing.length, label })}
          </button>
          <small className="muted">{missing.map((e) => e.name).join(', ')}</small>
        </>
      )}
    </div>
  )
}
