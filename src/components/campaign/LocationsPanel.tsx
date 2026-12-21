import { useEffect, useMemo, useRef, useState } from 'react'
import {
  isNpc,
  locationAdversaries,
  locationEnvironments,
  locationNpcs,
  locationTables,
  locationTemplate,
  newLocation,
  npcFromEntry,
  parseLocationMarkdown,
  randomTableFrom,
  type LocationBlock,
  type LocationDoc,
  type LocationEntry,
  type LocationSection,
} from '../../rules/locations.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { CampaignLocation } from '../../types.ts'
import { downloadText } from '../../utils.ts'
import { Empty, Field, Modal } from '../common.tsx'
import { AdversaryBlock, EnvironmentBlock } from '../StatBlocks.tsx'
import { confirmDialog } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { documentMarkdown } from '../../import/documentText.ts'
import { gearFromEntries } from '../../import/campaignBundle.ts'
import { mappablePlaces, pinNamed } from '../../rules/locationPins.ts'
import { openCampaignTab } from '../../views/campaignTab.ts'
import { useMapLinks } from './mapLinks.ts'
import { t, tn } from '../../i18n/i18n.ts'

const NO_LOCATIONS: CampaignLocation[] = []

function saveLocations(list: CampaignLocation[]): void {
  useStore.getState().setCampaign({ locations: list })
}

function patchLocation(id: string, patch: Partial<CampaignLocation>): void {
  const list = useStore.getState().campaign.locations ?? []
  saveLocations(list.map((l) => (l.id === id ? { ...l, ...patch } : l)))
}

const createLocation = (markdown: string, fileName?: string) => newLocation(uid('loc'), markdown, fileName)

/**
 * Luoghi della campagna: regioni e posti descritti in Markdown, con tabelle da tirare,
 * PNG da portare nella campagna e avversari o ambienti da aggiungere al compendio.
 */
export function LocationsPanel() {
  const locations = useStore((s) => s.campaign.locations ?? NO_LOCATIONS)
  // arrivando dalla mappa si apre il luogo del segnaposto
  const [openId, setOpenId] = useState<string | null>(() => useMapLinks.getState().openLocationId ?? locations[0]?.id ?? null)
  useEffect(() => {
    if (useMapLinks.getState().openLocationId) useMapLinks.setState({ openLocationId: null })
    return useMapLinks.subscribe((s) => {
      if (!s.openLocationId) return
      setOpenId(s.openLocationId)
      useMapLinks.setState({ openLocationId: null })
    })
  }, [])
  const [editing, setEditing] = useState<CampaignLocation | null>(null)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const open = locations.find((l) => l.id === openId) ?? null

  async function importFiles(files: FileList) {
    const added: CampaignLocation[] = []
    for (const f of Array.from(files)) {
      const text = await documentMarkdown(f)
      if (!/^\s*#\s/m.test(text)) {
        setMsg(t('«{name}» non sembra un luogo in Markdown: serve almeno un titolo «# Nome».', { name: f.name }))
        continue
      }
      added.push(createLocation(text, f.name))
    }
    if (!added.length) return
    saveLocations([...locations, ...added])
    setOpenId(added[0].id)
    setMsg(added.length === 1 ? t('Luogo «{name}» importato.', { name: added[0].name }) : t('{addedCount} luoghi importati.', { addedCount: added.length }))
  }

  return (
    <div className="stack">
      <section className="panel stack tight">
        <div className="row between">
          <h3>{t('Luoghi')}</h3>
          <span className="row tight">
            <button className="small" onClick={() => fileRef.current?.click()}>
              <Icon name="import" />{' '}{t('Importa (.md, Word, PDF)…')}
            </button>
            <button className="small primary" onClick={() => setEditing(createLocation(locationTemplate(t('Nuovo luogo'))))}>
              {t('+ Nuovo luogo')}
            </button>
          </span>
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,.txt,.docx,.pdf,text/markdown,text/plain"
            multiple
            hidden
            onChange={(e) => {
              const files = e.target.files
              if (files?.length) void importFiles(files).finally(() => (e.target.value = ''))
            }}
          />
        </div>
        <small className="muted">
          {t('Regioni, foreste, città: ogni luogo ha tratti distintivi, principi per il GM, punti di riferimento, insediamenti, fazioni con i loro PNG, momenti di Speranza e Paura da tirare, voci, bottino, avversari e ambienti. Si scrivono in Markdown («# Nome», «## Sezione», «### Voce», elenchi numerati per le tabelle).')}
        </small>
        {msg && <small className="tag">{msg}</small>}
        {locations.length > 0 && (
          <div className="row tight">
            {locations.map((l) => (
              <button key={l.id} className={`small ${l.id === openId ? 'active' : ''}`} onClick={() => setOpenId(l.id)}>
                {l.name}
              </button>
            ))}
          </div>
        )}
      </section>
      {locations.length === 0 && <Empty>{t('Nessun luogo. Importa un file .md oppure creane uno nuovo dal modello.')}</Empty>}
      {open && <LocationReader key={open.id} location={open} onEdit={() => setEditing(open)} onRemoved={() => setOpenId(null)} />}
      {editing && (
        <LocationEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={(loc) => {
            const exists = locations.some((l) => l.id === loc.id)
            saveLocations(exists ? locations.map((l) => (l.id === loc.id ? loc : l)) : [...locations, loc])
            setOpenId(loc.id)
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}

function LocationEditor({ initial, onClose, onSave }: { initial: CampaignLocation; onClose: () => void; onSave: (l: CampaignLocation) => void }) {
  const [markdown, setMarkdown] = useState(initial.markdown)
  const name = parseLocationMarkdown(markdown).name
  return (
    <Modal title={name || t('Luogo')} onClose={onClose} wide dirty={markdown !== initial.markdown}>
      <small className="muted">{t('«# Nome», «> sottotitolo», «- Etichetta: valore» per i dati, «## Sezione», «### Voce», «#### Sottovoce». Gli elenchi numerati diventano tabelle da tirare; una voce con «- Motivazione:» è un PNG.')}</small>
      <textarea className="mono" rows={24} value={markdown} onChange={(e) => setMarkdown(e.target.value)} aria-label={t('Testo del luogo in Markdown')} />
      <div className="row tight">
        <button className="primary" disabled={!markdown.trim()} onClick={() => onSave({ ...initial, markdown, name: name || initial.name })}>
          {t('Salva')}
        </button>
        <button className="ghost" onClick={onClose}>
          {t('Annulla')}
        </button>
      </div>
    </Modal>
  )
}

function LocationReader({ location, onEdit, onRemoved }: { location: CampaignLocation; onEdit: () => void; onRemoved: () => void }) {
  const doc = useMemo(() => parseLocationMarkdown(location.markdown), [location.markdown])
  const adversaries = useMemo(() => locationAdversaries(doc, location.id), [doc, location.id])
  const environments = useMemo(() => locationEnvironments(doc, location.id), [doc, location.id])
  // bottino del luogo: armi, armature, oggetti e consumabili per il compendio
  const gear = useMemo(() => gearFromEntries(doc.sections.filter((s) => s.kind === 'loot').flatMap((s) => s.entries), `loc~${location.id}`), [doc, location.id])
  const gearCount = gear.loot.length + gear.weapons.length + gear.armors.length
  const compendiumLabel = [
    adversaries.length && tn(adversaries.length, '{n} avversario', '{n} avversari'),
    environments.length && tn(environments.length, '{n} ambiente', '{n} ambienti'),
    gear.weapons.length && tn(gear.weapons.length, '{n} arma', '{n} armi'),
    gear.armors.length && tn(gear.armors.length, '{n} armatura', '{n} armature'),
    gear.loot.length && tn(gear.loot.length, '{n} oggetto', '{n} oggetti'),
  ]
    .filter(Boolean)
    .join(', ')
  const tables = useMemo(() => locationTables(doc), [doc])
  const npcs = useMemo(() => locationNpcs(doc), [doc])
  const campaignNpcs = useStore((s) => s.campaign.npcs)
  const campaignTables = useStore((s) => s.campaign.tables)
  const library = useStore((s) => s.adversaries)
  const [msg, setMsg] = useState('')
  const name = doc.name || location.name
  const inCompendium = adversaries.filter((a) => library.some((x) => x.id === a.id)).length

  function addNpc(entry: LocationEntry, where: string) {
    const list = campaignNpcs ?? []
    if (list.some((n) => n.name === entry.title)) {
      setMsg(t('{title} è già tra i PNG della campagna.', { title: entry.title }))
      return
    }
    useStore.getState().setCampaign({ npcs: [...list, npcFromEntry(entry, uid('npc'), where)] })
    setMsg(t('{title} aggiunto ai PNG della campagna.', { title: entry.title }))
  }

  function addAllNpcs() {
    const list = campaignNpcs ?? []
    const fresh = npcs.filter((n) => !list.some((x) => x.name === n.entry.title)).map((n) => npcFromEntry(n.entry, uid('npc'), n.where))
    useStore.getState().setCampaign({ npcs: [...list, ...fresh] })
    setMsg(fresh.length ? t('{freshCount} PNG aggiunti alla campagna.', { freshCount: fresh.length }) : t('Tutti i PNG del luogo sono già nella campagna.'))
  }

  function addTable(title: string, items: string[]) {
    const item = randomTableFrom(title, items, uid('tab'), name)
    if (campaignTables.some((x) => x.name === item.name)) {
      setMsg(t('La tabella «{name}» è già negli Strumenti della campagna.', { name: item.name }))
      return
    }
    useStore.getState().setCampaign({ tables: [...campaignTables, item] })
    setMsg(t('Tabella «{name}» aggiunta agli Strumenti della campagna.', { name: item.name }))
  }

  function addToCompendium() {
    const { upsertAdversary, upsertEnvironment } = useStore.getState()
    adversaries.forEach(upsertAdversary)
    environments.forEach(upsertEnvironment)
    // la versione nuova sostituisce quella con lo stesso id
    const merge = <T extends { id: string }>(list: T[], add: T[]) => [...list.filter((x) => !add.some((a) => a.id === x.id)), ...add]
    if (gearCount) useStore.setState((s) => ({ loot: merge(s.loot, gear.loot), weapons: merge(s.weapons, gear.weapons), armors: merge(s.armors, gear.armors) }))
    setMsg(t('Nel compendio da {name}: {compendiumLabel}.', { name, compendiumLabel }))
  }

  return (
    <section className="panel stack location">
      <div className="row between">
        <div className="stack tight">
          <h2>{name}</h2>
          {doc.tagline && <small className="muted">{doc.tagline}</small>}
        </div>
        <span className="row tight">
          <button className="small" onClick={onEdit}>
            <Icon name="edit" />{' '}{t('Modifica')}
          </button>
          <button className="small ghost" onClick={() => downloadText(`${name}.md`, location.markdown, 'text/markdown;charset=utf-8')}>
            <Icon name="download" />{' '}{t('Esporta .md')}
          </button>
          <button
            className="small ghost"
            aria-label={t('Elimina {name}', { name })}
            onClick={async () => {
              if (!(await confirmDialog({ title: t('Eliminare «{name}» dalla campagna?', { name }), message: t('PNG, tabelle e avversari già aggiunti restano.'), confirmLabel: t('Elimina'), danger: true }))) return
              saveLocations((useStore.getState().campaign.locations ?? []).filter((l) => l.id !== location.id))
              onRemoved()
            }}
          >
            <Icon name="trash" />
          </button>
        </span>
      </div>
      {doc.facts.length > 0 && <Facts facts={doc.facts} />}
      <Blocks blocks={doc.blocks} />

      {(tables.length > 0 || npcs.length > 0 || adversaries.length + environments.length > 0) && (
        <div className="panel inset stack tight">
          <b>{t('Al tavolo')}</b>
          {tables.map((item) => (
            <RollableTable key={item.title} title={item.title} items={item.items} onAdd={() => addTable(item.title, item.items)} />
          ))}
          <div className="row tight">
            {npcs.length > 0 && (
              <button className="small" onClick={addAllNpcs}>
                + {t('{npcsCount} PNG nella campagna', { npcsCount: npcs.length })}
              </button>
            )}
            {adversaries.length + environments.length + gearCount > 0 && (
              <button className="small" onClick={addToCompendium}>
                + {t('{compendiumLabel} nel compendio', { compendiumLabel })}
                {inCompendium > 0 && t(' (aggiorna)')}
              </button>
            )}
          </div>
          {msg && <small className="tag">{msg}</small>}
        </div>
      )}

      <PlacesOnMap doc={doc} fallbackName={location.name} />

      {doc.sections.map((s, i) => (
        <SectionView key={`${s.title}-${i}`} section={s} location={location.id} doc={doc} onNpc={addNpc} />
      ))}

      <Field label={t('Note del GM su questo luogo (non entrano nel file .md)')}>
        <textarea rows={3} value={location.notes} onChange={(e) => patchLocation(location.id, { notes: e.target.value })} />
      </Field>
      {location.fileName && <small className="muted">{t('Importato da {fileName}', { fileName: location.fileName })}</small>}
    </section>
  )
}

function RollableTable({ title, items, onAdd }: { title: string; items: string[]; onAdd: () => void }) {
  const [roll, setRoll] = useState<number | null>(null)
  return (
    <div className="stack tight">
      <div className="row tight">
        <button
          className="small"
          onClick={() => {
            const r = Math.floor(Math.random() * items.length) + 1
            setRoll(r)
            useStore.getState().addLog('roll', `${title} (d${items.length}): ${r} — ${items[r - 1]}`)
          }}
        >
          <Icon name="dice" /> {title} (d{items.length})
        </button>
        <button className="small ghost" onClick={onAdd} title={t('Copia la tabella negli Strumenti della campagna')}>
          {t('+ Strumenti')}
        </button>
      </div>
      {roll !== null && (
        <p className="roll-result">
          <b>{roll}</b> — {items[roll - 1]}
        </p>
      )}
    </div>
  )
}

function Facts({ facts }: { facts: { label: string; value: string }[] }) {
  return (
    <dl className="location-facts">
      {facts.map((f, i) => (
        <div key={i}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** "**grassetto**" e "*corsivo*" nel testo dei luoghi */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : p,
      )}
    </>
  )
}

function Blocks({ blocks }: { blocks: LocationBlock[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.type === 'p')
          return (
            <p key={i}>
              <Inline text={b.text} />
            </p>
          )
        if (b.type === 'quote')
          return (
            <blockquote key={i}>
              <Inline text={b.text} />
            </blockquote>
          )
        const List = b.type === 'table' ? 'ol' : 'ul'
        return (
          <div key={i} className="stack tight">
            {b.label && <small className="muted">{b.label}</small>}
            <List>
              {b.items.map((it, j) => (
                <li key={j}>
                  <Inline text={it} />
                </li>
              ))}
            </List>
          </div>
        )
      })}
    </>
  )
}

function EntryView({ entry, where, onNpc, depth }: { entry: LocationEntry; where: string; onNpc: (e: LocationEntry, where: string) => void; depth: number }) {
  const npc = isNpc(entry)
  const Title = depth === 0 ? 'h4' : 'h5'
  return (
    <div className={`stack tight location-entry ${npc ? 'npc' : ''}`}>
      <div className="row between">
        <Title>{entry.title}</Title>
        {npc && (
          <button className="small ghost" onClick={() => onNpc(entry, where)} title={t('Aggiungi ai PNG importanti della campagna')}>
            {t('+ PNG')}
          </button>
        )}
      </div>
      {entry.facts.length > 0 && <Facts facts={entry.facts} />}
      <Blocks blocks={entry.blocks} />
      {entry.children.map((c, i) => (
        <EntryView key={`${c.title}-${i}`} entry={c} where={npc ? where : entry.title} onNpc={onNpc} depth={depth + 1} />
      ))}
    </div>
  )
}

function SectionView({ section, location, doc, onNpc }: { section: LocationSection; location: string; doc: LocationDoc; onNpc: (e: LocationEntry, where: string) => void }) {
  // avversari e ambienti si mostrano come schede di gioco
  const blocks =
    section.kind === 'adversaries'
      ? locationAdversaries({ ...doc, sections: [section] }, location).map((a) => <AdversaryBlock key={a.id} a={a} />)
      : section.kind === 'environments'
        ? locationEnvironments({ ...doc, sections: [section] }, location).map((e) => <EnvironmentBlock key={e.id} e={e} />)
        : null
  return (
    <details className="location-section" open={section.kind !== 'adversaries' && section.kind !== 'environments' && section.kind !== 'loot'}>
      <summary>
        <b>{section.title}</b>
        {section.entries.length > 0 && <span className="muted"> ({section.entries.length})</span>}
      </summary>
      <div className="stack">
        <Blocks blocks={section.blocks} />
        {blocks ?? section.entries.map((e, i) => <EntryView key={`${e.title}-${i}`} entry={e} where={section.title} onNpc={onNpc} depth={0} />)}
      </div>
    </details>
  )
}

/** Il luogo, i suoi punti di riferimento e insediamenti: già sulla mappa o da posizionare */
function PlacesOnMap({ doc, fallbackName }: { doc: LocationDoc; fallbackName: string }) {
  const pins = useStore((s) => s.campaign.pins)
  const hasMap = useStore((s) => !!s.campaign.mapKey)
  const places = useMemo(() => mappablePlaces(doc, fallbackName), [doc, fallbackName])
  if (places.length === 0) return null
  return (
    <details className="location-section">
      <summary>
        <b>{t('Sulla mappa')}</b> <span className="muted">({t('{count} di {placesCount}', { count: places.filter((p) => pinNamed(p.name, pins)).length, placesCount: places.length })})</span>
      </summary>
      <div className="stack tight">
        {!hasMap && <small className="muted">{t('Carica prima un’immagine in Campagna → Mappa.')}</small>}
        {places.map((p) => {
          const pin = pinNamed(p.name, pins)
          return (
            <div key={`${p.section}-${p.name}`} className="row between">
              <span>
                {p.name} {p.section && <small className="muted">· {p.section}</small>}
              </span>
              {pin ? (
                <small className="tag">{t('sulla mappa')}{pin.revealed === false ? t(' · nascosto') : ''}</small>
              ) : (
                <button
                  className="small ghost"
                  disabled={!hasMap}
                  onClick={() => {
                    useMapLinks.setState({ placing: { label: p.name, note: p.note } })
                    openCampaignTab('map')
                  }}
                >
                  {t('Posiziona sulla mappa')}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </details>
  )
}

