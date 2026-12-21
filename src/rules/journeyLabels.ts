import type { JourneyGenerationTable } from './journeyGeneration.ts'
import { t } from '../i18n/i18n.ts'

export const JOURNEY_GENERATION_LABELS: Record<JourneyGenerationTable, string> = {
  habitat: t('Habitat'), regionSize: t('Dimensioni della regione'), encounters: t('Incontro'), terrain: t('Terreno e giorni'), rumors: t('Voce'),
  trade: t('Commercio'), peculiarities: t('Particolarità'), crises: t('Crisi'), motivations: t('Motivazione'), politics: t('Governo'),
  size: t('Dimensioni del santuario'), population: t('Popolazione'), names: t('Nome del santuario'),
}
