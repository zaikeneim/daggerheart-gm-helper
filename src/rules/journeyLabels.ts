import type { JourneyGenerationTable } from './journeyGeneration.ts'

export const JOURNEY_GENERATION_LABELS: Record<JourneyGenerationTable, string> = {
  habitat: 'Habitat', regionSize: 'Dimensioni della regione', encounters: 'Incontro', terrain: 'Terreno e giorni', rumors: 'Voce',
  trade: 'Commercio', peculiarities: 'Particolarità', crises: 'Crisi', motivations: 'Motivazione', politics: 'Governo',
  size: 'Dimensioni del santuario', population: 'Popolazione', names: 'Nome del santuario',
}
