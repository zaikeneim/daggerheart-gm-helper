import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { AdversaryEditor, EnvironmentEditor } from '../components/AdversaryEditor.tsx'
import { AdversaryBuilder } from '../components/AdversaryBuilder.tsx'
import { isHomebrewAdversary } from '../rules/adversaryBuilder.ts'
import { Empty, Modal } from '../components/common.tsx'
import { PdfImport } from '../components/PdfImport.tsx'
import { CustomClassLibrary } from '../components/CustomClassEditor.tsx'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { AdversaryBlock, EnvironmentBlock } from '../components/StatBlocks.tsx'
import { ADVERSARY_TYPES } from '../rules/constants.ts'
import { scaleAdversary } from '../rules/scaling.ts'
import { blankAdversary, blankEnvironment } from '../store/factories.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { AdversaryTemplate, AdversaryType, CampaignAdventure, EnvironmentTemplate, Tier } from '../types.ts'
import { thresholdsLabel } from '../utils.ts'
import { navigate, tabFromSlug, useRoute } from '../router.ts'
import { ArmorLibrary, BeastformLibrary, CardLibrary, LootLibrary, WeaponLibrary } from './CompendiumTabs.tsx'
import { PortraitField } from '../components/PortraitField.tsx'
import { GroupedTabs } from '../components/ui/GroupedTabs.tsx'
import { adventureTitlesById, adventuresUsing, inAdventure } from './compendiumAdventures.ts'
import { PRINTED_CARDS_TAB } from '../components/cards/catalogEntries.ts'
import { PrintedCardLibrary } from './PrintedCardLibrary.tsx'
import { adversaryTypeLabel, environmentTypeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

type Tab = 'adversaries' | 'environments' | 'cards' | 'printed' | 'weapons' | 'armors' | 'loot' | 'beastforms' | 'classes'

/** Nome della scheda nell'indirizzo (#/compendio/armi) */
const TAB_SLUG: Record<Tab, string> = { adversaries: 'avversari', environments: 'ambienti', cards: 'carte', printed: PRINTED_CARDS_TAB, weapons: 'armi', armors: 'armature', loot: 'bottino', beastforms: 'forme', classes: 'classi' }

const TABS: { key: Tab; label: string }[] = [
  { key: 'adversaries', label: t('Avversari') },
  { key: 'environments', label: t('Ambienti') },
  { key: 'cards', label: t('Carte dominio') },
  { key: 'printed', label: t('Carte stampabili') },
  { key: 'weapons', label: t('Armi') },
  { key: 'armors', label: t('Armature') },
  { key: 'loot', label: t('Bottino') },
  { key: 'beastforms', label: t('Forme bestiali') },
  { key: 'classes', label: t('Classi della casa') },
]

/** Schede per compito: chi si affronta, cosa usano i personaggi, cosa portano */
const TAB_GROUPS: { label: string; keys: Tab[] }[] = [
  { label: t('Avversari e ambienti'), keys: ['adversaries', 'environments'] },
  { label: t('Personaggi'), keys: ['cards', 'printed', 'beastforms', 'classes'] },
  { label: t('Equipaggiamento'), keys: ['weapons', 'armors', 'loot'] },
]

export function BestiaryView() {
  const counts = useStore(
    useShallow((s) => ({
      adversaries: s.adversaries.length,
      environments: s.environments.length,
      cards: s.domainCards.length,
      weapons: s.weapons.length,
      armors: s.armors.length,
      loot: s.loot.length,
      beastforms: s.beastforms.length,
      classes: s.customClasses.length,
    })),
  )
  const tab = tabFromSlug(TAB_SLUG, useRoute().tab, 'adversaries')
  const setTab = (next: Tab) => navigate({ view: 'bestiary', tab: TAB_SLUG[next] }, { replace: true })
  const [importOpen, setImportOpen] = useState(false)
  const openImport = () => setImportOpen(true)

  return (
    <div className="stack">
      <div className="row between">
        <GroupedTabs
          groups={TAB_GROUPS.map((g) => ({ ...g, tabs: g.keys.map((key) => {
            const label = TABS.find((item) => item.key === key)!.label
            return { key, label: key === 'printed' ? label : `${label} (${counts[key]})` }
          }) }))}
          active={tab}
          onSelect={setTab}
          label={t('Sezioni del compendio')}
        />
        {tab !== 'printed' && <button onClick={() => setImportOpen(true)}>{t('Importa dal PDF del manuale')}</button>}
      </div>
      {tab === 'adversaries' && <AdversaryLibrary onImport={openImport} />}
      {tab === 'environments' && <EnvironmentLibrary onImport={openImport} />}
      {tab === 'cards' && <CardLibrary onImport={openImport} />}
      {tab === 'printed' && <PrintedCardLibrary />}
      {tab === 'weapons' && <WeaponLibrary onImport={openImport} />}
      {tab === 'armors' && <ArmorLibrary onImport={openImport} />}
      {tab === 'loot' && <LootLibrary onImport={openImport} />}
      {tab === 'beastforms' && <BeastformLibrary onImport={openImport} />}
      {tab === 'classes' && <CustomClassLibrary />}
      {importOpen && (
        <Modal title={t('Importa il compendio dal manuale')} onClose={() => setImportOpen(false)}>
          <PdfImport />
        </Modal>
      )}
    </div>
  )
}

/** Filtro per le avventure della campagna: compare solo se qualche avventura usa elementi del compendio */
function AdventureFilter({ adventures, value, onChange }: { adventures: CampaignAdventure[]; value: string; onChange: (adventureId: string) => void }) {
  if (adventures.length === 0) return null
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Filtra per avventura')}>
      <option value="">{t('Tutte le avventure')}</option>
      {adventures.map((a) => (
        <option key={a.adventureId} value={a.adventureId}>
          {a.title}
        </option>
      ))}
    </select>
  )
}

/** Avventura (o avventure) della campagna che usano l'elemento; il titolo completo è nel suggerimento */
function AdventureTag({ titles }: { titles?: string[] }) {
  if (!titles?.length) return null
  return (
    <span className="tag adventure-tag" title={t('Nelle avventure: {join}', { join: titles.join(', ') })}>
      {titles[0]}
      {titles.length > 1 ? ` +${titles.length - 1}` : ''}
    </span>
  )
}

function AdversaryLibrary({ onImport }: { onImport: () => void }) {
  const adversaries = useStore((s) => s.adversaries)
  const { removeAdversary, upsertAdversary } = useStore.getState()
  const [query, setQuery] = useState('')
  const [tier, setTier] = useState<Tier | 0>(0)
  const [type, setType] = useState<AdversaryType | ''>('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<AdversaryTemplate | null>(null)
  const [building, setBuilding] = useState(false)
  const [origin, setOrigin] = useState<'' | 'import' | 'homebrew' | 'other'>('')
  const campaignAdventures = useStore((s) => s.campaign.adventures)
  const [adventure, setAdventure] = useState('')
  const titles = useMemo(() => adventureTitlesById(campaignAdventures, 'adversaryIds'), [campaignAdventures])

  const filtered = useMemo(
    () =>
      adversaries
        .filter((a) => (tier ? a.tier === tier : true))
        .filter((a) => (type ? a.type === type : true))
        .filter((a) => !origin || (origin === 'import' ? a.source === 'import' : origin === 'homebrew' ? isHomebrewAdversary(a) : a.source === 'custom' && !isHomebrewAdversary(a)))
        .filter((a) => inAdventure(campaignAdventures, 'adversaryIds', adventure, a.id))
        .filter((a) => {
          const q = query.trim().toLowerCase()
          return !q || a.name.toLowerCase().includes(q) || a.motives.toLowerCase().includes(q) || a.description.toLowerCase().includes(q)
        })
        .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name)),
    [adversaries, query, tier, type, origin, campaignAdventures, adventure],
  )
  const selected = adversaries.find((a) => a.id === selectedId) ?? null

  return (
    <div className="split">
      <aside className="stack">
        <div className="row">
          <input className="grow" placeholder={t('Cerca per nome o movente…')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="primary" onClick={() => setEditing(blankAdversary(tier || 1, type || 'Standard'))}>
            {t('+ Nuovo')}
          </button>
          <button onClick={() => setBuilding(true)} title={t('Rango e tipo, poi i valori proposti dai blocchi del compendio e dalla tabella')}>
            {t('Dalle regole…')}
          </button>
        </div>
        <div className="row tight">
          <select value={tier} onChange={(e) => setTier(parseInt(e.target.value, 10) as Tier | 0)} aria-label={t('Filtra per rango')}>
            <option value={0}>{t('Tutti i ranghi')}</option>
            {[1, 2, 3, 4].map((item) => (
              <option key={item} value={item}>
                {t('Rango {t}', { t: item })}
              </option>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value as AdversaryType | '')} aria-label={t('Filtra per tipo')}>
            <option value="">{t('Tutti i tipi')}</option>
            {ADVERSARY_TYPES.map((item) => (
              <option key={item.type} value={item.type}>
                {adversaryTypeLabel(item.type)}
              </option>
            ))}
          </select>
          <select value={origin} onChange={(e) => setOrigin(e.target.value as typeof origin)} aria-label={t('Filtra per origine')}>
            <option value="">{t('Tutte le origini')}</option>
            <option value="import">{t('Dai manuali')}</option>
            <option value="homebrew">{t('Homebrew')}</option>
            <option value="other">{t('Altri personalizzati (avventure)')}</option>
          </select>
          <AdventureFilter adventures={adventuresUsing(campaignAdventures, 'adversaryIds')} value={adventure} onChange={setAdventure} />
        </div>
        {adversaries.length === 0 ? (
          <Empty>
            {t('Il bestiario è vuoto.')}
            <br />
            <button className="primary" style={{ marginTop: '0.6rem' }} onClick={onImport}>
              {t('Importa dal PDF del manuale')}
            </button>
            <br />
            <small>{t('oppure crea avversari personalizzati con "+ Nuovo".')}</small>
          </Empty>
        ) : (
          <div className="stack tight" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
            {filtered.map((a) => (
              <button key={a.id} className={`card ${a.id === selectedId ? 'selected' : ''}`} style={{ textAlign: 'left', padding: '0.45rem 0.7rem' }} onClick={() => setSelectedId(a.id)}>
                <div className="row between">
                  <b>{a.name}</b>
                  <span className="row tight">
                    <span className="tag" title={t('Rango')}>R{a.tier}</span>
                    <span className="tag">{adversaryTypeLabel(a.type)}</span>
                    {isHomebrewAdversary(a) && <span className="tag hope">{t('homebrew')}</span>}
                    <AdventureTag titles={titles.get(a.id)} />
                  </span>
                </div>
                <small className="muted">
                  {t('Diff {difficulty} · Soglie {thresholdsLabel} · PF {hp}', { difficulty: a.difficulty, thresholdsLabel: thresholdsLabel(a.major, a.severe), hp: a.hp })} · {a.damage}
                </small>
              </button>
            ))}
            {filtered.length === 0 && <p className="muted">{t('Nessun risultato.')}</p>}
          </div>
        )}
      </aside>
      <section>
        {selected ? (
          <div className="panel stack">
            <div className="row between">
              <h2>{selected.name}</h2>
              <div className="row tight">
                <button onClick={() => setEditing(selected.source === 'import' ? { ...selected } : selected)}>{selected.source === 'import' ? t('Copia e modifica') : t('Modifica')}</button>
                <select
                  value=""
                  aria-label={t('Scala a un altro rango')}
                  onChange={(e) => {
                    const item = parseInt(e.target.value, 10) as Tier
                    if (!item) return
                    // copia fatta dal tavolo, come «Copia e modifica»
                    const scaled = { ...scaleAdversary(selected, item, uid('adv')), homebrew: true }
                    upsertAdversary(scaled)
                    setSelectedId(scaled.id)
                  }}
                >
                  <option value="">{t('Scala a un altro rango…')}</option>
                  {[1, 2, 3, 4]
                    .filter((item) => item !== selected.tier)
                    .map((item) => (
                      <option key={item} value={item}>
                        {t('Rango {t}', { t: item })}
                      </option>
                    ))}
                </select>
                {selected.source === 'custom' && (
                  <button
                    className="danger"
                    onClick={async () => {
                      if (await confirmDialog({ title: t('Eliminare {name}?', { name: selected.name }), message: t('L’avversario sparisce dal compendio; gli scontri preparati che lo usano lo perdono.'), confirmLabel: t('Elimina'), danger: true })) {
                        removeAdversary(selected.id)
                        setSelectedId(null)
                      }
                    }}
                  >
                    {t('Elimina')}
                  </button>
                )}
              </div>
            </div>
            <PortraitField kind="avversario" name={selected.name} imageKey={selected.portraitKey} onChange={(portraitKey) => upsertAdversary({ ...selected, portraitKey })} />
            <AdversaryBlock a={selected} />
          </div>
        ) : (
          <Empty>{t('Seleziona un avversario per vedere la scheda.')}</Empty>
        )}
      </section>
      {editing && <AdversaryEditor initial={editing} onClose={() => setEditing(null)} onSaved={(saved) => setSelectedId(saved.id)} />}
      {building && <AdversaryBuilder seed={{ tier: tier || 1, type: type || 'Standard' }} onClose={() => setBuilding(false)} onSaved={(saved) => setSelectedId(saved.id)} />}
    </div>
  )
}

function EnvironmentLibrary({ onImport }: { onImport: () => void }) {
  const environments = useStore((s) => s.environments)
  const removeEnvironment = useStore((s) => s.removeEnvironment)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<EnvironmentTemplate | null>(null)
  const selected = environments.find((e) => e.id === selectedId) ?? null
  const campaignAdventures = useStore((s) => s.campaign.adventures)
  const [adventure, setAdventure] = useState('')
  const titles = useMemo(() => adventureTitlesById(campaignAdventures, 'environmentIds'), [campaignAdventures])
  const sorted = environments.filter((e) => inAdventure(campaignAdventures, 'environmentIds', adventure, e.id)).sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name))

  return (
    <div className="split">
      <aside className="stack">
        <div className="row between">
          <h3>{t('Ambienti')}</h3>
          <button className="primary" onClick={() => setEditing(blankEnvironment())}>
            {t('+ Nuovo')}
          </button>
        </div>
        <AdventureFilter adventures={adventuresUsing(campaignAdventures, 'environmentIds')} value={adventure} onChange={setAdventure} />
        {environments.length === 0 ? (
          <Empty>
            {t('Nessun ambiente.')}
            <br />
            <button style={{ marginTop: '0.6rem' }} onClick={onImport}>
              {t('Importa dal PDF')}
            </button>
          </Empty>
        ) : (
          sorted.map((e) => (
            <button key={e.id} className={`card ${e.id === selectedId ? 'selected' : ''}`} style={{ textAlign: 'left', padding: '0.45rem 0.7rem' }} onClick={() => setSelectedId(e.id)}>
              <div className="row between">
                <b>{e.name}</b>
                <span className="row tight">
                  <span className="tag" title={t('Rango')}>R{e.tier}</span>
                  <span className="tag">{environmentTypeLabel(e.type)}</span>
                  <AdventureTag titles={titles.get(e.id)} />
                </span>
              </div>
            </button>
          ))
        )}
      </aside>
      <section>
        {selected ? (
          <div className="panel stack">
            <div className="row between">
              <h2>{selected.name}</h2>
              <div className="row tight">
                <button onClick={() => setEditing({ ...selected })}>{selected.source === 'import' ? t('Copia e modifica') : t('Modifica')}</button>
                {selected.source === 'custom' && (
                  <button
                    className="danger"
                    onClick={async () => {
                      if (await confirmDialog({ title: t('Eliminare {name}?', { name: selected.name }), message: t('L’ambiente sparisce dal compendio.'), confirmLabel: t('Elimina'), danger: true })) {
                        removeEnvironment(selected.id)
                        setSelectedId(null)
                      }
                    }}
                  >
                    {t('Elimina')}
                  </button>
                )}
              </div>
            </div>
            <EnvironmentBlock e={selected} />
          </div>
        ) : (
          <Empty>{t('Seleziona un ambiente.')}</Empty>
        )}
      </section>
      {editing && <EnvironmentEditor initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
