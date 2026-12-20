import { pcClassFeatures, type ClassFeatureSet } from '../../rules/classFeatures.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import type { PC } from '../../types.ts'
import { TextCard } from '../cards/CardFace.tsx'
import { t } from '../../i18n/i18n.ts'

function FeaturesCard({ set, kind, withHope }: { set: ClassFeatureSet; kind: string; withHope: boolean }) {
  const features = [
    ...(withHope && set.hope.name ? [{ name: set.hope.name, text: set.hope.text, note: t('privilegio della Speranza, 3 Speranze') }] : []),
    ...set.features.map((f) => ({ name: f.name, text: f.text })),
  ]
  return (
    <TextCard
      kind={kind}
      title={set.className}
      description={set.hasText ? undefined : t('Importa il manuale in Dati › «Importa il compendio dal manuale» per leggere qui il testo dei privilegi.')}
      features={features}
      caption={kind}
    />
  )
}

/** Privilegi della classe: nomi ufficiali sempre, testo dal manuale importato o dalla classe della casa. */
export function ClassFeaturesCards({ pc }: { pc: PC }) {
  const index = useBookIndex()
  const { primary, secondary } = pcClassFeatures(pc, index ?? null)
  return (
    <>
      <FeaturesCard set={primary} kind={t('Privilegi di classe')} withHope />
      {secondary && <FeaturesCard set={secondary} kind={t('Multiclasse · privilegi di classe')} withHope={false} />}
    </>
  )
}
