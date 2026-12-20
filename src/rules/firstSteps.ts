import type { Route } from '../router.ts'
import type { Campaign, EncounterPlan, PC } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export interface FirstStep {
  key: 'compendium' | 'frame' | 'pcs' | 'sessionZero' | 'adventure' | 'backup'
  label: string
  hint: string
  done: boolean
  route: Route
}

/** Primi passi per chi apre l'app: ogni passo si spunta da solo leggendo lo stato */
export function firstSteps(state: {
  domainCards: unknown[]
  adversaries: { source?: string }[]
  campaign: Campaign
  pcs: PC[]
  encounters: EncounterPlan[]
  lastBackupAt: number | null
}): FirstStep[] {
  const z = state.campaign.sessionZero
  // gli strumenti di sicurezza hanno già dei valori predefiniti: contano le scelte del tavolo
  const sessionZero = !!(z && (z.concept.trim() || z.aim.trim() || z.subject.trim() || z.tones.length || z.lines.length || z.veils.length || Object.values(z.answers).some((a) => a.trim())))
  return [
    {
      key: 'compendium',
      label: t('Importa il manuale'),
      hint: t('Avversari, carte, armi e modelli di campagna dal tuo PDF: restano solo in questo browser.'),
      done: state.domainCards.length > 0,
      route: { view: 'bestiary' },
    },
    { key: 'frame', label: t('Scegli un modello di campagna'), hint: t('Tono, temi, principi e domande per la sessione zero.'), done: !!state.campaign.frame, route: { view: 'campaign', tab: 'modello' } },
    { key: 'pcs', label: t('Crea o importa i personaggi'), hint: t('A mano, da una scheda esportata o da un documento.'), done: state.pcs.length > 0, route: { view: 'party' } },
    { key: 'sessionZero', label: t('Compila la sessione zero'), hint: t('Concetto, linee e veli, strumenti di sicurezza.'), done: sessionZero, route: { view: 'campaign', tab: 'sessione-zero' } },
    {
      key: 'adventure',
      label: t('Importa un’avventura o prepara uno scontro'),
      hint: t('Un’avventura porta scene, PNG e avversari pronti; oppure prepara il primo scontro.'),
      done: (state.campaign.adventures?.length ?? 0) > 0 || state.encounters.length > 0,
      route: { view: 'campaign', tab: 'avventura' },
    },
    { key: 'backup', label: t('Fai il primo backup'), hint: t('I dati stanno solo in questo browser: un file li mette al sicuro.'), done: state.lastBackupAt !== null, route: { view: 'settings' } },
  ]
}
