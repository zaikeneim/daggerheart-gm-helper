import { useState } from 'react'
import { NPC_FEATURE_IDEAS } from '../../data/npcs.ts'
import { NPC_QUIRKS, NPC_ROLES, NPC_SECRETS, NPC_VOICES, NPC_WANTS } from '../../data/narrative.ts'
import { randomName } from '../../rules/names.ts'
import { newFeature, newNpc, NO_NPCS, USAGE_DICE } from '../../rules/npcs.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { CampaignNpc, NpcFeature } from '../../types.ts'
import { pick } from '../../utils.ts'
import { Field } from '../common.tsx'
import { NpcFeatureCard } from './NpcFeatureCard.tsx'
import { patchNpc, restNpc, saveNpcs } from './npcActions.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { MentionTextarea } from '../mentions/Mentions.tsx'
import { PortraitField } from '../PortraitField.tsx'
import { AdversaryBuilder } from '../AdversaryBuilder.tsx'
import { AdversaryBlock } from '../StatBlocks.tsx'
import { navigate } from '../../router.ts'

/** Oltre questo numero di PNG con caratteristiche la battaglia diventa difficile da seguire */
const FEATURE_NPC_SOFT_LIMIT = 3

export function NpcsPanel() {
  const npcs = useStore((s) => s.campaign.npcs ?? NO_NPCS)
  const [name, setName] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const withFeatures = npcs.filter((n) => n.features.length > 0).length

  function add(npc: CampaignNpc) {
    saveNpcs([...npcs, npc])
    setOpen(npc.id)
    setName('')
  }

  function randomNpc() {
    add({
      ...newNpc(uid('npc'), randomName()),
      description: `${pick(NPC_ROLES)}; ${pick(NPC_QUIRKS)}; voce: ${pick(NPC_VOICES)}`,
      motivation: pick(NPC_WANTS),
      notes: `Segreto: ${pick(NPC_SECRETS)}`,
    })
  }

  return (
    <section className="panel stack">
      <h3>PNG importanti</h3>
      <small className="muted">
        Alla maggior parte dei PNG bastano nome, descrizione e motivazione; aggiungi una Difficoltà se i PG possono tirare contro di loro. Le caratteristiche (innesco ed effetto) servono solo ai PNG importanti o ricorrenti. Gli alleati non hanno statistiche: chi sfrutta il loro aiuto nella prossima azione ha vantaggio.
      </small>
      <div className="row tight">
        <input className="grow" value={name} placeholder="Nome del PNG" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && add(newNpc(uid('npc'), name.trim()))} />
        <button className="small" disabled={!name.trim()} onClick={() => add(newNpc(uid('npc'), name.trim()))}>
          Aggiungi
        </button>
        <button className="small ghost" onClick={randomNpc}>
          <Icon name="dice" /> PNG a caso
        </button>
      </div>
      {withFeatures > FEATURE_NPC_SOFT_LIMIT && <small className="tag warn">{withFeatures} PNG con caratteristiche: tienine attivi pochi alla volta, soprattutto in battaglia.</small>}
      {npcs.length === 0 && <p className="muted">Nessun PNG importante.</p>}
      {npcs.map((npc) => (
        <NpcCard key={npc.id} npc={npc} open={open === npc.id} onToggle={() => setOpen(open === npc.id ? null : npc.id)} />
      ))}
    </section>
  )
}

function NpcCard({ npc, open, onToggle }: { npc: CampaignNpc; open: boolean; onToggle: () => void }) {
  const set = (patch: Partial<CampaignNpc>) => patchNpc(npc.id, patch)
  const [editing, setEditing] = useState<string | null>(null)
  const [building, setBuilding] = useState(false)
  const adversary = useStore((s) => (npc.adversaryId ? s.adversaries.find((a) => a.id === npc.adversaryId) : undefined))
  const setFeature = (id: string, patch: Partial<NpcFeature>) => set({ features: npc.features.map((f) => (f.id === id ? { ...f, ...patch } : f)) })

  return (
    <div className="card stack tight">
      <div className="row between">
        <button className="ghost" onClick={onToggle} aria-expanded={open} style={{ textAlign: 'left' }}>
          <b>{npc.name || 'PNG senza nome'}</b>
          {npc.motivation && <small className="muted"> — vuole {npc.motivation}</small>}
        </button>
        <span className="row tight">
          {npc.role === 'villain' && <span className="tag fear">nemico</span>}
          {npc.homebrew && <span className="tag">homebrew</span>}
          {npc.ally && <span className="tag hope">alleato</span>}
          {npc.shared && <span className="tag">condiviso</span>}
          {npc.difficulty !== null && <span className="tag">Diff. {npc.difficulty}</span>}
          {npc.features.length > 0 && <span className="tag">{npc.features.length} caratt.</span>}
        </span>
      </div>
      {!open && npc.features.length > 0 && (
        <div className="stack tight">
          {npc.features.map((f) => (
            <NpcFeatureCard key={f.id} npc={npc} feature={f} />
          ))}
        </div>
      )}
      {open && (
        <>
          <PortraitField kind="PNG" name={npc.name} imageKey={npc.portraitKey} onChange={(portraitKey) => set({ portraitKey })} />
          <div className="fields">
            <Field label="Nome">
              <input value={npc.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Difficoltà (vuoto = non serve)">
              <input
                type="number"
                min={5}
                max={30}
                value={npc.difficulty ?? ''}
                onChange={(e) => set({ difficulty: e.target.value === '' ? null : parseInt(e.target.value, 10) || null })}
              />
            </Field>
            <Field label="Descrizione (come si riconosce)" wide>
              <input value={npc.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            <Field label="Motivazione (cosa vuole)" wide>
              <input value={npc.motivation} onChange={(e) => set({ motivation: e.target.value })} />
            </Field>
          </div>
          <div className="row">
            <label>
              <input type="checkbox" checked={npc.ally} onChange={(e) => set({ ally: e.target.checked })} /> Alleato del gruppo
            </label>
            <label title="Le caratteristiche compaiono sullo schermo giocatori durante gli scontri">
              <input type="checkbox" checked={npc.shared} onChange={(e) => set({ shared: e.target.checked })} /> Caratteristiche condivise con il tavolo
            </label>
          </div>
          <Field label="Note del GM (segreti, legami con i PG)">
            <MentionTextarea rows={2} value={npc.notes} onChange={(v) => set({ notes: v })} aria-label={`Note del GM su ${npc.name || 'questo PNG'}`} />
          </Field>
          {!npc.ally &&
            (adversary ? (
              <details>
                <summary>
                  Blocco statistiche: {adversary.name} · Rango {adversary.tier}
                </summary>
                <div className="stack tight">
                  <AdversaryBlock a={adversary} compact />
                  <div className="row tight">
                    <button className="small" onClick={() => navigate({ view: 'bestiary', tab: 'avversari' })}>
                      Apri il compendio
                    </button>
                  </div>
                </div>
              </details>
            ) : (
              <div className="row tight">
                <button className="small" onClick={() => setBuilding(true)}>
                  Crea il blocco statistiche dalle regole…
                </button>
                <small className="muted">Per affrontarlo in scontro: nome, ritratto, descrizione e motivazione passano all’avversario.</small>
              </div>
            ))}
          {building && (
            <AdversaryBuilder
              seed={{ name: npc.name, portraitKey: npc.portraitKey ?? null, description: npc.description, motives: npc.motivation, type: npc.role === 'villain' ? 'Solo' : 'Standard' }}
              onClose={() => setBuilding(false)}
              onSaved={(saved) => set({ adversaryId: saved.id })}
            />
          )}
          {(npc.villainAnswers?.length ?? 0) > 0 && (
            <details>
              <summary>Risposte della sessione zero · {npc.villainAnswers!.length}</summary>
              <ol className="villain-answers">
                {npc.villainAnswers!.map((a, i) => (
                  <li key={i}>
                    <b>{a.question}</b> <small className="muted">— {a.player}</small>
                    <br />
                    {a.answer}
                  </li>
                ))}
              </ol>
            </details>
          )}

          <h4>Caratteristiche</h4>
          {npc.features.map((f) =>
            editing === f.id ? (
              <div key={f.id} className="stack tight panel flat">
                <div className="fields">
                  <Field label="Nome">
                    <input value={f.name} onChange={(e) => setFeature(f.id, { name: e.target.value })} />
                  </Field>
                  <Field label="Dado d’uso">
                    <select
                      value={f.dieMax ?? ''}
                      onChange={(e) => {
                        const v = e.target.value === '' ? null : parseInt(e.target.value, 10)
                        setFeature(f.id, { dieMax: v, die: v })
                      }}
                    >
                      <option value="">Senza limite</option>
                      {USAGE_DICE.map((d) => (
                        <option key={d} value={d}>
                          d{d} (cala a ogni uso)
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Scelta a inizio scontro (facoltativa)" wide>
                    <input value={f.choice} placeholder="Scegli un PG da proteggere" onChange={(e) => setFeature(f.id, { choice: e.target.value })} />
                  </Field>
                  <Field label="Innesco" wide>
                    <input value={f.trigger} placeholder="Quando succede…" onChange={(e) => setFeature(f.id, { trigger: e.target.value })} />
                  </Field>
                  <Field label="Effetto" wide>
                    <textarea rows={2} value={f.effect} placeholder="…il PNG fa questo" onChange={(e) => setFeature(f.id, { effect: e.target.value })} />
                  </Field>
                </div>
                <div className="row tight">
                  <button className="small" onClick={() => setEditing(null)}>
                    Fatto
                  </button>
                  <button className="small danger ghost" onClick={() => set({ features: npc.features.filter((x) => x.id !== f.id) })}>
                    Elimina
                  </button>
                </div>
              </div>
            ) : (
              <div key={f.id} className="row between" style={{ alignItems: 'start' }}>
                <div className="grow">
                  <NpcFeatureCard npc={npc} feature={f} />
                </div>
                <button className="small ghost" onClick={() => setEditing(f.id)} aria-label={`Modifica ${f.name}`}>
                  <Icon name="edit" />
                </button>
              </div>
            ),
          )}
          <div className="row tight">
            <button
              className="small"
              onClick={() => {
                const f = newFeature(uid('npcf'))
                set({ features: [...npc.features, f] })
                setEditing(f.id)
              }}
            >
              + Caratteristica
            </button>
            <select
              value=""
              aria-label="Aggiungi da un esempio"
              onChange={(e) => {
                const idea = NPC_FEATURE_IDEAS[parseInt(e.target.value, 10)]
                if (idea) set({ features: [...npc.features, newFeature(uid('npcf'), idea)] })
              }}
            >
              <option value="">Da un esempio…</option>
              {NPC_FEATURE_IDEAS.map((idea, i) => (
                <option key={idea.name} value={i}>
                  {idea.name}
                </option>
              ))}
            </select>
            {npc.features.some((f) => f.dieMax !== null) && (
              <button className="small ghost" onClick={() => restNpc(npc.id)} title="Il PNG completa un riposo lungo: i dadi d’uso tornano pieni">
                Riposo lungo del PNG
              </button>
            )}
            <span className="spacer" />
            <button
              className="small danger ghost"
              onClick={async () => (await confirmDialog({ title: `Eliminare ${npc.name || 'questo PNG'}?`, confirmLabel: 'Elimina', danger: true })) && saveNpcs((useStore.getState().campaign.npcs ?? []).filter((n) => n.id !== npc.id))}
            >
              Elimina PNG
            </button>
          </div>
        </>
      )}
    </div>
  )
}
