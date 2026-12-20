import { useMemo, useState } from 'react'
import { Empty } from '../components/common.tsx'
import { CustomCardModal } from '../components/pc/DomainCardsPanel.tsx'
import { DOMAINS, domainLabel } from '../rules/constants.ts'
import { LOOT_RARITIES, rollLoot } from '../rules/equipment.ts'
import { giveItem } from '../store/factories.ts'
import { useStore } from '../store/useStore.ts'
import type { LootEntry, LootKind, Tier, WeaponCategory } from '../types.ts'
import { weaponSummary } from '../utils.ts'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { Icon } from '../components/ui/Icon.tsx'
import { domainIconName } from '../components/ui/gameGlyphs.ts'
import { FormDetails } from '../components/pc/BeastformModal.tsx'
import { fold } from '../storage/bookIndex.ts'
import { CatalogCards, CatalogLayoutButtons } from '../components/cards/CatalogCards.tsx'
import { armorCatalogEntry, lootCatalogEntry, weaponCatalogEntry } from '../components/cards/catalogEntries.ts'
import { useCatalogLayout } from '../components/cards/useCatalogLayout.ts'
import { CardImage } from '../components/cards/CardFace.tsx'
import { domainCardImageKey } from '../components/cards/domainCardImage.ts'
import { usePrintedCards } from '../storage/printedCards.ts'
import { HOMEBREW_CARD_IMAGE_PREFIX } from '../storage/storageInfo.ts'
import { cardTypeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

function useQuery() {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const match = (...fields: string[]) => !q || fields.some((f) => f.toLowerCase().includes(q))
  return { query, setQuery, match }
}

function NeedsImport({ what, onImport }: { what: string; onImport: () => void }) {
  return (
    <Empty>
      {t('{what} nel compendio.', { what })}
      <br />
      <button className="primary" style={{ marginTop: '0.6rem' }} onClick={onImport}>
        {t('Importa dal PDF del manuale')}
      </button>
    </Empty>
  )
}

export function CardLibrary({ onImport }: { onImport: () => void }) {
  const cards = useStore((s) => s.domainCards)
  const { cards: printed } = usePrintedCards()
  const homebrewDomains = useStore((s) => s.homebrew?.domains)
  const { upsertDomainCard, removeDomainCard } = useStore.getState()
  const [query, setQuery] = useState('')
  const [domain, setDomain] = useState('')
  const [level, setLevel] = useState(0)
  const [order, setOrder] = useState<'domain' | 'name' | 'level'>('domain')
  const { layout, chooseLayout } = useCatalogLayout('cards')
  const [creating, setCreating] = useState(false)
  const domains = useMemo(() => [...new Set([...DOMAINS, ...(homebrewDomains?.map((d) => d.name) ?? []), ...cards.map((c) => c.domain)])], [cards, homebrewDomains])
  const needle = fold(query.trim())
  const filtered = cards
    .filter((c) => (!domain || c.domain === domain) && (!level || c.level === level) &&
      (!needle || [c.name, c.text, domainLabel(c.domain), c.domain].some((value) => fold(value).includes(needle))))
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name, 'it')
      if (order === 'name') return byName
      if (order === 'level') return a.level - b.level || byName
      return domainLabel(a.domain).localeCompare(domainLabel(b.domain), 'it') || a.level - b.level || byName
    })

  return (
    <div className="stack">
      <div className="row">
        <input type="search" className="grow" aria-label={t('Cerca carte dominio')} placeholder={t('Cerca nel nome o nel testo…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={domain} onChange={(e) => setDomain(e.target.value)} aria-label={t('Filtra per dominio')}>
          <option value="">{t('Tutti i domini')}</option>
          {domains.map((d) => (
            <option key={d} value={d}>
              {domainLabel(d)}
            </option>
          ))}
        </select>
        <select value={level} onChange={(e) => setLevel(parseInt(e.target.value, 10))} aria-label={t('Filtra per livello')}>
          <option value={0}>{t('Tutti i livelli')}</option>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((l) => (
            <option key={l} value={l}>
              {t('Livello {l}', { l })}
            </option>
          ))}
        </select>
        <button className="primary" onClick={() => setCreating(true)}>
          {t('+ Carta personalizzata')}
        </button>
      </div>
      {cards.length > 0 && <div className="row between">
        <span className="muted" role="status">{filtered.length} {filtered.length === 1 ? 'carta' : 'carte'}</span>
        <div className="row tight">
          <label>{t('Ordina per')}{' '}<select value={order} onChange={(event) => {
            const value = event.target.value
            if (value === 'domain' || value === 'name' || value === 'level') setOrder(value)
          }}>
            <option value="domain">{t('Dominio')}</option>
            <option value="name">{t('Nome')}</option>
            <option value="level">{t('Livello')}</option>
          </select></label>
          <CatalogLayoutButtons layout={layout} onChange={chooseLayout} />
        </div>
      </div>}
      {cards.length === 0 ? (
        <NeedsImport what={t('Nessuna carta dominio')} onImport={onImport} />
      ) : (
        <CatalogCards
          cards={filtered.map((card) => ({
            ...card, title: card.name, icon: domainIconName(card.domain), image: domainCardImageKey(card, printed),
            subtitle: t('{domainLabel} · Livello {level} · {cardTypeLabel} · Richiamo {recallCost}', { domainLabel: domainLabel(card.domain), level: card.level, cardTypeLabel: cardTypeLabel(card.type), recallCost: card.recallCost }),
          }))}
          layout={layout}
          details={(card) => <>
            <p className="search-preview-text">{card.text}</p>
            {card.image && <div className="catalog-printed-image"><CardImage blobKey={card.image} alt={card.name} fallback={null} /></div>}
            {card.source === 'custom' && <div className="row between">
              <small className="muted">{card.image?.startsWith(HOMEBREW_CARD_IMAGE_PREFIX) ? t('Carta homebrew da PDF') : t('Carta personalizzata')}</small>
              <button className="small ghost" onClick={async () => (await confirmDialog({ title: t('Eliminare {name}?', { name: card.name }), confirmLabel: t('Elimina'), danger: true })) && removeDomainCard(card.id)}>{t('Elimina')}</button>
            </div>}
          </>}
        />
      )}
      {creating && (
        <CustomCardModal
          defaultDomain={domain || DOMAINS[0]}
          onSave={(c) => {
            upsertDomainCard(c)
            setCreating(false)
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  )
}

export function WeaponLibrary({ onImport }: { onImport: () => void }) {
  const weapons = useStore((s) => s.weapons)
  const { query, setQuery, match } = useQuery()
  const [tier, setTier] = useState(0)
  const [category, setCategory] = useState<WeaponCategory | ''>('')
  const [magic, setMagic] = useState<'' | 'phy' | 'mag'>('')
  const { layout, chooseLayout } = useCatalogLayout('equipment')
  const filtered = weapons.filter(
    (w) => (!tier || w.tier === tier) && (!category || w.category === category) && (!magic || w.damageType.includes(magic)) && match(w.name, w.feature, w.trait, w.frame ?? ''),
  )
  if (weapons.length === 0) return <NeedsImport what={t('Nessuna arma')} onImport={onImport} />
  return (
    <div className="stack">
      <div className="row">
        <input className="grow" placeholder={t('Cerca…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={tier} onChange={(e) => setTier(parseInt(e.target.value, 10))} aria-label={t('Filtra per rango')}>
          <option value={0}>{t('Tutti i ranghi')}</option>
          {[1, 2, 3, 4].map((el) => (
            <option key={el} value={el}>
              {t('Rango {t}', { t: el })}
            </option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value as WeaponCategory | '')} aria-label={t('Filtra per categoria')}>
          <option value="">{t('Primarie e secondarie')}</option>
          <option value="primary">{t('Primarie')}</option>
          <option value="secondary">{t('Secondarie')}</option>
        </select>
        <select value={magic} onChange={(e) => setMagic(e.target.value as '' | 'phy' | 'mag')} aria-label={t('Filtra per tipo di danno')}>
          <option value="">{t('Fisiche e magiche')}</option>
          <option value="phy">{t('Fisiche')}</option>
          <option value="mag">{t('Magiche')}</option>
        </select>
      </div>
      <CatalogLayoutButtons layout={layout} onChange={chooseLayout} listLabel={t('Tabella')} label={t('Vista delle armi')} />
      {layout === 'grid' ? <CatalogCards cards={filtered.map(weaponCatalogEntry)} layout="grid"
        details={(card) => <p className="search-preview-text">{card.text || t('Nessuna caratteristica indicata.')}</p>} />
      : <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('Nome')}</th>
            <th>T</th>
            <th>{t('Tipo')}</th>
            <th>{t('Statistiche')}</th>
            <th>{t('Caratteristica')}</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((w) => (
            <tr key={w.id}>
              <td>
                <b>{w.name}</b>
                {w.frame && <span className="tag" title={t('Equipaggiamento di un modello di campagna')}>{w.frame}</span>}
              </td>
              <td>{w.tier}</td>
              <td>{w.category === 'primary' ? t('Primaria') : t('Secondaria')}</td>
              <td className="nowrap">{weaponSummary(w)}</td>
              <td>{w.feature || <span className="muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>}
    </div>
  )
}

export function ArmorLibrary({ onImport }: { onImport: () => void }) {
  const armors = useStore((s) => s.armors)
  const { query, setQuery, match } = useQuery()
  const [tier, setTier] = useState(0)
  const { layout, chooseLayout } = useCatalogLayout('equipment')
  if (armors.length === 0) return <NeedsImport what={t('Nessuna armatura')} onImport={onImport} />
  const filtered = armors.filter((a) => (!tier || a.tier === tier) && match(a.name, a.feature, a.frame ?? ''))
  return (
    <div className="stack">
      <div className="row">
        <input className="grow" placeholder={t('Cerca…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={tier} onChange={(e) => setTier(parseInt(e.target.value, 10))} aria-label={t('Filtra per rango')}>
          <option value={0}>{t('Tutti i ranghi')}</option>
          {[1, 2, 3, 4].map((el) => (
            <option key={el} value={el}>
              {t('Rango {t}', { t: el })}
            </option>
          ))}
        </select>
      </div>
      <CatalogLayoutButtons layout={layout} onChange={chooseLayout} listLabel={t('Tabella')} label={t('Vista delle armature')} />
      {layout === 'grid' ? <CatalogCards cards={filtered.map(armorCatalogEntry)} layout="grid"
        details={(card) => <p className="search-preview-text">{card.text || t('Nessuna caratteristica indicata.')}</p>} />
      : <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('Nome')}</th>
            <th>T</th>
            <th>{t('Soglie base')}</th>
            <th>{t('Punteggio')}</th>
            <th>{t('Caratteristica')}</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((a) => (
            <tr key={a.id}>
              <td>
                <b>{a.name}</b>
                {a.frame && <span className="tag" title={t('Equipaggiamento di un modello di campagna')}>{a.frame}</span>}
              </td>
              <td>{a.tier}</td>
              <td className="nowrap">
                {a.baseMajor} / {a.baseSevere}
              </td>
              <td>{a.baseScore}</td>
              <td>{a.feature || <span className="muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>}
      <small className="muted">{t('Le soglie finali sono quelle base + il livello del PG. Punteggio armatura massimo: 12.')}</small>
    </div>
  )
}

export function LootLibrary({ onImport }: { onImport: () => void }) {
  const loot = useStore((s) => s.loot)
  const pcs = useStore((s) => s.pcs)
  const { updatePc, addLog } = useStore.getState()
  const { query, setQuery, match } = useQuery()
  const [kind, setKind] = useState<LootKind>('item')
  const [dice, setDice] = useState(1)
  const [rolled, setRolled] = useState<{ rolls: number[]; total: number; entry?: LootEntry } | null>(null)
  const [given, setGiven] = useState('')
  const { layout, chooseLayout } = useCatalogLayout('equipment')

  if (loot.length === 0) return <NeedsImport what={t('Nessun bottino')} onImport={onImport} />
  const filtered = loot.filter((l) => l.kind === kind && match(l.name, l.text)).sort((a, b) => a.roll - b.roll)

  function roll() {
    setRolled(rollLoot(loot, kind, dice))
    setGiven('')
  }

  function give(pcId: string, entry: LootEntry) {
    const pc = pcs.find((p) => p.id === pcId)
    if (!pc) return
    updatePc(pc.id, giveItem(pc, entry))
    addLog('note', t('{name} riceve {name2}', { name: pc.name, name2: entry.name }))
    setGiven(pc.name)
  }

  return (
    <div className="stack">
      <div className="panel stack">
        <h3>{t('Bottino casuale')}</h3>
        <div className="row">
          <select value={kind} onChange={(e) => setKind(e.target.value as LootKind)}>
            <option value="item">{t('Oggetti')}</option>
            <option value="consumable">{t('Consumabili')}</option>
          </select>
          {LOOT_RARITIES.map((r) => (
            <span key={r.key} className="row tight">
              <small className="muted">{r.label}</small>
              {r.dice.map((n) => (
                <button key={n} className={`small ${dice === n ? 'active' : ''}`} onClick={() => setDice(n)}>
                  {n}d12
                </button>
              ))}
            </span>
          ))}
          <button className="primary" onClick={roll}>
            <Icon name="dice" />{' '}{t('Tira')}
          </button>
        </div>
        {rolled && (
          <div className="callout stack tight">
            <span>
              {t('Tiro {join}', { join: rolled.rolls.join(' + ') })} = <b>{rolled.total}</b>
            </span>
            {rolled.entry ? (
              <>
                <b className="generated">{rolled.entry.name}</b>
                <span>{rolled.entry.text}</span>
                {pcs.length > 0 && (
                  <div className="row tight">
                    <small className="muted">{t('Dai a:')}</small>
                    {pcs.map((p) => (
                      <button key={p.id} className="small" onClick={() => give(p.id, rolled.entry!)}>
                        {p.name}
                      </button>
                    ))}
                    {given && <span className="tag ok">{t('dato a {given}', { given })}</span>}
                  </div>
                )}
              </>
            ) : (
              <span className="muted">{t('Nessuna voce con questo numero.')}</span>
            )}
          </div>
        )}
        <small className="muted">{t('Comune 1–2d12 · Non comune 2–3d12 · Raro 3–4d12 · Leggendario 4–5d12: più dadi, oggetti più potenti.')}</small>
      </div>
      <div className="row between">
        <input placeholder={t('Cerca…')} aria-label={t('Cerca nel bottino')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <CatalogLayoutButtons layout={layout} onChange={chooseLayout} listLabel={t('Tabella')} label={t('Vista del bottino')} />
      </div>
      {layout === 'grid' ? <CatalogCards cards={filtered.map(lootCatalogEntry)} layout="grid"
        details={(card) => <p className="search-preview-text">{card.text || t('Nessuna descrizione registrata.')}</p>} />
      : <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('Tiro')}</th>
            <th>{t('Nome')}</th>
            <th>{t('Descrizione')}</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((l) => (
            <tr key={l.id}>
              <td>{String(l.roll).padStart(2, '0')}</td>
              <td className="nowrap">
                <b>{l.name}</b>
              </td>
              <td>{l.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>}
    </div>
  )
}

/** Forme Bestiali del Druido: consultazione per rango, con ricerca */
export function BeastformLibrary({ onImport }: { onImport: () => void }) {
  const forms = useStore((s) => s.beastforms)
  const { query, setQuery, match } = useQuery()
  const [tier, setTier] = useState<Tier | 0>(0)
  if (forms.length === 0) return <NeedsImport what={t('Nessuna Forma Bestiale')} onImport={onImport} />
  const filtered = forms
    .filter((f) => (!tier || f.tier === tier) && match(f.name, f.examples, f.advantages.join(' '), ...f.features.map((x) => `${x.name} ${x.text}`)))
    .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'it'))
  return (
    <div className="stack">
      <div className="row">
        <input className="grow" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Cerca: volare, nuotare, Vulnerabile…')} aria-label={t('Cerca nelle forme')} />
        <select value={tier} onChange={(e) => setTier(Number(e.target.value) as Tier | 0)} aria-label={t('Rango')}>
          <option value={0}>{t('Tutti i ranghi')}</option>
          {[1, 2, 3, 4].map((el) => (
            <option key={el} value={el}>
              {t('Rango {t}', { t: el })}
            </option>
          ))}
        </select>
      </div>
      <small className="muted">{t('Un Druido può scegliere le forme del suo rango o inferiore; la trasformazione si fa dalla sua scheda al tavolo.')}</small>
      <div className="grid cols-2">
        {filtered.map((f) => (
          <div key={f.id} className="card">
            <div className="card-title">
              <h3>{f.name}</h3>
              <span className="tag">{t('Rango {tier}', { tier: f.tier })}</span>
              {f.kind !== 'standard' && <span className="tag hope">{f.kind === 'evolved' ? t('potenzia una forma') : 'ibrido'}</span>}
            </div>
            <FormDetails form={f} />
          </div>
        ))}
      </div>
      {filtered.length === 0 && <Empty>{t('Nessuna forma con questi filtri.')}</Empty>}
    </div>
  )
}
