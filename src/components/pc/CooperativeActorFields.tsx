import type { CooperationMode, CooperativeActor } from '../../rules/cooperation.ts'
import { cooperationHopeDie, helpSides, tacticianAvailable } from '../../rules/cooperation.ts'
import { colossusOf } from '../../rules/colossusCombat.ts'
import { colossusAttackBonus } from '../../rules/colossusSpace.ts'
import { sixShotsStatus } from '../../rules/sixShots.ts'
import { lineOfSightAvailable } from '../../rules/lineOfSight.ts'
import { quickFireAvailable } from '../../rules/quickFire.ts'
import { ignoresBurden } from '../../rules/coreBonuses.ts'
import { dreadMasteryAvailable } from '../../rules/dreadStates.ts'
import { preparePairedWeapon } from '../../rules/pairedWeapon.ts'
import { hasFightEuphoria } from '../../rules/fightEuphoria.ts'
import { TRAITS } from '../../rules/constants.ts'
import { challengeAvailable, classRollAdvantage } from '../../rules/classRoll.ts'
import { hfOf } from '../../rules/hopeFear.ts'
import { hasClass } from '../../rules/classAccess.ts'
import type { TraitKey } from '../../types.ts'
import { useStore } from '../../store/useStore.ts'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { EntryExitChoices } from './EntryExitChoices.tsx'
import { CooperativeActorResources } from './CooperativeActorResources.tsx'
import { t } from '../../i18n/i18n.ts'
import { traitLabel } from '../../i18n/labels.ts'

interface Props {
  actor: CooperativeActor
  index: number
  mode: CooperationMode
  /** il beneficiario dell'Aiuto lancia un incantesimo: d8 del Primordiale per gli aiutanti */
  leadSpell: boolean
  table: boolean
  onChange: (patch: Partial<CooperativeActor>) => void
  onParticipant: (pcId: string) => void
  onRemove?: () => void
}

/** Campi di un partecipante al tiro cooperativo: tratto, vantaggi, dichiarazioni d'attacco, Esperienze e dadi al tavolo */
export function CooperativeActorFields({ actor: a, index: i, mode, leadSpell, table, onChange, onParticipant, onRemove }: Props) {
  const pcs = usePcsInPlay()
  const campaign = useStore((s) => s.campaign)
  const combat = useStore((s) => s.combat)
  const participant = pcs.find((p) => p.id === a.id)!, classAdvantages = classRollAdvantage(participant, a.trait)
  return (
    <fieldset className="stack tight"><legend>{i === 0 ? mode === 'tag' ? t('Iniziatore') : t('Leader / beneficiario') : mode === 'help' ? t('Aiutante') : mode === 'group' ? t('Reazione alleata') : t('Partner')}</legend>
    <div className="row"><label>{t('Partecipante {n}', { n: i + 1 })}<select value={a.id} onChange={(e) => onParticipant(e.target.value)}>{pcs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    {(mode !== 'help' || i === 0) && <><label>{t('Tratto {n}', { n: i + 1 })}<select value={a.trait} onChange={(e) => onChange({ trait: e.target.value as TraitKey })}>{TRAITS.map((traitDef) => <option key={traitDef.key} value={traitDef.key}>{traitLabel(traitDef.key)}</option>)}</select></label><label>{t('Modificatore aggiuntivo {n}', { n: i + 1 })}<input type="number" value={a.modifier} onChange={(e) => onChange({ modifier: +e.target.value })} /></label>
    <label>{t('Vantaggi {n}', { n: i + 1 })}<input type="number" min={0} max={10} value={a.advantage} onChange={(e) => onChange({ advantage: +e.target.value })} /></label><label>{t('Svantaggi {n}', { n: i + 1 })}<input type="number" min={0} max={10} value={a.disadvantage} onChange={(e) => onChange({ disadvantage: +e.target.value })} /></label></>}
    {mode === 'help' && i > 0 && <><label>{t('Aiuto d{helpSides} · valore al tavolo (vuoto: app)', { helpSides: helpSides(pcs.find((p) => p.id === a.id)!, leadSpell) })}<input type="number" min={1} value={a.helpValue ?? ''} onChange={(e) => onChange({ helpValue: e.target.value ? +e.target.value : undefined })} /></label><label className="row"><input type="checkbox" checked={!!a.freeHelp} onChange={(e) => onChange({ freeHelp: e.target.checked })} />{t('Usa Eloquente: Aiuto senza Speranza')}</label></>}
    </div>
    {(i === 0 || mode === 'tag') && combat?.adversaries.some((enemy) => !enemy.defeated && colossusOf(combat, enemy.id)) && <label>{t('Attacco del PG contro un segmento {n}', { n: i + 1 })}<select aria-label={t('Attacco del PG contro un segmento {n}', { n: i + 1 })} value={a.colossusTargetId ?? ''} onChange={(e) => onChange({ colossusTargetId: e.target.value || undefined })}><option value="">{t('Non dichiarato · altro tipo di tiro')}</option>{combat.adversaries.filter((enemy) => !enemy.defeated && colossusOf(combat, enemy.id)).map((enemy) => <option key={enemy.id} value={enemy.id}>{enemy.label}</option>)}</select>{!!colossusAttackBonus(combat, a.id, a.colossusTargetId ?? '') && <small>{t('Vantaggio contro il segmento occupato incluso automaticamente; non aggiungerlo fra i vantaggi manuali.')}</small>}</label>}
    {(mode !== 'help' || i === 0) && <EntryExitChoices pc={participant} value={a.entryExitId} onChange={(ids) => onChange({ entryExitId: ids })} index={i + 1} />}
    {(mode !== 'help' || i === 0) && challengeAvailable(participant) && <label><input type="checkbox" checked={!!a.challenge} onChange={(e) => onChange({ challenge: e.target.checked, tactician: false })} />{t('Raccogliere la Sfida {n} · Dado Speranza d20', { n: i + 1 })}</label>}
    {mode === 'tag' && tacticianAvailable(participant) && <label><input type="checkbox" checked={!!a.tactician} onChange={(e) => onChange({ tactician: e.target.checked, challenge: false })} />{t('Tattiche {n} · Dado Speranza d20 nel Combinato', { n: i + 1 })}</label>}
    {(i === 0 || mode === 'tag') && dreadMasteryAvailable(participant) && <label><input type="checkbox" checked={!!a.useMasteryBonus} onChange={(e) => onChange({ useMasteryBonus: e.target.checked })} />{t('Padronanza del Terrore {n} · bonus pari alla Paura, una volta per riposo', { n: i + 1 })}</label>}
    {(mode !== 'help' || i === 0) && classAdvantages.length > 0 && <label><input type="checkbox" checked={a.classAdvantage !== false} onChange={(e) => onChange({ classAdvantage: e.target.checked })} />{t('Vantaggi di classe {n}: {join} (non aggiungerli di nuovo sopra)', { n: i + 1, join: classAdvantages.join(', ') })}</label>}
    {i === 0 && mode === 'help' && <label className="row"><input type="checkbox" checked={!!a.spell} onChange={(e) => onChange({ spell: e.target.checked, euphoriaWeapon: undefined, pairedWeaponId: undefined })} />{t('Il beneficiario lancia un incantesimo (d8 del Primordiale)')}</label>}
    {(i === 0 || mode === 'tag') && Array.isArray(campaign.weredragon?.weapons) && campaign.weredragon.weapons.some((w) => w.pcId === a.id) && <label>{t('Arma Chiave contro Forlorne {n}', { n: i + 1 })}<select aria-label={t('Arma Chiave contro Forlorne {n}', { n: i + 1 })} value={a.victoryKey?.targetId ?? ''} onChange={(e) => { const binding = campaign.weredragon!.weapons.find((w) => w.pcId === a.id)!; onChange({ victoryKey: e.target.value ? { weaponId: binding.weaponId, targetId: e.target.value } : undefined, spell: false }) }}><option value="">{t('Non dichiarato')}</option>{combat?.adversaries.filter((enemy) => !enemy.defeated && campaign.weredragon?.scene?.bossIds.includes(enemy.id)).map((enemy) => <option key={enemy.id} value={enemy.id}>{enemy.label}</option>)}</select><small>{t('Attacco reale con l’arma collegata; +1 Competenza nella sua base, cumulabile con Ebrezza. Gli altri dadi restano separati.')}</small></label>}
    {(i === 0 || mode === 'tag') && hasFightEuphoria(participant) && !participant.beastform && <label>{t('Ebrezza della Lotta · attacco {n}', { n: i + 1 })}<select aria-label={t('Ebrezza della Lotta · attacco {n}', { n: i + 1 })} value={a.euphoriaWeapon ?? ''} onChange={(e) => onChange({ euphoriaWeapon: e.target.value as CooperativeActor['euphoriaWeapon'] || undefined, spell: false })}>
      <option value="">{t('Non dichiarato · nessun automatismo')}</option>
      {participant.primaryWeapon?.range === 'Melee' && <option value="primary">{t('{name} · primaria in Mischia', { name: participant.primaryWeapon.name })}</option>}
      {participant.secondaryWeapon?.range === 'Melee' && <option value="secondary">{t('{name} · secondaria in Mischia', { name: participant.secondaryWeapon.name })}</option>}
      {!participant.primaryWeapon && !participant.secondaryWeapon && <option value="brawler">{t('Colpo del Lottatore')}</option>}
    </select><small>{t('Con il critico finale: 1 Speranza e 1 Stress recuperato aggiuntivi, +1 Competenza solo alla base dell’arma. Dichiara il vero attacco prima dei dadi; nel Combinato conta l’esito tenuto. Aiutanti e reazioni alleate esclusi.')}</small></label>}
    {(i === 0 || mode === 'tag') && !participant.beastform && participant.primaryWeapon && sixShotsStatus(participant, campaign, participant.primaryWeapon.id).resource && <label><input type="checkbox" checked={!!a.sixShotsWeaponId} onChange={(e) => onChange({ sixShotsWeaponId: e.target.checked ? participant.primaryWeapon!.id : undefined })} />{t('{name}: questo è un attacco con {name2} · Sei Colpi, 1 Munizione', { name: participant.name, name2: participant.primaryWeapon.name })}</label>}
    {(i === 0 || mode === 'tag') && !participant.beastform && participant.primaryWeapon?.burden === 2 && lineOfSightAvailable(campaign) && <label><input type="checkbox" checked={!!a.lineOfSightWeaponId} onChange={(e) => onChange({ lineOfSightWeaponId: e.target.checked ? participant.primaryWeapon!.id : undefined })} />{t('{name}: confermo Linea di Tiro con {name2} · 2 Speranze, vantaggio già incluso', { name: participant.name, name2: participant.primaryWeapon.name })}</label>}
    {(i === 0 || mode === 'tag') && !participant.beastform && participant.primaryWeapon && (participant.primaryWeapon.burden === 1 || ignoresBurden(participant)) && participant.secondaryWeapon?.burden === 1 && quickFireAvailable(campaign) && <label><input type="checkbox" checked={!!a.quickFire} onChange={(e) => onChange({ quickFire: e.target.checked ? { primaryId: participant.primaryWeapon!.id, secondaryId: participant.secondaryWeapon!.id } : undefined })} />{t('{name}: confermo Tiro Rapido · 2 Speranze, +4 al danno primario', { name: participant.name })}</label>}
    {(i === 0 || mode === 'tag') && !participant.beastform && participant.primaryWeapon && (a.pairedWeaponId !== undefined || preparePairedWeapon(participant, participant.primaryWeapon.id, true).bonus > 0) && <label><input type="checkbox" checked={a.pairedWeaponId !== undefined} onChange={(e) => onChange({ pairedWeaponId: e.target.checked ? participant.primaryWeapon!.id : undefined, spell: false })} />{t('{name}: attacco con {name2} contro un bersaglio entro Mischia · Accoppiato +{bonus} al danno primario, già incluso', { name: participant.name, name2: participant.primaryWeapon.name, bonus: preparePairedWeapon(participant, participant.primaryWeapon.id, true).bonus })}</label>}
    {(mode !== 'help' || i === 0) && participant.experiences.length > 0 && <fieldset className="stack tight"><legend>{t('Esperienze di {name} · 1 Speranza ciascuna, pagata da {name2}', { name: participant.name, name2: participant.name })}</legend>{participant.experiences.map((x, n) => <label key={n}><input type="checkbox" checked={a.experiences?.includes(n) ?? false} onChange={(e) => onChange({ experiences: e.target.checked ? [...(a.experiences ?? []), n] : (a.experiences ?? []).filter((k) => k !== n) })} />{x.name} +{x.bonus}</label>)}</fieldset>}
    {(mode !== 'help' || i === 0) && !!participant.classState?.rallyDice?.length && <label>{t('A Raccolta {n} · dado di {name} per questo tiro', { n: i + 1, name: participant.name })}<select aria-label={t('A Raccolta {n}', { n: i + 1 })} value={a.rallyDieId ?? ''} onChange={(e) => onChange({ rallyDieId: e.target.value || undefined })}><option value="">{t('Nessuno')}</option>{participant.classState.rallyDice.map((d) => <option key={d.id} value={d.id}>{t('Dado d{sides}', { sides: d.sides })}</option>)}</select></label>}
    {(i === 0 || mode === 'tag') && hfOf(participant).transformation === 'vampire' && <label><input type="checkbox" checked={!!a.feed} disabled={hfOf(participant).feedTokens < 1} onChange={(e) => onChange({ feed: e.target.checked || undefined })} />{t('Nutrirsi {n} · 1 gettone per il Dado Paura d20 ({feedTokens} rimasti)', { n: i + 1, feedTokens: hfOf(participant).feedTokens })}{hfOf(participant).feedTokens < 1 ? t(' · senza gettoni il tiro ha svantaggio') : ''}</label>}
    {(i === 0 || mode === 'tag') && <label><input type="checkbox" checked={!!a.attack} onChange={(e) => onChange({ attack: e.target.checked || undefined, ...(e.target.checked ? {} : { weaponId: undefined }) })} />{t('Questo è un attacco {n}', { n: i + 1 })}{hfOf(participant).wolfForm ? t(' · Forma di Lupo +1d10 al tiro e al danno') : ''}{hasClass(participant, 'assassin') ? t(' · privilegi dell’Assassino sul proprio contributo') : ''}</label>}
    {mode !== 'help' && <label><input type="checkbox" checked={!!a.spell} onChange={(e) => onChange({ spell: e.target.checked, ...(e.target.checked ? { euphoriaWeapon: undefined, pairedWeaponId: undefined } : {}) })} />{t('Tiro Incantesimo {n} · include i bonus da Incantatore', { n: i + 1 })}</label>}
    <CooperativeActorResources pc={participant} actor={a} index={i} mode={mode} combat={combat} table={table} onChange={onChange} />
    {(i === 0 || mode === 'tag') && a.attack && hasClass(participant, 'assassin') && (participant.primaryWeapon || participant.secondaryWeapon) && <label>{t('Arma dell’attacco {n}', { n: i + 1 })}<select aria-label={t('Arma dell’attacco {n}', { n: i + 1 })} value={a.weaponId ?? ''} onChange={(e) => onChange({ weaponId: e.target.value || undefined })}><option value="">{t('Non indicata · niente veleni sull’arma')}</option>{[participant.primaryWeapon, participant.secondaryWeapon].filter((w) => !!w).map((w) => <option key={w!.id} value={w!.id}>{w!.name}</option>)}</select></label>}
    {table && (mode !== 'help' || i === 0) && <div className="row">{(['hope', 'fear', 'advantageDie'] as const).map((key) => <label key={key}>{key === 'hope' ? t('Speranza') : key === 'fear' ? t('Paura') : t('d6 vantaggio/svantaggio')} {i + 1}<input type="number" min={1} max={key === 'advantageDie' ? 6 : key === 'hope' ? cooperationHopeDie(participant, a, mode) : a.feed ? 20 : 12} value={a.table?.[key] ?? ''} onChange={(e) => onChange({ table: { hope: 0, fear: 0, ...a.table, [key]: +e.target.value } })} /></label>)}
      {(() => { const wolfDie = !!hfOf(participant).wolfForm && (a.attack || [a.euphoriaWeapon, a.victoryKey, a.pairedWeaponId, a.quickFire, a.sixShotsWeaponId, a.lineOfSightWeaponId, a.colossusTargetId].some((x) => x !== undefined && x !== '')), rallyDie = participant.classState?.rallyDice?.find((d) => d.id === a.rallyDieId); if (!wolfDie && !rallyDie) return null; const label = wolfDie && !rallyDie ? t('d10 Forma di Lupo {i}', { i: i + 1 }) : t('Dadi extra al tavolo {i} · somma di {v}', { i: i + 1, v: [wolfDie && 'd10 Forma di Lupo', rallyDie && `d${rallyDie.sides} A Raccolta`].filter(Boolean).join(' e ') }); return <label>{label}<input aria-label={label} type="number" min={1} value={a.table?.extra ?? ''} onChange={(e) => onChange({ table: { hope: 0, fear: 0, ...a.table, extra: +e.target.value } })} /></label> })()}</div>}
    {onRemove && <button onClick={onRemove}>{t('Rimuovi partecipante')}</button>}
    </fieldset>
  )
}
