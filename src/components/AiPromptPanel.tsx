import { useMemo, useRef, useState } from 'react'
import { buildPrompt, contextFromState, PROMPT_KINDS, type PromptKind, type PromptLength, type PromptOptions } from '../rules/aiPrompt.ts'
import { activeAdventure, findScene } from '../rules/adventure.ts'
import { type RollOutcome } from '../rules/constants.ts'
import { useStore } from '../store/useStore.ts'
import { useAdventureDoc } from './adventure/adventureHooks.ts'
import { Icon } from './ui/Icon.tsx'
import { aiPresets, PRESET_CATEGORIES, type PresetCategory, searchPresets } from '../data/aiPresets.ts'
import { outcomeLabel } from '../i18n/labels.ts'

const OUTCOMES: RollOutcome[] = ['crit', 'successHope', 'successFear', 'failHope', 'failFear']

const PLACEHOLDER: Record<PromptKind, string> = {
  png: 'Es. la locandiera che nasconde un fuggitivo',
  luogo: 'Es. il mercato notturno sotto il ponte',
  complicazione: 'Es. scassina la porta della cripta',
  mossaPaura: 'Es. i PG stanno per fuggire con il carro',
  aggancio: 'Es. qualcosa legato alla sorella di Tabby',
  riepilogo: 'Es. metti in risalto la scelta di Rune',
  libero: 'Scrivi la tua richiesta',
}

/**
 * Spunti con l'AI senza collegamenti esterni: l'app prepara il testo con il contesto
 * della campagna e il GM lo incolla nel chatbot che preferisce.
 */
export function AiPromptPanel() {
  const campaign = useStore((s) => s.campaign)
  const pcs = useStore((s) => s.pcs)
  const combat = useStore((s) => s.combat)
  const countdowns = useStore((s) => s.countdowns)
  const log = useStore((s) => s.log)
  const fear = useStore((s) => s.fear)
  const playerScreen = useStore((s) => s.playerScreen)
  const notes = useStore((s) => s.notes)
  const setNotes = useStore((s) => s.setNotes)

  // spunti pronti dal catalogo (predefinito) o richiesta su misura
  const [source, setSource] = useState<'catalog' | 'custom'>('catalog')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<PresetCategory | ''>('')
  const [presetId, setPresetId] = useState(() => aiPresets()[0].id)
  const preset = aiPresets().find((p) => p.id === presetId) ?? aiPresets()[0]
  const results = useMemo(() => searchPresets(query, category), [query, category])
  const [kind, setKind] = useState<PromptKind>('png')
  const [details, setDetails] = useState('')
  const [outcome, setOutcome] = useState<RollOutcome>('successFear')
  const [length, setLength] = useState<PromptLength>('breve')
  const [include, setInclude] = useState<PromptOptions['include']>({ pcs: true, situation: true, history: true, notes: false, npcs: true })
  const [copied, setCopied] = useState(false)
  const [answer, setAnswer] = useState('')
  const [saved, setSaved] = useState(false)
  const promptRef = useRef<HTMLTextAreaElement>(null)

  // posizione nell'avventura attiva: solo i titoli, il testo importato non entra mai nel prompt
  const adventureLink = activeAdventure(campaign)
  const adventureDoc = useAdventureDoc(adventureLink?.adventureId)
  const found = adventureDoc ? findScene(adventureDoc, adventureLink?.currentSceneId ?? null) : null
  const partTitle = found?.partTitle ?? ''
  const sceneTitle = found?.scene.title ?? ''

  const prompt = useMemo(
    () =>
      buildPrompt(contextFromState({ campaign, pcs, combat, countdowns, log, fear, playerScreen }, sceneTitle ? { partTitle, sceneTitle } : null), {
        kind: source === 'catalog' ? 'libero' : kind,
        details: source === 'catalog' ? `${preset.ask}${details.trim() ? ` Dettagli dal GM: ${details.trim()}` : ''}` : details,
        outcome,
        length,
        include,
      }),
    [campaign, pcs, combat, countdowns, log, fear, playerScreen, partTitle, sceneTitle, kind, details, outcome, length, include, source, preset],
  )
  const kindInfo = PROMPT_KINDS.find((k) => k.key === kind)!
  const hasRecaps = (campaign.history ?? []).some((entry) => entry.playerRecap.trim().length > 0)

  function change<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v)
      setCopied(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
    } catch {
      // appunti non disponibili: il testo resta selezionato per Ctrl+C
      promptRef.current?.select()
    }
  }

  function saveAnswer() {
    const text = answer.trim()
    if (!text) return
    const label = source === 'catalog' ? preset.title : kindInfo.label
    setNotes(`${notes ? `${notes}\n\n` : ''}Spunto AI — ${label}${details.trim() ? ` (${details.trim()})` : ''}\n${text}`)
    setSaved(true)
  }

  return (
    <section className="panel stack">
      <div className="row between">
        <h3>Spunti con l’AI (copia e incolla)</h3>
        <small className="muted">L’app non invia nulla: prepara il testo, tu lo incolli in Claude, ChatGPT o simili.</small>
      </div>
      <div className="row tight" role="group" aria-label="Tipo di spunto">
        <button className={source === 'catalog' ? 'active' : ''} aria-pressed={source === 'catalog'} onClick={() => change(setSource)('catalog')}>
          Dal catalogo ({aiPresets().length} spunti)
        </button>
        <button className={source === 'custom' ? 'active' : ''} aria-pressed={source === 'custom'} onClick={() => change(setSource)('custom')}>
          Richiesta su misura
        </button>
      </div>
      {source === 'catalog' ? (
        <div className="stack tight">
          <div className="row">
            <input className="grow" type="search" value={query} placeholder="Cerca: taverna, tradimento, tempesta, Orda…" onChange={(e) => setQuery(e.target.value)} aria-label="Cerca nel catalogo" />
            <select value={category} onChange={(e) => setCategory(e.target.value as PresetCategory | '')} aria-label="Categoria">
              <option value="">Tutte le categorie</option>
              {PRESET_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label} ({aiPresets().filter((p) => p.category === c.key).length})
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const pool = results.length ? results : aiPresets()
                change(setPresetId)(pool[Math.floor(Math.random() * pool.length)].id)
              }}
            >
              <Icon name="dice" /> A caso
            </button>
          </div>
          <div className="preset-list" role="listbox" aria-label={`Spunti trovati: ${results.length}`}>
            {results.slice(0, 40).map((p) => (
              <button
                key={p.id}
                role="option"
                aria-selected={p.id === preset.id}
                className={`small ghost ${p.id === preset.id ? 'active' : ''}`}
                onClick={() => change(setPresetId)(p.id)}
              >
                <span className="muted">{PRESET_CATEGORIES.find((c) => c.key === p.category)?.label} · </span>
                {p.title}
              </button>
            ))}
            {results.length === 0 && <small className="muted">Nessuno spunto con queste parole.</small>}
            {results.length > 40 && <small className="muted">e altri {results.length - 40}: affina la ricerca o scegli una categoria.</small>}
          </div>
          <p className="generated">
            <b>{preset.title}.</b> {preset.ask}
          </p>
        </div>
      ) : (
        <>
          <div className="row tight">
            {PROMPT_KINDS.map((k) => (
              <button key={k.key} className={`small ${kind === k.key ? 'active' : ''}`} title={k.hint} onClick={() => change(setKind)(k.key)}>
                {k.label}
              </button>
            ))}
          </div>
          <small className="muted">{kindInfo.hint}</small>
        </>
      )}
      <div className="row">
        <input
          className="grow"
          value={details}
          placeholder={source === 'catalog' ? 'Dettagli facoltativi (es. «nella città di Porto Salmastro», «per Tabby»)' : PLACEHOLDER[kind]}
          onChange={(e) => change(setDetails)(e.target.value)}
          aria-label="Dettagli della richiesta"
        />
        {source === 'custom' && kind === 'complicazione' && (
          <select value={outcome} onChange={(e) => change(setOutcome)(e.target.value as RollOutcome)} aria-label="Esito del tiro">
            {OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {outcomeLabel(o)}
              </option>
            ))}
          </select>
        )}
        <select value={length} onChange={(e) => change(setLength)(e.target.value as PromptLength)} aria-label="Lunghezza della risposta">
          <option value="breve">Risposta breve</option>
          <option value="medio">Risposta media</option>
          <option value="lungo">Risposta dettagliata</option>
        </select>
      </div>
      <div className="row">
        <label>
          <input type="checkbox" checked={include.pcs} onChange={(e) => change(setInclude)({ ...include, pcs: e.target.checked })} /> Personaggi e agganci
        </label>
        <label title="Solo nome e motivazione: descrizioni, note e caratteristiche restano del GM">
          <input type="checkbox" checked={include.npcs ?? false} onChange={(e) => change(setInclude)({ ...include, npcs: e.target.checked })} /> PNG della campagna
        </label>
        <label>
          <input type="checkbox" checked={include.situation} onChange={(e) => change(setInclude)({ ...include, situation: e.target.checked })} /> Scena, scontro e
          diario della sessione
        </label>
        <label title={hasRecaps ? 'Include gli ultimi recap archiviati nello Storico' : 'Aggiungi un recap nello Storico per includere sessioni precedenti'}>
          <input
            type="checkbox"
            checked={include.history}
            disabled={!hasRecaps}
            onChange={(e) => change(setInclude)({ ...include, history: e.target.checked })}
          />{' '}
          Sessioni precedenti (recap dello Storico)
        </label>
      </div>
      <small className="muted">Appunti GM, diario grezzo, trascrizioni, istantanee e testi importati restano esclusi. Il diario fornisce solo eventi meccanici generici; i conti sono quelli già scelti per lo schermo giocatori. Rileggi sempre il testo prima di copiarlo.</small>
      <textarea ref={promptRef} className="ai-prompt" rows={10} readOnly value={prompt} aria-label="Testo da incollare nel chatbot" />
      <div className="row">
        <button className="primary" onClick={copy}>
          {copied ? <><Icon name="check" /> Copiato</> : <><Icon name="copy" /> Copia il testo</>}
        </button>
        <a className="button-link" href="https://claude.ai/new" target="_blank" rel="noreferrer">
          Apri Claude <Icon name="external" />
        </a>
        <small className="muted">{prompt.length} caratteri · linee e veli della sessione zero sono sempre inclusi</small>
      </div>
      <details>
        <summary>Salva la risposta nelle note della sessione</summary>
        <div className="stack tight" style={{ marginTop: '0.5rem' }}>
          <textarea
            rows={5}
            value={answer}
            placeholder="Incolla qui la risposta del chatbot, tieni solo ciò che ti serve"
            onChange={(e) => {
              setAnswer(e.target.value)
              setSaved(false)
            }}
          />
          <div className="row">
            <button onClick={saveAnswer} disabled={!answer.trim() || saved}>
              {saved ? 'Salvata nelle note' : 'Aggiungi alle note'}
            </button>
          </div>
        </div>
      </details>
    </section>
  )
}
