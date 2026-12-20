import { useState } from 'react'
import { applyHfArmor, checkHfWeaponReload, hfArmorProperty, hfArmorUseAvailable, hfWeaponProperty, hfWeaponReloadStatus, reloadHfWeapon, type HfEquipmentResult } from '../../rules/hfEquipment.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { PC } from '../../types.ts'
import { SHINING_PENDING } from '../../rules/armorCostEvents.ts'
import { t } from '../../i18n/i18n.ts'

/** Pubblica il PG aggiornato da una proprietà HF in un solo passo annullabile. */
function commit(pcId: string, resolve: (pc: PC) => HfEquipmentResult): string | null {
  return runDomainAction((s) => {
    const pc = s.pcs.find((p) => p.id === pcId)
    if (!pc) return { problem: t('PG non più disponibile.') }
    const result = resolve(pc)
    if (!result.pc) return { problem: result.problem ?? t('Proprietà non applicabile.') }
    return { pcs: s.pcs.map((p) => p.id === pcId ? result.pc! : p), note: result.note }
  })
}

/** Ricarica: controllo d6 dopo ogni attacco con l’arma e ricarica a pagamento quando serve. */
export function HfWeaponControls({ pcId, weaponId, pendingEventId }: { pcId: string; weaponId: string; pendingEventId?: string }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === pcId))
  const [die, setDie] = useState<number | ''>(''), [problem, setProblem] = useState('')
  const weapon = pc && [pc.primaryWeapon, pc.secondaryWeapon].find((w) => w?.id === weaponId)
  if (!pc || !weapon || hfWeaponProperty(weapon) !== 'reloading') return null
  const status = hfWeaponReloadStatus(pc, weaponId)
  const checked = !pendingEventId || !!pc.equipmentEventIds?.includes(`reload-check:${pendingEventId}`)
  return <section className="stack tight" aria-label={t('Ricarica')}>
    <b>{t('Ricarica · {name}', { name: weapon.name })}: {status.problem ?? (status.needed ? t('da ricaricare prima del prossimo attacco') : t('pronta'))}</b>
    {!checked && !status.needed && <div className="row tight">
      <label>{t('d6 Ricarica (vuoto = app)')}<input type="number" min={1} max={6} aria-label={t('d6 Ricarica')} value={die} onChange={(e) => setDie(e.target.value ? Number(e.target.value) : '')} /></label>
      <button className="small" onClick={() => { const error = commit(pcId, (p) => checkHfWeaponReload(p, { weaponId, eventId: pendingEventId!, confirmed: true, ...(die === '' ? {} : { value: die }) })); setProblem(error ?? ''); if (!error) setDie('') }}>{t('Controllo Ricarica dopo l’attacco')}</button>
    </div>}
    {status.needed && <button className="small" onClick={() => setProblem(commit(pcId, (p) => reloadHfWeapon(p, { weaponId, eventId: uid('reload'), confirmed: true })) ?? '')}>{t('Ricarica l’arma · 1 Stress')}</button>}
    <small>{t('Dopo ogni attacco con quest’arma si tira un d6: con 1 bisogna ricaricarla (1 Stress) prima di sparare ancora.')}</small>
    {problem && <p role="alert">{problem}</p>}
  </section>
}

/** Proprietà delle armature HF che il tavolo dichiara nel momento giusto. */
export function HfArmorControls({ pc }: { pc: PC }) {
  const [problem, setProblem] = useState('')
  const kind = hfArmorProperty(pc.armor)
  if (!kind || kind === 'lined' || kind === 'mnemonic' || kind === 'mending') return kind ? <small className="muted">{kind === 'lined' ? t('Foderata: nella finestra dei danni, 1 Stress annulla un danno Minore.') : kind === 'mnemonic' ? t('Mnemoniche: una volta per scena il richiamo dalla riserva è gratuito (finestra di richiamo).') : t('Rimarginante: al termine di ogni riposo si cancella una Casella Armatura in automatico.')}</small> : null
  const apply = (request: Parameters<typeof applyHfArmor>[1]) => setProblem(commit(pc.id, (p) => applyHfArmor(p, request)) ?? '')
  return <section className="stack tight" aria-label={t('Proprietà dell’armatura')}>
    {kind === 'shining' && <>
      <small>{t('Una volta per scena, dopo aver speso Speranza puoi cancellare una Casella Armatura. La riparazione è facoltativa e non costa altra Speranza.')}</small>
      {pc.resources?.some((resource) => resource.id === SHINING_PENDING && resource.current === 1) && <button className="small" disabled={!hfArmorUseAvailable(pc, 'shining') || pc.armorMarked < 1} onClick={() => apply({ kind, eventId: uid('shining'), confirmed: true, hopeSpent: 1 })}>{t('Risplendente · usa la spesa registrata e ripara una Casella Armatura')}</button>}
      <details><summary>{t('Spesa risolta soltanto al tavolo')}</summary><p>{t('Usa questo comando solo se la spesa non è stata registrata nell’app.')}</p><button className="small" disabled={!hfArmorUseAvailable(pc, 'shining') || pc.armorMarked < 1} onClick={() => apply({ kind, eventId: uid('shining-table'), confirmed: true, hopeSpent: 1 })}>{t('Risplendente · conferma spesa al tavolo e ripara')}</button></details>
    </>}
    {kind === 'divine' && <small>{t('Divina: ogni Casella Armatura segnata nell’app concede automaticamente una Speranza, entro il limite della scheda. Per un evento del tavolo registra le caselle nel tracciato Armatura; la correzione diretta della scheda non concede benefici.')}</small>}
    {problem && <p role="alert">{problem}</p>}
  </section>
}
