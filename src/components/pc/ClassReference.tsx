import { pcClassFeatures, subclassFeatures, type SubclassFeatureSet } from '../../rules/classFeatures.ts'
import { SUBCLASS_STAGE_LABEL, SUBCLASS_STAGES, subclassStage } from '../../rules/leveling.ts'
import { usePrintedCards } from '../../storage/printedCards.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import type { ClassFeatureText, PC, SubclassStageId } from '../../types.ts'
import { t } from '../../i18n/i18n.ts'
import { subclassLabel } from '../../i18n/labels.ts'

const IMPORT_HINT = t('Importa il manuale in Dati › «Importa il compendio dal manuale» per leggere qui il testo dei privilegi.')
const SOURCE: Record<NonNullable<SubclassFeatureSet['source']>, string> = { book: t('dal manuale importato'), cards: t('dalle carte stampabili'), custom: t('dalla classe della casa') }

function Features({ list }: { list: ClassFeatureText[] }) {
  return (
    <>
      {list.map((f, i) => (
        <p key={i} className="pre-wrap">
          {f.name && <b>{f.name}{f.text ? ': ' : ''}</b>}
          {f.text}
        </p>
      ))}
    </>
  )
}

function SubclassStages({ set, reached, only }: { set: SubclassFeatureSet; reached: SubclassStageId; only?: SubclassStageId }) {
  const stages = only ? [only] : SUBCLASS_STAGES
  if (!set.source) return <p className="muted">{t('{IMPORT_HINT} Vanno bene anche le carte stampabili.', { IMPORT_HINT })}</p>
  return (
    <>
      {stages.map((stage) => {
        const later = SUBCLASS_STAGES.indexOf(stage) > SUBCLASS_STAGES.indexOf(reached)
        const list = set.stages[stage]
        if (!list.length) return null
        return (
          <div key={stage} className={`stack tight${later ? ' card-locked' : ''}`}>
            <h4>{SUBCLASS_STAGE_LABEL[stage]}</h4>
            {later && <small className="muted">{t('Non ancora ottenuta: avanzamento «carta potenziata della sottoclasse».')}</small>}
            <Features list={list} />
          </div>
        )
      })}
      <small className="muted">{t('Testo {SOURCE}', { SOURCE: SOURCE[set.source] })}.</small>
    </>
  )
}

/**
 * Privilegi della classe e della sottoclasse scelta, per le classi del manuale base e di Hope & Fear: i nomi sempre,
 * il testo dal manuale importato o dalle carte stampabili (resta nel browser). Con la multiclasse si aggiungono i
 * privilegi di classe della seconda classe e il solo privilegio base della sua sottoclasse.
 */
export function ClassReference({ pc }: { pc: PC }) {
  const book = useBookIndex()
  const { cards } = usePrintedCards()
  const { primary, secondary } = pcClassFeatures(pc, book ?? null)
  const reached = subclassStage(pc)
  const sub = subclassFeatures(pc.classId, pc.subclass, { cards, book: book ?? null })
  const multi = pc.multiclass
  const multiSub = multi?.subclass ? subclassFeatures(multi.classId, multi.subclass, { cards, book: book ?? null }) : null
  return (
    <>
      <section className="panel stack" aria-label={t('Privilegi di classe: {className}', { className: primary.className })}>
        <h3>{t('Privilegi di classe · {className}', { className: primary.className })}</h3>
        {!primary.hasText && <p className="muted">{IMPORT_HINT}</p>}
        {primary.hope.name && (
          <p className="pre-wrap">
            <b>{primary.hope.name}</b> <small className="muted">{t('(privilegio della Speranza, 3 Speranze)')}</small>
            {primary.hope.text ? t(': {text}', { text: primary.hope.text }) : ''}
          </p>
        )}
        <Features list={primary.features} />
      </section>
      {pc.subclass && (
        <section className="panel stack" aria-label={t('Sottoclasse: {subclass}', { subclass: subclassLabel(pc.subclass) })}>
          <h3>{t('Sottoclasse · {subclass}', { subclass: subclassLabel(pc.subclass) })}</h3>
          <SubclassStages set={sub} reached={reached} />
        </section>
      )}
      {secondary && multi && (
        <section className="panel stack" aria-label={t('Multiclasse: {className}', { className: secondary.className })}>
          <h3>{t('Multiclasse · {className}', { className: secondary.className })}</h3>
          {!secondary.hasText && <p className="muted">{IMPORT_HINT}</p>}
          <Features list={secondary.features} />
          {multiSub && (
            <>
              <h4>{t('Sottoclasse · {subclass}', { subclass: subclassLabel(multi.subclass) })}</h4>
              <SubclassStages set={multiSub} reached="foundation" only="foundation" />
            </>
          )}
        </section>
      )}
    </>
  )
}
