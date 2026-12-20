import type { Combat, PC } from '../../types.ts'
import { cooperationHopeDie, tacticianAvailable, type CooperativeActor, type CooperationMode } from '../../rules/cooperation.ts'
import { knowledgeExperience, NO_EXPERIENCE_MODES } from '../../rules/classRoll.ts'
import { NO_TACTICS } from '../../rules/tacticRoll.ts'
import { ExperiencePrivileges } from './ExperiencePrivileges.tsx'
import { CoreTacticsOptions } from './CoreTacticsOptions.tsx'
import { t } from '../../i18n/i18n.ts'

export function CooperativeActorResources({ pc, actor, mode, index, combat, table, onChange }: { pc: PC; actor: CooperativeActor; mode: CooperationMode; index: number; combat: Combat | null; table: boolean; onChange: (patch: Partial<CooperativeActor>) => void }) {
  const action = index === 0 || mode === 'tag'
  return <>
    {(mode !== 'help' || index === 0) && knowledgeExperience(pc) && actor.experiences?.map((i) => pc.experiences[i] && <ExperiencePrivileges key={i} pc={pc} name={`${pc.name}: ${pc.experiences[i].name}`} entryKey={`pc:${i}`} value={actor.experienceModes ?? NO_EXPERIENCE_MODES} onChange={(experienceModes) => onChange({ experienceModes })} />)}
    {mode === 'help' && index > 0 && tacticianAvailable(pc) && <label>{t('Esperienza dell’aiutante con Tattiche {n}', { n: index + 1 })}<select aria-label={t('Esperienza dell’aiutante con Tattiche {n}', { n: index + 1 })} value={actor.tacticianExperience ?? ''} onChange={(e) => onChange({ tacticianExperience: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">{t('Nessuna · paga solo il normale Aiuto')}</option>{pc.experiences.map((experience, i) => <option key={i} value={i}>{experience.name} +{t('{bonus} · 1 Speranza del beneficiario', { bonus: experience.bonus })}</option>)}</select></label>}
    {action && <CoreTacticsOptions pc={pc} combat={combat} value={{ ...NO_TACTICS, ...actor.tactics, targetId: actor.targetId ?? actor.tactics?.targetId ?? '' }} onChange={(tactics) => onChange({ tactics, targetId: tactics.targetId || undefined })} table={table} hopeSides={cooperationHopeDie(pc, actor, mode)} fearSides={actor.feed ? 20 : 12} />}
    {action && actor.targetId && pc.effects?.some((e) => e.id === `core:benefit:nemesis:${actor.targetId}`) && <label><input type="checkbox" checked={!!actor.nemesisSwap} onChange={(e) => onChange({ nemesisSwap: e.target.checked })} />{t('Nemesi {n} · scambia i Dualità del proprio attacco contro il bersaglio prioritario', { n: index + 1 })}</label>}
    {action && pc.effects?.some((e) => e.id.startsWith('core:benefit:contact-conversation:')) && <label><input type="checkbox" checked={!!actor.conversationD20} onChange={(e) => onChange({ conversationD20: e.target.checked })} />{t('Contatti Affidabili {n} · confermo la conversazione pertinente, Speranza d20', { n: index + 1 })}</label>}
  </>
}
