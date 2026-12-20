import { lazy, Suspense, useState } from 'react'
import type { PrintedCard } from '../../import/printedCards.ts'
import { ANCESTRIES, COMMUNITIES, HOPE_FEAR_OPTIONS } from '../../rules/constants.ts'
import {
  ANCESTRY_MODES,
  ancestryCard,
  ancestryFeatureIndex,
  COMMUNITY_BASES,
  communityCard,
  composeAncestry,
  composeCommunity,
  emptyFeature,
  heritageWarnings,
  mixedLabel,
  resolvedHeritage,
  shapeshifterMask,
} from '../../rules/heritage.ts'
import { usePrintedCards } from '../../storage/printedCards.ts'
import { useStore } from '../../store/useStore.ts'
import type { AncestryMode, CommunityBasis, HeritageFeature, PC, PcAncestry, PcCommunity, PcHeritage } from '../../types.ts'
import { PrintedCardImage } from '../cards/CardFace.tsx'
import { Field, Modal } from '../common.tsx'
import { configureShapeshifter } from '../../rules/shapeshifter.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'
import { ancestryLabel, communityLabel } from '../../i18n/labels.ts'

const unique = (list: string[]) => [...new Set(list.filter(Boolean))]
const ShapeshifterSetupDialog = lazy(() => import('./ShapeshifterSetupDialog.tsx'))

/** Origine (standard, mista o personalizzata) e comunità, con i privilegi scelti */
export function HeritagePanel({ pc }: { pc: PC }) {
  const { cards } = usePrintedCards()
  const hide = useStore((s) => !!s.settings.hideHopeFear)
  const { updatePc } = useStore.getState()
  const [picker, setPicker] = useState<'ancestry' | 'community' | null>(null)
  const [maskSetup, setMaskSetup] = useState(false)
  const h = resolvedHeritage(pc, cards)
  const a = h.ancestry
  const c = h.community
  const maskActive = pc.hf?.transformation === 'shapeshifter', mask = shapeshifterMask(pc)
  const maskNeedsNumbers = maskActive && mask && !!configureShapeshifter(pc, mask.feature).requiredNumericBase?.length
  const visible = (name: string) => !hide || !HOPE_FEAR_OPTIONS.has(name) || name === pc.ancestry || name === pc.community
  const ancestryOptions = unique([...ANCESTRIES, ...cards.filter((k) => k.kind === 'ancestry').map((k) => k.name)]).filter(visible)
  const communityOptions = unique([...COMMUNITIES, ...cards.filter((k) => k.kind === 'community').map((k) => k.name)]).filter(visible)

  const save = (heritage: PcHeritage, extra: Partial<PC> = {}) => updatePc(pc.id, { heritage, ...extra })

  /** Aggiorna l'origine rileggendo i privilegi dalle carte; il nome del retaggio segue le origini finché non lo si cambia */
  function setAncestry(patch: Partial<PcAncestry>) {
    const next = composeAncestry(a, patch, cards)
    let name = pc.ancestry
    if (next.mode === 'standard') name = next.ancestries[0] ?? ''
    else if (next.mode === 'mixed' && (a.mode !== 'mixed' || !pc.ancestry || pc.ancestry === mixedLabel(a.ancestries))) name = mixedLabel(next.ancestries)
    save({ ...h, ancestry: next }, { ancestry: name })
  }

  function setMode(mode: AncestryMode) {
    if (mode === a.mode) return
    if (mode === 'custom') {
      save({ ...h, ancestry: { ...a, mode, ancestries: [], firstFrom: '', secondFrom: '', featureIndices: undefined, features: [emptyFeature(), emptyFeature()] } })
      return
    }
    const first = a.ancestries[0] || (a.mode === 'custom' ? '' : pc.ancestry)
    setAncestry({ mode, ancestries: first ? [first] : [] })
  }

  function setFeature(i: 0 | 1, patch: Partial<HeritageFeature>) {
    const features = [...a.features] as PcAncestry['features']
    features[i] = { ...features[i], ...patch }
    save({ ...h, ancestry: { ...a, features } })
  }

  function chooseMixedFeature(index: 0 | 1, value: string) {
    const choice: unknown = JSON.parse(value)
    if (!Array.isArray(choice) || typeof choice[0] !== 'string' || (choice[1] !== 0 && choice[1] !== 1)) return
    const featureIndices: [0 | 1, 0 | 1] = [ancestryFeatureIndex(a, 0), ancestryFeatureIndex(a, 1)]
    featureIndices[index] = choice[1]
    setAncestry({ ...(index === 0 ? { firstFrom: choice[0] } : { secondFrom: choice[0] }), featureIndices })
  }

  const featureChoiceLabel = (from: string, index: 0 | 1) => {
    const stored = a.features.find((feature, slot) => feature.source === from && ancestryFeatureIndex(a, slot === 0 ? 0 : 1) === index)
    const name = ancestryCard(cards, from)?.features[index]?.name || stored?.name
    return name ? `${name} · ${ancestryLabel(from)} · ${index === 0 ? t('superiore') : t('inferiore')}` : t('{from} · privilegio {index}', { from: ancestryLabel(from), index: index === 0 ? t('superiore') : t('inferiore') })
  }

  function setCommunity(patch: Partial<PcCommunity>, name = pc.community) {
    const next = { ...c, ...patch }
    save({ ...h, community: next.mode === 'standard' ? composeCommunity(next, name, cards) : next }, { community: name })
  }

  function pick(card: PrintedCard) {
    if (card.kind === 'community') setCommunity({ mode: 'standard' }, card.name)
    else if (a.mode === 'mixed') setAncestry({ ancestries: unique([...a.ancestries, card.name]) })
    else setAncestry({ mode: 'standard', ancestries: [card.name] })
    setPicker(null)
  }

  const warnings = heritageWarnings(h, pc.ancestry, pc.community)
  const lockedFeature = (f: HeritageFeature, i: 0 | 1) => a.mode !== 'custom' && !!ancestryCard(cards, f.source)?.features[ancestryFeatureIndex(a, i)]
  const communityLocked = c.mode === 'standard' && !!communityCard(cards, pc.community)?.features[0]
  const mixedNameField = a.mode === 'mixed' && <Field label={t('Nome del retaggio')}><input value={pc.ancestry} placeholder={mixedLabel(a.ancestries) || t('es. goblin-orco, zannuto')} onChange={(e) => updatePc(pc.id, { ancestry: e.target.value })} /></Field>

  return (
    <div className="panel stack">
      <div className="row between">
        <h3>{t('Origini e comunità')}</h3>
        {cards.length > 0 && (
          <span className="row tight">
            <button className="small ghost" disabled={maskActive} onClick={() => setPicker('ancestry')}>
              {t('Sfoglia le origini')}
            </button>
            <button className="small ghost" onClick={() => setPicker('community')}>
              {t('Sfoglia le comunità')}
            </button>
          </span>
        )}
      </div>

      {maskActive && <div className="callout stack tight"><b>{t('Solo una Maschera')}</b>{mask ? <p>{t('Privilegio attivo:')}{' '}{a.features[mask.feature].name || (ancestryFeatureIndex(a, mask.feature) === 0 ? t('superiore') : t('inferiore'))}{t('. Cambiare origine o privilegio richiede una mossa durante un riposo.')}</p> : <><p>{t('Registra quale privilegio dell’origine stai usando. Finché manca la scelta, i privilegi dell’origine non sono attivi.')}</p><button className="small" onClick={() => setMaskSetup(true)}>{t('Registra il privilegio di Mutaforma…')}</button></>}</div>}
      {maskNeedsNumbers && <div className="callout stack tight"><p>{t('Completa i massimi storici prima di cambiare Maschera.')}</p><button className="small" onClick={() => setMaskSetup(true)}>{t('Registra il privilegio di Mutaforma…')}</button></div>}
      <div className="stack tight">
        <fieldset className="stack tight" disabled={maskActive} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="row tight" role="radiogroup" aria-label={t('Tipo di origine')}>
          {ANCESTRY_MODES.map((m) => (
            <button key={m.mode} className={`small ${a.mode === m.mode ? 'active' : ''}`} role="radio" aria-checked={a.mode === m.mode} onClick={() => setMode(m.mode)} title={m.hint}>
              {m.label}
            </button>
          ))}
        </div>
        <small className="muted">{ANCESTRY_MODES.find((m) => m.mode === a.mode)?.hint}</small>

        {a.mode === 'standard' && (
          <div className="fields">
            <Field label={t('Origine')}>
              <select value={a.ancestries[0] ?? ''} onChange={(e) => setAncestry({ ancestries: e.target.value ? [e.target.value] : [] })}>
                <option value="">{t('— scegli —')}</option>
                {unique([...ancestryOptions, a.ancestries[0] ?? '']).map((x) => (
                  <option key={x} value={x}>
                    {ancestryLabel(x)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {a.mode === 'mixed' && (
          <>
            <div className="row tight">
              <small className="muted">{t('Retaggio:')}</small>
              {a.ancestries.map((x) => (
                <span key={x} className="tag">
                  {ancestryLabel(x)}
                  <button className="small ghost" style={{ padding: '0 0.3rem' }} aria-label={t('Togli {x}', { x: ancestryLabel(x) })} onClick={() => setAncestry({ ancestries: a.ancestries.filter((y) => y !== x) })}>
                    <Icon name="close" />
                  </button>
                </span>
              ))}
              <select value="" aria-label={t('Aggiungi un\'origine al retaggio')} onChange={(e) => e.target.value && setAncestry({ ancestries: [...a.ancestries, e.target.value] })}>
                <option value="">{t('+ aggiungi origine')}</option>
                {ancestryOptions
                  .filter((x) => !a.ancestries.includes(x))
                  .map((x) => (
                    <option key={x} value={x}>
                      {ancestryLabel(x)}
                    </option>
                  ))}
              </select>
            </div>
            <div className="fields" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
              {!maskActive && mixedNameField}
              {([0, 1] as const).map((slot) => <Field key={slot} label={t('{n}° privilegio scelto', { n: slot + 1 })}>
                <select value={JSON.stringify([slot === 0 ? a.firstFrom : a.secondFrom, ancestryFeatureIndex(a, slot)])} onChange={(e) => chooseMixedFeature(slot, e.target.value)}>
                  {a.ancestries.flatMap((from) => ([0, 1] as const).map((index) => <option key={JSON.stringify([from, index])} value={JSON.stringify([from, index])} disabled={from === (slot === 0 ? a.secondFrom : a.firstFrom) && index === ancestryFeatureIndex(a, slot === 0 ? 1 : 0)}>
                    {featureChoiceLabel(from, index)}
                  </option>))}
                </select>
              </Field>)}
            </div>
            <div className="row tight">
              <button className="small" disabled={!a.firstFrom || !a.secondFrom || (a.firstFrom === a.secondFrom && ancestryFeatureIndex(a, 0) === ancestryFeatureIndex(a, 1))} onClick={() => setAncestry({ firstFrom: a.secondFrom, secondFrom: a.firstFrom, featureIndices: [ancestryFeatureIndex(a, 1), ancestryFeatureIndex(a, 0)] })}>{t('Scambia i privilegi')}</button>
            </div>
            <small className="muted">{t('Scegli due privilegi diversi tra quelli delle origini del retaggio: anche due superiori, due inferiori o entrambi i privilegi della stessa origine.')}</small>
            {a.ancestries.length > 2 && <small className="muted">{t('I privilegi restano due: le altre origini del retaggio si esprimono nell’aspetto e nella storia.')}</small>}
          </>
        )}

        {a.mode === 'custom' && (
          <div className="fields">
            <Field label={t('Nome dell’origine')}>
              <input value={pc.ancestry} placeholder={t('es. Cristallidi')} onChange={(e) => updatePc(pc.id, { ancestry: e.target.value })} />
            </Field>
          </div>
        )}

        {(a.mode !== 'standard' || a.ancestries[0]) && (
          <div className="stack tight">
            {([0, 1] as const).map((i) => (
              <FeatureRow
                key={i}
                label={t('{i}° privilegio ({part}){maskActive}', { i: i + 1, part: ancestryFeatureIndex(a, i) === 0 ? t('superiore') : t('inferiore'), maskActive: maskActive ? mask ? mask.feature === i ? t(' · attivo') : t(' · inattivo con Mutaforma') : t(' · scelta da registrare') : '' })}
                feature={a.features[i]}
                locked={lockedFeature(a.features[i], i)}
                onChange={(patch) => setFeature(i, patch)}
              />
            ))}
            {a.mode === 'custom' && (
              <small className="muted">
                {t('Controllate col GM come i due privilegi si combinano con quelli delle altre origini: nelle combinazioni miste si possono scegliere liberamente due privilegi diversi.')}
              </small>
            )}
          </div>
        )}

        {!maskActive && cards.length > 0 && a.mode !== 'custom' && a.ancestries.length > 0 && (
          <div className="card-thumbs">
            {a.ancestries.map((x) => {
              const card = ancestryCard(cards, x)
              if (!card) return null
              const role = a.mode === 'standard' ? '' : ([0, 1] as const).filter((slot) => x === (slot === 0 ? a.firstFrom : a.secondFrom)).map((slot) => t('{slot}° privilegio', { slot: slot + 1 })).join(' e ') || t('solo nella storia')
              return <PrintedCardImage key={x} code={card.code} imageId={card.imageId} alt={t('Carta origine: {x}', { x })} caption={role || x} />
            })}
          </div>
        )}
        </fieldset>
        {maskActive && mixedNameField}

        <Field label={t('Aspetto e storia del retaggio (solo narrativi)')}>
          <textarea rows={2} value={a.notes} onChange={(e) => save({ ...h, ancestry: { ...a, notes: e.target.value } })} />
        </Field>
      </div>

      <div className="stack tight">
        <div className="row tight" role="radiogroup" aria-label={t('Tipo di comunità')}>
          <button className={`small ${c.mode === 'standard' ? 'active' : ''}`} role="radio" aria-checked={c.mode === 'standard'} onClick={() => setCommunity({ mode: 'standard' })}>
            {t('Comunità')}
          </button>
          <button
            className={`small ${c.mode === 'custom' ? 'active' : ''}`}
            role="radio"
            aria-checked={c.mode === 'custom'}
            onClick={() => c.mode !== 'custom' && setCommunity({ mode: 'custom', feature: emptyFeature() })}
          >
            {t('Personalizzata')}
          </button>
        </div>
        <small className="muted">{t('La comunità principale dà il privilegio; quelle frequentate in altri momenti restano nella storia.')}</small>
        <div className="fields">
          {c.mode === 'standard' ? (
            <Field label={t('Comunità principale')}>
              <select value={pc.community} onChange={(e) => setCommunity({}, e.target.value)}>
                <option value="">{t('— scegli —')}</option>
                {unique([...communityOptions, pc.community]).map((x) => (
                  <option key={x} value={x}>
                    {communityLabel(x)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <>
              <Field label={t('Nome della comunità')}>
                <input value={pc.community} placeholder={t('es. Guardiani del Faro')} onChange={(e) => updatePc(pc.id, { community: e.target.value })} />
              </Field>
              <Field label={t('Nasce da')}>
                <select value={c.basis} onChange={(e) => setCommunity({ basis: e.target.value as CommunityBasis | '' })}>
                  <option value="">{t('— scegli —')}</option>
                  {COMMUNITY_BASES.map((b) => (
                    <option key={b.basis} value={b.basis}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <Field label={t('Altre comunità nella storia')}>
            <input value={c.others} placeholder={t('senza privilegi')} onChange={(e) => setCommunity({ others: e.target.value })} />
          </Field>
        </div>
        {(c.mode === 'custom' || pc.community) && (
          <FeatureRow label={t('Privilegio della comunità')} feature={c.feature} locked={communityLocked} onChange={(patch) => setCommunity({ feature: { ...c.feature, ...patch } })} />
        )}
        {c.mode === 'custom' && (
          <>
            <small className="muted">{t('Un privilegio legato a pratiche e conoscenze condivise dalla comunità.')}</small>
            <Field label={t('Descrizione della comunità')}>
              <textarea rows={2} value={c.notes} onChange={(e) => setCommunity({ notes: e.target.value })} />
            </Field>
          </>
        )}
        {c.mode === 'standard' && cards.length > 0 && communityCard(cards, pc.community) && (
          <div className="card-thumbs">
            <PrintedCardImage code={communityCard(cards, pc.community)!.code} imageId={communityCard(cards, pc.community)!.imageId} alt={t('Carta comunità: {community}', { community: communityLabel(pc.community) })} />
          </div>
        )}
      </div>

      {warnings.map((w) => (
        <small key={w} className="tag warn">
          {w}
        </small>
      ))}
      {picker && <CardPicker kind={picker} cards={cards} onPick={pick} onClose={() => setPicker(null)} />}
      {maskSetup && <Suspense fallback={<p role="status">{t('Apro Solo una Maschera…')}</p>}><ShapeshifterSetupDialog pcId={pc.id} onClose={() => setMaskSetup(false)} /></Suspense>}
    </div>
  )
}

function FeatureRow({ label, feature, locked, onChange }: { label: string; feature: HeritageFeature; locked: boolean; onChange: (patch: Partial<HeritageFeature>) => void }) {
  return (
    <div className="heritage-feature">
      <small className="muted">
        {label}
        {feature.source ? t(' · da {source}', { source: communityLabel(ancestryLabel(feature.source)) }) : ''}
        {locked && <span className="tag">{' '}{t('dalla carta')}</span>}
      </small>
      {locked ? (
        <p>
          <b>{feature.name}:</b> {feature.text}
        </p>
      ) : (
        <>
          <input value={feature.name} placeholder={t('Nome del privilegio')} onChange={(e) => onChange({ name: e.target.value })} />
          <textarea rows={2} value={feature.text} placeholder={t('Che cosa permette di fare')} onChange={(e) => onChange({ text: e.target.value })} />
        </>
      )}
    </div>
  )
}

function CardPicker({ kind, cards, onPick, onClose }: { kind: 'ancestry' | 'community'; cards: PrintedCard[]; onPick: (c: PrintedCard) => void; onClose: () => void }) {
  const list = cards.filter((c) => c.kind === kind).sort((a, b) => a.name.localeCompare(b.name, 'it'))
  return (
    <Modal title={kind === 'ancestry' ? t('Carte delle origini') : t('Carte delle comunità')} onClose={onClose} wide>
      <div className="card-gallery">
        {list.map((c) => (
          <button key={c.code} className="card-pick" onClick={() => onPick(c)} title={c.features.map((f) => f.name).join(' · ')}>
            <PrintedCardImage code={c.code} imageId={c.imageId} alt={c.name} caption={c.name} zoom={false} />
          </button>
        ))}
      </div>
    </Modal>
  )
}
