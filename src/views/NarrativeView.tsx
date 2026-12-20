import { lazy, Suspense, useState, type ReactNode } from 'react'
import { AiPromptPanel } from '../components/AiPromptPanel.tsx'
import { WhatNow } from '../components/WhatNow.tsx'
import { QuestionsPanel } from '../components/QuestionsPanel.tsx'
import { PlaceBuilder } from '../components/PlaceBuilder.tsx'
import { OneShotBuilder } from '../components/OneShotBuilder.tsx'
import { randomName } from '../rules/names.ts'
import {
  FEAR_MOVE_IDEAS,
  GM_MOVES,
  GM_PITFALLS,
  GM_PRINCIPLES,
  HOOK_GOALS,
  HOOK_OBSTACLES,
  HOOK_PATRONS,
  HOOK_STAKES,
  NPC_QUIRKS,
  NPC_ROLES,
  NPC_SECRETS,
  NPC_VOICES,
  NPC_WANTS,
  PREP_CHECKLIST,
} from '../data/narrative.ts'
import { sectionTitles } from '../rules/campaign.ts'
import { ANCESTRIES, COMMUNITIES, FEAR_BY_SCENE } from '../rules/constants.ts'
import { useStore } from '../store/useStore.ts'
import { pick } from '../utils.ts'
import { navigate, tabFromSlug, useRoute } from '../router.ts'
import { Icon } from '../components/ui/Icon.tsx'
import { GroupedTabs, type TabGroup } from '../components/ui/GroupedTabs.tsx'

// oltre mille testi: caricati solo quando si apre la scheda
const IdeasPanel = lazy(() => import('../components/IdeasPanel.tsx').then((m) => ({ default: m.IdeasPanel })))

interface Generated {
  title: string
  lines: [string, string][]
}

function npc(): Generated {
  return {
    title: randomName(),
    lines: [
      ['Chi è', `${pick(NPC_ROLES)}, ${pick(ANCESTRIES)} (${pick(COMMUNITIES)})`],
      ['Vuole', pick(NPC_WANTS)],
      ['Tic', pick(NPC_QUIRKS)],
      ['Voce', pick(NPC_VOICES)],
      ['Segreto', pick(NPC_SECRETS)],
    ],
  }
}

function hook(): Generated {
  return {
    title: 'Aggancio d\'avventura',
    lines: [
      ['Committente', pick(HOOK_PATRONS)],
      ['Chiede di', pick(HOOK_GOALS)],
      ['Ostacolo', pick(HOOK_OBSTACLES)],
      ['Posta in gioco', pick(HOOK_STAKES)],
    ],
  }
}

function toText(g: Generated): string {
  return `${g.title}\n${g.lines.map(([k, v]) => `  ${k}: ${v}`).join('\n')}`
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel stack">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function GeneratorCard({ title, make }: { title: string; make: () => Generated }) {
  const [g, setG] = useState<Generated>(make)
  const notes = useStore((s) => s.notes)
  const setNotes = useStore((s) => s.setNotes)
  const [saved, setSaved] = useState(false)
  return (
    <Section title={title}>
      <div className="generated stack tight">
        <b>{g.title}</b>
        {g.lines.map(([k, v]) => (
          <span key={k}>
            <span className="muted">{k}:</span> {v}
          </span>
        ))}
      </div>
      <div className="row tight">
        <button
          onClick={() => {
            setG(make())
            setSaved(false)
          }}
        >
          <Icon name="dice" /> Genera
        </button>
        <button
          className="ghost"
          disabled={saved}
          onClick={() => {
            setNotes(`${notes ? notes + '\n\n' : ''}${toText(g)}`)
            setSaved(true)
          }}
        >
          {saved ? 'Salvato nelle note' : 'Aggiungi alle note'}
        </button>
      </div>
    </Section>
  )
}

type NarrativeTab = 'table' | 'ideas' | 'generators' | 'questions' | 'ai' | 'prep'

/** Schede per compito: in gioco, quando serve un'idea, prima della sessione */
const TAB_GROUPS: TabGroup<NarrativeTab>[] = [
  { label: 'In gioco', tabs: [{ key: 'table', label: 'Al tavolo' }, { key: 'questions', label: 'Domande' }] },
  {
    label: 'Ispirazione',
    tabs: [
      { key: 'ideas', label: 'Spunti pronti' },
      { key: 'generators', label: 'Generatori' },
      { key: 'ai', label: 'Spunti con l’AI' },
    ],
  },
  { label: 'Prima della sessione', tabs: [{ key: 'prep', label: 'Preparazione' }] },
]

/** Nome della scheda nell'indirizzo (#/narrativa/generatori) */
const TAB_SLUG: Record<NarrativeTab, string> = { table: 'tavolo', ideas: 'spunti', generators: 'generatori', questions: 'domande', ai: 'ai', prep: 'preparazione' }

export function NarrativeView() {
  const frame = useStore((s) => s.campaign.frame)
  const frameGmPrinciples = sectionTitles(frame?.sections.gmPrinciples)
  const [fearIdea, setFearIdea] = useState(() => pick(FEAR_MOVE_IDEAS))
  const [checked, setChecked] = useState<number[]>([])
  const tab = tabFromSlug(TAB_SLUG, useRoute().tab, 'table')

  return (
    <div className="stack">
      <GroupedTabs groups={TAB_GROUPS} active={tab} onSelect={(key) => navigate({ view: 'narrative', tab: TAB_SLUG[key] }, { replace: true })} label="Sezioni della narrativa" />

      {tab === 'table' && (
        <>
          <div className="grid cols-2">
            <Section title="Cosa succede ora?">
              <small className="muted">Scegli l'esito dell'ultimo tiro: ricevi la frase da dire al tavolo, due mosse adatte e una complicazione.</small>
              <WhatNow />
            </Section>
            <Section title="Mosse del GM (dalla più morbida alla più dura)">
              <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                {GM_MOVES.map((m) => (
                  <li key={m.name} title={m.examples.join(' / ')}>
                    <b>{m.name}</b> <small className="muted">— {m.hint}</small>
                  </li>
                ))}
              </ol>
              <small className="muted">Non nominare la mossa: raccontala nella finzione.</small>
            </Section>
          </div>
          <div className="grid cols-2">
            <Section title="Idee per mosse di Paura">
              <p className="generated">{fearIdea}</p>
              <button onClick={() => setFearIdea(pick(FEAR_MOVE_IDEAS))}><Icon name="dice" /> Altra idea</button>
              <small className="muted">Una mossa di Paura ridefinisce la scena: spendi Paura quando la mossa sarebbe altrimenti arbitraria.</small>
            </Section>
            <Section title="Quanta Paura spendere">
              <table>
                <tbody>
                  {FEAR_BY_SCENE.map((f) => (
                    <tr key={f.scene}>
                      <td>
                        <b>{f.scene}</b>
                        <br />
                        <small className="muted">{f.examples}</small>
                      </td>
                      <td className="nowrap">{f.range}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          </div>
        </>
      )}

      {tab === 'generators' && (
        <div className="grid cols-3">
          <GeneratorCard title="Generatore di PNG" make={npc} />
          <Section title="Costruttore di luoghi">
            <PlaceBuilder />
          </Section>
          <GeneratorCard title="Agganci d'avventura" make={hook} />
        </div>
      )}

      {tab === 'questions' && (
        <Section title="Domande ai giocatori">
          <QuestionsPanel />
        </Section>
      )}

      {tab === 'ideas' && (
        <Suspense fallback={<p className="muted">Caricamento degli spunti…</p>}>
          <IdeasPanel />
        </Suspense>
      )}

      {tab === 'ai' && <AiPromptPanel />}

      {tab === 'prep' && (
        <div className="grid cols-2">
          <Section title="Principi del GM">
            {GM_PRINCIPLES.map((p) => (
              <div key={p.name}>
                <b>{p.name}</b>
                <br />
                <small className="muted">{p.hint}</small>
              </div>
            ))}
            {frame && frameGmPrinciples.length > 0 && (
              <div className="callout">
                <b>Dal modello {frame.name}:</b> {frameGmPrinciples.join(' · ')}
              </div>
            )}
          </Section>
          <Section title="Trappole da evitare">
            {GM_PITFALLS.map((p) => (
              <div key={p.name}>
                <b>{p.name}</b>
                <br />
                <small className="muted">{p.hint}</small>
              </div>
            ))}
          </Section>
          <Section title="One-shot in quindici minuti">
            <OneShotBuilder />
          </Section>
          <Section title="Preparare la sessione">
            {PREP_CHECKLIST.map((item, i) => (
              <label key={i}>
                <input type="checkbox" checked={checked.includes(i)} onChange={(e) => setChecked(e.target.checked ? [...checked, i] : checked.filter((x) => x !== i))} />
                <span style={checked.includes(i) ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{item}</span>
              </label>
            ))}
          </Section>
        </div>
      )}
    </div>
  )
}
