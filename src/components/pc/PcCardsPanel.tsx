import { useState } from 'react'
import { domainLabel } from '../../rules/constants.ts'
import { ancestryCard, ancestryFeatureEnabled, ancestryFeatureIndex, communityCard, resolvedHeritage, shapeshifterMask, subclassCards } from '../../rules/heritage.ts'
import { usePrintedCards } from '../../storage/printedCards.ts'
import { SUBCLASS_STAGE_LABEL as STAGE_LABEL, SUBCLASS_STAGES, subclassStage } from '../../rules/leveling.ts'
import type { PC } from '../../types.ts'
import { CardImage, PrintedCardImage, TextCard } from '../cards/CardFace.tsx'
import { domainCardImageKey } from '../cards/domainCardImage.ts'
import { PrintedCardsImport } from '../PrintedCardsImport.tsx'
import { SecondaryFoundation } from './MulticlassPanel.tsx'
import { TRANSFORMATIONS } from '../../rules/hopeFear.ts'
import { ClassFeaturesCards } from './ClassFeaturesCards.tsx'
import { subclassFeatures } from '../../rules/classFeatures.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import { ancestryLabel, cardTypeLabel, communityLabel, subclassLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

type View = 'text' | 'cards'
const VIEW_KEY = 'pc-cards-view'

function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'text' ? 'text' : 'cards'
  } catch {
    return 'cards'
  }
}

/**
 * Carte del personaggio: origine, comunità, sottoclasse e carte dominio nell'equipaggiamento.
 * Con le carte stampabili caricate si può passare dalle carte di testo alle immagini; origini miste
 * e creazioni del gruppo restano carte composte dall'app con i soli privilegi scelti.
 */
export function PcCardsPanel({ pc }: { pc: PC }) {
  const { cards, loading } = usePrintedCards()
  const [view, setView] = useState<View>(savedView)
  const loadout = pc.domainCards.filter((d) => d.inLoadout)
  // le carte homebrew lette da un PDF hanno la loro immagine anche senza le carte stampabili
  const hasPictures = cards.length > 0 || loadout.some((d) => d.card.image)
  const pictures = view === 'cards' && hasPictures
  const h = resolvedHeritage(pc, cards)
  const a = h.ancestry
  const c = h.community
  const subclass = subclassCards(cards, pc.subclass)
  const book = useBookIndex()
  // senza carte stampabili: testo dal manuale importato o dalla classe della casa
  const subclassText = subclass.length ? null : subclassFeatures(pc.classId, pc.subclass, { book: book ?? null })
  const stage = subclassStage(pc)
  // stadi oltre quello raggiunto: si vedono, attenuati, con come ottenerli
  const locked = (s: (typeof subclass)[number]) => SUBCLASS_STAGES.indexOf(s.stage!) > SUBCLASS_STAGES.indexOf(stage)
  const lockNote = t(' · non ancora ottenuta: avanzamento «carta potenziata della sottoclasse» (rango 3 o 4)')

  function choose(v: View) {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // preferenza di questo browser: se non si salva, pazienza
    }
  }

  const ancestryPrinted = a.mode === 'standard' && pc.hf?.transformation !== 'shapeshifter' ? ancestryCard(cards, a.ancestries[0] ?? '') : undefined
  const mask = shapeshifterMask(pc)
  const communityPrinted = c.mode === 'standard' ? communityCard(cards, pc.community) : undefined
  const transformed = pc.hf?.transformation ? TRANSFORMATIONS[pc.hf.transformation] : null
  const transformationName = transformed?.id === 'werewolf' ? t('Licantropo') : transformed?.name
  const transformationCard = cards.find((c) => c.kind === 'transformation' && c.name.toLocaleLowerCase() === transformationName?.toLocaleLowerCase())

  return (
    <div className="panel stack">
      <div className="row between">
        <h3>{t('Carte del personaggio')}</h3>
        <div className="row tight" role="radiogroup" aria-label={t('Come mostrare le carte')}>
          <button className={`small ${!pictures ? 'active' : ''}`} role="radio" aria-checked={!pictures} onClick={() => choose('text')}>
            {t('Testo')}
          </button>
          <button
            className={`small ${pictures ? 'active' : ''}`}
            role="radio"
            aria-checked={pictures}
            disabled={!hasPictures}
            title={!hasPictures ? t('Carica prima il PDF delle carte stampabili') : undefined}
            onClick={() => choose('cards')}
          >
            {t('Carte stampabili')}
          </button>
        </div>
      </div>
      {!loading && cards.length === 0 && <PrintedCardsImport compact />}
      {pc.multiclass && <SecondaryFoundation pc={pc} />}

      <div className="card-gallery">
        <ClassFeaturesCards pc={pc} />
        {pictures && ancestryPrinted ? (
          <PrintedCardImage code={ancestryPrinted.code} imageId={ancestryPrinted.imageId} alt={t('Origine: {ancestry}', { ancestry: ancestryLabel(pc.ancestry) })} caption={t('Origine')} />
        ) : (
          <TextCard
            kind={a.mode === 'mixed' ? t('Origine mista') : t('Origine')}
            title={ancestryLabel(pc.ancestry)}
            description={pc.hf?.transformation === 'shapeshifter' ? mask ? t('Solo una Maschera: {feature} privilegio ({part}) attivo.', { feature: mask.feature === 0 ? t('primo') : t('secondo'), part: ancestryFeatureIndex(a, mask.feature) === 0 ? t('superiore') : t('inferiore') }) : t('Solo una Maschera: registra prima il privilegio attivo.') : undefined}
            subtitle={a.mode === 'mixed' ? a.ancestries.join(' · ') : undefined}
            custom={a.mode === 'custom' ? t('personalizzata') : a.mode === 'mixed' ? t('composta') : undefined}
            features={a.features.flatMap((f, i) => ancestryFeatureEnabled(pc, i === 0 ? 0 : 1) ? [{ ...f, note: a.mode === 'mixed' ? `${ancestryFeatureIndex(a, i === 0 ? 0 : 1) === 0 ? t('superiore') : t('inferiore')} da ${f.source}` : undefined }] : [])}
            caption={t('Origine')}
          />
        )}

        {pictures && communityPrinted ? (
          <PrintedCardImage code={communityPrinted.code} imageId={communityPrinted.imageId} alt={t('Comunità: {community}', { community: communityLabel(pc.community) })} caption={t('Comunità')} />
        ) : (
          <TextCard
            kind={t('Comunità')}
            title={communityLabel(pc.community)}
            description={c.mode === 'custom' ? c.notes : undefined}
            custom={c.mode === 'custom' ? t('personalizzata') : undefined}
            features={c.feature.name || c.feature.text ? [c.feature] : []}
            caption={c.others ? t('Comunità · anche {others}', { others: c.others }) : t('Comunità')}
          />
        )}

        {pictures && subclass.length > 0
          ? subclass.map((s) => (
              <div key={s.code} className={locked(s) ? 'card-locked' : undefined}>
                <PrintedCardImage code={s.code} imageId={s.imageId} alt={t('{subclass}: {STAGE_LABEL}', { subclass: subclassLabel(pc.subclass), STAGE_LABEL: STAGE_LABEL[s.stage!] })} caption={`${pc.subclass} · ${STAGE_LABEL[s.stage!]}${locked(s) ? lockNote : ''}`} />
              </div>
            ))
          : subclass.length > 0
            ? subclass.map((s) => (
                <div key={s.code} className={locked(s) ? 'card-locked' : undefined}>
                  <TextCard kind={STAGE_LABEL[s.stage!]} title={subclassLabel(pc.subclass)} subtitle={s.spellcastTrait ? t('Tratto da incantatore: {spellcastTrait}', { spellcastTrait: s.spellcastTrait }) : undefined} features={s.features} caption={t('Sottoclasse{part}', { part: locked(s) ? lockNote : '' })} />
                </div>
              ))
            : subclassText?.source
              ? SUBCLASS_STAGES.filter((s) => subclassText.stages[s].length).map((s) => {
                  const later = SUBCLASS_STAGES.indexOf(s) > SUBCLASS_STAGES.indexOf(stage)
                  return (
                    <div key={s} className={later ? 'card-locked' : undefined}>
                      <TextCard kind={STAGE_LABEL[s]} title={subclassLabel(pc.subclass)} features={subclassText.stages[s]} caption={t('Sottoclasse{later}', { later: later ? lockNote : '' })} />
                    </div>
                  )
                })
              : pc.subclass && <TextCard kind={t('Sottoclasse · {stage}', { stage: STAGE_LABEL[stage] })} title={subclassLabel(pc.subclass)} description={t('Importa il manuale in Dati › «Importa il compendio dal manuale» o le carte stampabili per leggere qui il testo dei privilegi.')} caption={t('Sottoclasse')} />}

        {transformed && (pictures && transformationCard ? <PrintedCardImage code={transformationCard.code} imageId={transformationCard.imageId} alt={t('Trasformazione: {transformationName}', { transformationName })} caption={t('Trasformazione · fuori dal limite di dotazione')} /> : <TextCard kind="Trasformazione" title={transformationName!} features={transformationCard?.features ?? [{ name: t('Beneficio'), text: transformed.benefit }, { name: t('Vincolo'), text: transformed.drawback }]} caption={t('Non occupa uno dei posti della dotazione')} />)}

        {loadout.map((d) => {
          const image = pictures ? domainCardImageKey(d.card, cards) : null
          return image ? (
            <CardImage key={d.id} blobKey={image} alt={d.card.name} caption={d.exhausted ? t('Equipaggiamento · usata') : t('Equipaggiamento')} />
          ) : (
            <TextCard
              key={d.id}
              kind={`${domainLabel(d.card.domain)} · liv. ${d.card.level} · ${cardTypeLabel(d.card.type)}`}
              title={d.card.name}
              description={d.card.text}
              caption={d.exhausted ? t('Equipaggiamento · usata') : t('Equipaggiamento')}
            />
          )
        })}
      </div>
      {pictures && (a.mode !== 'standard' || c.mode === 'custom') && (
        <small className="muted">{t('Origini miste e creazioni del gruppo sono carte composte dall’app: riportano solo i privilegi scelti.')}</small>
      )}
    </div>
  )
}
