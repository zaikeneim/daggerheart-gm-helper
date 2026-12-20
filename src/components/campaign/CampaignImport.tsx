import { useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { CAMPAIGN_TEMPLATE_MD } from '../../data/campaignTemplate.ts'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { structureAdventure } from '../../import/adventure/structure.ts'
import { bundleCounts, type CampaignBundle, parseCampaignBundle } from '../../import/campaignBundle.ts'
import { DOCUMENT_ACCEPT, documentMarkdown } from '../../import/documentText.ts'
import { parseCharacterDocument } from '../../import/characterDocument.ts'
import { pcsFromBlocks } from '../../import/pcDocuments.ts'
import { attachAdventure, libraryEntryOf } from '../../rules/adventure.ts'
import { nameKey } from '../../rules/compendiumMatch.ts'
import type { PregenMode } from '../../rules/pregen.ts'
import { navigate } from '../../router.ts'
import { saveAdventure } from '../../storage/adventureStore.ts'
import { createCampaign } from '../../store/campaignSlots.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { Adventure } from '../../types.ts'
import { downloadText } from '../../utils.ts'
import { applyAttachPlan } from '../adventure/adventureHooks.ts'
import { PregenModePicker } from '../adventure/PregenPanel.tsx'
import { Modal } from '../common.tsx'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'

type Key = ReturnType<typeof bundleCounts>[number]['key']

/** Oltre questa lunghezza un PDF di campagna è probabilmente un manuale: si chiede conferma */
const LONG_PDF_PAGES = 120

/** Le schede del documento come sezione di schede, così il lettore non scambia il titolo per un PG */
const sheetsBlocks = (md: string) => markdownToBlocks(md.replace(/^# .*$/m, '# Schede dei personaggi'))

/**
 * Importa una campagna da un solo documento (Markdown, Word o PDF): modello, luoghi, avventure,
 * PG, PNG, fazioni, avversari, ambienti, carte, oggetti, armi, armature e tabelle.
 */
export function CampaignImport({ onClose, initialFile, content = 'campaign' }: { onClose: () => void; initialFile?: File; content?: 'campaign' | 'characters' }) {
  const characters = content === 'characters'
  const lib = useStore(useShallow((s) => ({ domainCards: s.domainCards, weapons: s.weapons, armors: s.armors })))
  const currentName = useStore((s) => s.campaign.name)
  const [file, setFile] = useState<File | null>(null)
  const [bundle, setBundle] = useState<CampaignBundle | null>(null)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [progress, setProgress] = useState('')
  const [skip, setSkip] = useState<Set<Key>>(new Set())
  const [target, setTarget] = useState<'new' | 'current'>(characters ? 'current' : 'new')
  const [name, setName] = useState('')
  const [mode, setMode] = useState<PregenMode>(lib.domainCards.length + lib.weapons.length > 0 ? 'manual' : 'document')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function read(f: File) {
    setFile(f)
    setBundle(null)
    setError('')
    setWarnings([])
    setProgress('Lettura del documento…')
    try {
      // un PDF molto lungo (un manuale intero) richiede minuti: si chiede prima di cominciare
      if (/[.]pdf$/i.test(f.name)) {
        const { pdfPageCount } = await import('../../import/adventure/pdf.ts')
        const pages = await pdfPageCount(new Uint8Array(await f.arrayBuffer()))
        if (
          pages > LONG_PDF_PAGES &&
          !(await confirmDialog({
            title: `Il PDF ha ${pages} pagine`,
            message: 'Leggerlo tutto può richiedere qualche minuto. Se è un manuale, importalo da Dati → Importa: il compendio ha un lettore dedicato.',
            confirmLabel: 'Leggi comunque',
          }))
        ) {
          setFile(null)
          return
        }
      }
      const md = await documentMarkdown(f, (p) => setProgress(`Lettura del PDF: pagina ${p.done} di ${p.total}…`))
      let b: CampaignBundle
      if (characters) {
        const figures = parseCharacterDocument(md, { fileName: f.name, makeId: uid })
        b = figures
        setWarnings(figures.warnings)
      } else b = parseCampaignBundle(md, { fileName: f.name, makeId: uid })
      if (bundleCounts(b).length === 0) throw new Error('Nel documento non ci sono parti riconoscibili: usa titoli come «Campagna: Nome», «Luogo: …», «Avventura: …», «PNG», «Avversari» (vedi il modello).')
      setBundle(b)
      setName(b.name)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProgress('')
    }
  }

  const started = useRef(false)
  useEffect(() => {
    if (!initialFile || started.current) return
    started.current = true
    void read(initialFile)
  })

  // schede dei PG lette con il compendio attuale
  const pcs = useMemo(() => (bundle ? bundle.pcSheets.flatMap((md) => pcsFromBlocks(sheetsBlocks(md), mode, lib, file?.name ?? 'campagna').map((s) => s.pc)) : []), [bundle, mode, lib, file])
  const counts = bundle ? bundleCounts(bundle).map((c) => (c.key === 'pcSheets' ? { ...c, label: 'Personaggi giocanti', count: pcs.length } : c)).filter((c) => c.count > 0) : []
  const take = (k: Key) => !skip.has(k)

  async function apply() {
    if (!bundle) return
    setSaving(true)
    setError('')
    try {
      if (target === 'new') await createCampaign(name.trim() || bundle.name, { switchTo: true })
      const store = useStore.getState()
      const summary: string[] = []

      // compendio: carte, avversari, ambienti, equipaggiamento (le versioni nuove sostituiscono le vecchie con lo stesso id)
      if (take('adversaries')) bundle.adversaries.forEach(store.upsertAdversary)
      if (take('environments')) bundle.environments.forEach(store.upsertEnvironment)
      if (take('cards')) bundle.cards.forEach(store.upsertDomainCard)
      const merge = <T extends { id: string }>(list: T[], add: T[]) => [...list.filter((x) => !add.some((a) => a.id === x.id)), ...add]
      if (take('weapons') && bundle.weapons.length) useStore.setState((s) => ({ weapons: merge(s.weapons, bundle.weapons) }))
      if (take('armors') && bundle.armors.length) useStore.setState((s) => ({ armors: merge(s.armors, bundle.armors) }))
      if (take('loot') && bundle.loot.length) useStore.setState((s) => ({ loot: merge(s.loot, bundle.loot) }))

      // modello di campagna
      if (take('frame') && bundle.frame) {
        store.upsertFrame(bundle.frame)
        store.adoptFrame(bundle.frame, false)
      }

      // contenuti della campagna, senza doppioni per nome
      const c = useStore.getState().campaign
      const fresh = <T extends { name: string }>(have: T[], add: T[]) => add.filter((x) => !have.some((h) => nameKey(h.name) === nameKey(x.name)))
      store.setCampaign({
        ...(take('locations') ? { locations: [...(c.locations ?? []), ...fresh(c.locations ?? [], bundle.locations)] } : {}),
        ...(take('npcs') ? { npcs: [...(c.npcs ?? []), ...fresh(c.npcs ?? [], bundle.npcs)] } : {}),
        ...(take('factions') ? { factions: [...c.factions, ...fresh(c.factions, bundle.factions)] } : {}),
        ...(take('tables') ? { tables: [...c.tables, ...fresh(c.tables, bundle.tables)] } : {}),
        ...(take('notes') && bundle.notes && !(characters && c.notes.includes(bundle.notes)) ? { notes: [c.notes, bundle.notes].filter(Boolean).join('\n\n') } : {}),
      })

      if (take('pcSheets') && pcs.length) {
        store.importPcs(pcs)
        summary.push(`PG: ${pcs.length}`)
      }

      // avventure: archivio del browser e collegamento alla campagna (la prima diventa quella in corso)
      if (take('adventures')) {
        for (const [i, a] of bundle.adventures.entries()) {
          const draft = structureAdventure(markdownToBlocks(a.markdown), { fileName: file?.name ?? 'campagna.md', kind: 'markdown', makeId: uid, sectionScenes: a.sectionScenes })
          const adversaries = draft.adversaries.map((x) => x.template)
          const environments = draft.environments.map((x) => x.template)
          const adventure: Adventure = {
            ...draft.adventure,
            title: draft.adventure.title || a.name,
            shareable: true,
            adversaryIds: adversaries.map((x) => x.id),
            environmentIds: environments.map((x) => x.id),
            bestiary: { adversaries, environments },
          }
          await saveAdventure(adventure)
          const s = useStore.getState()
          s.upsertLibraryAdventure(libraryEntryOf(adventure))
          const hasActive = (s.campaign.adventures ?? []).some((x) => x.status === 'active')
          applyAttachPlan(
            attachAdventure(adventure, { adversaries, environments }, {
              active: i === 0 && !hasActive,
              trackerRuleIds: [],
              prepareEncounters: true,
              createFactions: true,
              pcCount: s.pcs.length,
              existingFactions: s.campaign.factions.map((f) => f.name),
              existingEncounters: s.encounters,
              castAndPlaces: true,
              existingNpcs: (s.campaign.npcs ?? []).map((n) => n.name),
              existingLocations: (s.campaign.locations ?? []).map((l) => l.name),
              makeId: uid,
            }),
          )
        }
      }

      for (const row of counts) if (row.key !== 'pcSheets' && take(row.key)) summary.push(`${row.label}: ${row.count}`)
      useStore.getState().addLog('note', `Campagna importata da «${file?.name}»: ${summary.join(', ')}`)
      notify(`${target === 'new' ? `Campagna «${name.trim() || bundle.name}» creata` : 'Campagna aggiornata'}: ${summary.join(', ')}.`, { kind: 'success' })
      onClose()
      navigate({ view: 'campaign' })
    } catch (e) {
      setError(`Importazione non riuscita: ${e instanceof Error ? e.message : String(e)}`)
      setSaving(false)
    }
  }

  return (
    <Modal title={characters ? 'Importa PNG e avversari' : 'Importa una campagna'} onClose={onClose} wide dirty={!!bundle && !saving}>
      <div className="stack">
        <small className="muted">
          {characters ? 'Documento Markdown, Word (.docx) o PDF con PNG e schede di avversari. I PNG si aggiungono alla campagna attuale; gli avversari al Compendio. La fonte completa resta nelle note, comprese le varianti non riconosciute. Controlla nomi e statistiche prima di confermare.' : 'Un solo documento, Markdown, Word (.docx) o PDF, con la campagna intera: ogni titolo principale apre una parte («Campagna: Nome», «Luogo: …», «Avventura: …», «Personaggi», «PNG», «Fazioni», «Avversari», «Ambienti», «Carte dominio», «Oggetti», «Armi», «Armature», «Tabelle»). La musica si carica a parte, in Atmosfera.'}
        </small>
        <div className="row tight">
          <button className="primary" disabled={!!progress || saving} onClick={() => inputRef.current?.click()}>
            <Icon name="import" /> {file ? 'Cambia file…' : 'Scegli il documento…'}
          </button>
          {!characters && <button className="ghost" onClick={() => downloadText('modello-campagna.md', CAMPAIGN_TEMPLATE_MD, 'text/markdown;charset=utf-8')}>
            <Icon name="download" /> Scarica il modello (.md)
          </button>}
          <input
            ref={inputRef}
            type="file"
            accept={DOCUMENT_ACCEPT}
            hidden
            aria-label={characters ? 'Documento di PNG e avversari' : 'Documento della campagna'}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void read(f)
            }}
          />
        </div>
        {progress && <small role="status">{progress}</small>}
        {error && (
          <div className="callout danger" role="alert">
            {error}
          </div>
        )}

        {bundle && (
          <>
            {characters ? <small>Aggiungi alla campagna attuale «{currentName}».</small> : <fieldset className="stack tight">
              <legend>Dove</legend>
              <label>
                <input type="radio" name="campaign-target" checked={target === 'new'} onChange={() => setTarget('new')} /> Nuova campagna:{' '}
                <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome della nuova campagna" disabled={target !== 'new'} />
              </label>
              <label>
                <input type="radio" name="campaign-target" checked={target === 'current'} onChange={() => setTarget('current')} /> Aggiungi alla campagna attuale «{currentName}»
              </label>
            </fieldset>}
            <fieldset className="stack tight">
              <legend>Cosa importare</legend>
              {counts.map((c) => (
                <label key={c.key}>
                  <input type="checkbox" checked={take(c.key)} onChange={(e) => setSkip((s) => { const n = new Set(s); if (e.target.checked) n.delete(c.key); else n.add(c.key); return n })} /> {c.label}: <b>{c.count}</b>
                  {c.key === 'frame' && bundle.frame && <span className="muted"> («{bundle.frame.name}»)</span>}
                  {c.key === 'adventures' && <span className="muted"> ({bundle.adventures.map((a) => a.name).join(', ')})</span>}
                  {c.key === 'locations' && <span className="muted"> ({bundle.locations.map((l) => l.name).join(', ')})</span>}
                  {characters && c.key === 'npcs' && <span className="muted"> ({bundle.npcs.map((n) => n.name).join(', ')})</span>}
                  {characters && c.key === 'adversaries' && <span className="muted"> ({bundle.adversaries.map((a) => a.name).join(', ')})</span>}
                </label>
              ))}
            </fieldset>
            {characters && <details>
              <summary>Rivedi statistiche e fonte</summary>
              <div className="stack tight">
                {warnings.map((warning) => <small className="tag warn" key={warning}>{warning}</small>)}
                {bundle.adversaries.map((a) => <p key={a.id}><b>{a.name}</b><br /><small>Rango {a.tier} · Difficoltà {a.difficulty} · Soglie {a.major ?? '—'}/{a.severe ?? '—'} · PF {a.hp} · Stress {a.stress}</small></p>)}
                <details><summary>Fonte integrale</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{bundle.notes}</pre></details>
              </div>
            </details>}
            {bundle.pcSheets.length > 0 && take('pcSheets') && <PregenModePicker mode={mode} onChange={setMode} />}
            <small className="muted">{characters ? 'Conserva le note di campagna per mantenere anche le varianti non riconosciute.' : 'Avversari, ambienti, carte ed equipaggiamento vanno nel Compendio; le avventure anche nell’archivio di questo browser, con i loro PNG e luoghi.'}</small>
            <div className="row tight">
              <button className="primary" disabled={saving || counts.every((c) => !take(c.key))} onClick={() => void apply()}>
                {saving ? 'Importazione…' : target === 'new' ? 'Crea la campagna' : 'Aggiungi alla campagna'}
              </button>
              <button className="ghost" onClick={onClose}>
                Annulla
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
