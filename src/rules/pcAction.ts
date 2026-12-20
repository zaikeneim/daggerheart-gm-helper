import type { PC } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Non blocca recuperi passivi o correzioni del GM: va applicato ai preparatori di azioni e reazioni. */
export function cursedActionProblem(pc: PC): string | null {
  if (pc.permanentDeparture !== undefined) return t('Questo PG ha lasciato definitivamente il gruppo. La sua scheda rimane nell’archivio del GM.')
  const curse = pc.hf?.curse
  if (curse === 'petrified') return t('PG Pietrificato: non può agire finché la maledizione magica non viene rimossa.')
  if (curse === 'weredrake') return t('PG Dracoide: agisce come avversario sotto il controllo del GM fino alla cura magica.')
  return curse === null || curse === undefined ? null : t('Maledizione del PG non valida: correggi i dati prima di agire.')
}
