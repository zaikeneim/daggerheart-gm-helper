import type { Campaign, Combat, PC } from '../types.ts'
import { rollDie } from '../rules/dice.ts'
import { damageProtectionOptions, type IncomingDamagePlan, type IncomingDamageRequest, type DamageProtection } from '../rules/incomingDamage.ts'
import { hfUseAvailable } from '../rules/hopeFearCosts.ts'
import { hfPoolValue } from '../rules/hopeFearPools.ts'
import { eyeForEyeUseProblem, hasEyeForEye } from '../rules/eyeForEye.ts'
import { hasNotOverYet } from '../rules/notOverYet.ts'
import { prepareUmbraScarDamage } from '../rules/umbraScars.ts'
import { dreadPhysicalImmune, dreadStateTokens } from '../rules/dreadStates.ts'
import { t } from '../i18n/i18n.ts'

export function DamageProtectionControls({ pcs, combat, request, onChange, preview, campaign, beforeFireRoll }: { pcs: PC[]; combat: Combat | null; request: IncomingDamageRequest; onChange: (request: IncomingDamageRequest) => void; preview?: IncomingDamagePlan; campaign?: Campaign; beforeFireRoll?: () => boolean }) {
  const original = pcs.find((p) => p.id === request.pcId)!
  const p = request.protection ?? {}, target = pcs.find((q) => q.id === p.redirectId) ?? original
  const options = damageProtectionOptions(pcs, target), before = damageProtectionOptions(pcs, original)
  const fireScars = campaign ? prepareUmbraScarDamage(target, campaign, '0') : { bonus: 0 }
  const set = (patch: Partial<DamageProtection>) => onChange({ ...request, protection: { ...p, ...patch } })
  const choose = (label: string, key: 'redirectId' | 'allyArmorId' | 'seraphId' | 'renewalId' | 'airId', list: PC[]) => list.length > 0 && <label className="field">{label}<select value={p[key] ?? ''} onChange={(e) => key === 'redirectId' ? onChange({ ...request, prayer: null, protection: { redirectId: e.target.value } }) : set({ [key]: e.target.value })}><option value="">{t('Non utilizzare')}</option>{list.map((q) => <option value={q.id} key={q.id}>{q.name}</option>)}</select></label>
  const check = (label: string, key: 'iron' | 'earth' | 'fire' | 'loyal' | 'companionArmor' | 'moonNew' | 'impenetrable') => <label><input type="checkbox" checked={!!p[key]} onChange={(e) => set({ [key]: e.target.checked })} /> {label}</label>
  const die = (label: string, sides: number, value: number | undefined, onValue: (n: number | undefined) => void, beforeRoll?: () => boolean) => <div className="row"><label>{label}<input type="number" min={1} max={sides} value={value ?? ''} onChange={(e) => onValue(e.target.value === '' ? undefined : Number(e.target.value))} /></label><button className="small" onClick={() => { if (beforeRoll && !beforeRoll()) return; onValue(rollDie(sides)) }}>{t('Tira {label}', { label })}</button></div>
  return <details>
    <summary>{t('Protezioni e risposte al danno · core e Hope & Fear')}</summary>
    <div className="stack">
      <small className="muted">{t('Scelte facoltative, pagate soltanto con «Applica». Conferma le distanze: le zone non simulano automaticamente contatto e portata. I dadi qui tirati non spendono risorse.')}</small>
      {request.damageType === 'phy' && dreadPhysicalImmune(target) && <p className="callout">{t('Foschia Spettrale: il destinatario effettivo è incorporeo e immune a questo danno fisico.')}</p>}
      {dreadStateTokens(target, 'dread-dark-army') > 0 && <fieldset className="stack tight"><legend>{t('Armata delle Tenebre · riduzione del danno')}</legend>
        <label>{t('Gettoni da spendere (disponibili {dreadStateTokens}', { dreadStateTokens: dreadStateTokens(target, 'dread-dark-army') })})<input type="number" min={0} max={dreadStateTokens(target, 'dread-dark-army')} value={p.dreadArmyCount ?? 0} onChange={(e) => set({ dreadArmyCount: Number(e.target.value), dreadArmyDice: [], confirmed: false })} /></label>
        {!!p.dreadArmyCount && <label>{t('D8 Armata · un risultato per gettone')}<input value={p.dreadArmyDice?.join(' ') ?? ''} onChange={(e) => set({ dreadArmyDice: e.target.value.trim() ? e.target.value.trim().split(/[\s,;]+/).map(Number) : [], confirmed: false })} /></label>}
        <small>{t('La somma dei d8 riduce il danno prima di Infinito, Preghiera, resistenze e soglie. Conferma questo ordine col GM.')}</small>
      </fieldset>}
      {choose(t('Protettore Fedele · 1 Stress al Guardiano, prende tutto il danno'), 'redirectId', before.redirect)}
      {p.redirectId && <small>{t('Destinatario effettivo: {name}. Soglie, armatura e trasformazioni sono quelle del protettore. Preghiera va scelta nuovamente dopo aver cambiato destinatario.', { name: target.name })}</small>}
      {(options.aetherArmor || options.stableArmor || options.moonNew || options.infiniteHalf) && <fieldset className="stack tight"><legend>{t('Hope & Fear · destinatario effettivo')}</legend>
        {(options.aetherArmor || options.stableArmor) && <label className="field"><span>{t('Alternativa alla prima Casella Armatura')}</span><select aria-label={t('Alternativa alla prima Casella Armatura')} value={p.hfArmor ?? ''} onChange={(e) => onChange({ ...request, useArmor: e.target.value ? true : request.useArmor, protection: { ...p, hfArmor: (e.target.value || undefined) as DamageProtection['hfArmor'] } })}><option value="">{t('Armatura ordinaria')}</option>{options.aetherArmor && <option value="aether" disabled={!hfUseAvailable(target, 'aether-armor')}>{t('Ali Celestiali · 1 Speranza · 1/scena')}</option>}{options.stableArmor && <option value="focus">{t('Posa Stabile · 1 Focus')}</option>}</select></label>}
        {p.hfArmor && <small>{t('Una sola prima riduzione di gravità, anche senza caselle libere. Conferma con il GM che la sostituzione è applicabile. Nessuna Casella Armatura verrà consumata per questa riduzione.')}</small>}
        {options.moonNew && check(t('Luna Nuova · 1 Speranza, annulla soltanto danno Minore prima dell’Armatura'), 'moonNew')}
        {options.infiniteHalf && <label className="field"><span>{t('Protezione dell’Infinito')}</span><select aria-label={t('Protezione dell’Infinito')} value={p.infinite ?? ''} onChange={(e) => set({ infinite: (e.target.value || undefined) as DamageProtection['infinite'] })}><option value="">{t('Non usare')}</option><option value="half" disabled={!hfUseAvailable(target, 'infinite-half')}>{t('1 Favore · dimezza il danno · 1/riposo')}</option>{options.infiniteIgnore && <option value="ignore" disabled={!hfUseAvailable(target, 'infinite-ignore')}>{t('1 Favore · evita tutti i PF · 1/lungo')}</option>}</select></label>}
      </fieldset>}
      {options.iron && request.damageType === 'phy' && !request.direct && check(t('Volontà di Ferro · seconda Casella Armatura del destinatario'), 'iron')}
      {choose(t('Compagni d’Arme · 1 Armatura dell’alleato Ravvicinato'), 'allyArmorId', options.allyArmor)}
      {choose(t('Proteggere la Vita · 3 Speranze dell’alleato Ravvicinato, −1 PF'), 'seraphId', options.seraph)}
      {choose(t('Difensore · 1 Stress del Druido in Forma Bestiale, −1 PF se almeno 2'), 'renewalId', options.renewal)}
      {combat && <label className="field">{t('Attaccante · per risposte elementali')}<select value={request.enemyId ?? ''} onChange={(e) => onChange({ ...request, enemyId: e.target.value, ...(p.eyeForEye ? { melee: false, protection: { ...p, eyeForEye: false, confirmed: false } } : {}) })}><option value="">{t('Nessuno / danno ambientale')}</option>{combat.adversaries.map((a) => <option value={a.id} key={a.id}>{a.label}</option>)}</select></label>}
      <label><input type="checkbox" checked={!!request.attackHit} onChange={(e) => onChange({ ...request, attackHit: e.target.checked })} />{' '}{t('Il danno proviene da un attacco riuscito')}</label>
      <label><input type="checkbox" checked={!!request.melee} onChange={(e) => onChange({ ...request, melee: e.target.checked })} />{' '}{t('L’attaccante è in Mischia con il destinatario effettivo')}</label>
      {combat && hasEyeForEye(target) && <fieldset className="stack tight"><legend>{t('Occhio per Occhio · Juggernaut')}</legend>
        <label><input type="checkbox" checked={!!p.eyeForEye} disabled={!!eyeForEyeUseProblem(target)} onChange={(e) => set({ eyeForEye: e.target.checked, confirmed: false })} />{t('Occhio per Occhio · 1 Stress · una volta per riposo')}</label>
        <small>{t('Dopo le protezioni, l’avversario che causa il danno in Mischia segna tanti PF quanti ne perdi realmente. Nessun nuovo tiro o danno da confrontare con soglie e resistenze. Il costo non riduce retroattivamente questo danno.')}</small>
        {eyeForEyeUseProblem(target) && <small>{eyeForEyeUseProblem(target)}</small>}
      </fieldset>}
      {hasNotOverYet(target) && <fieldset className="stack tight"><legend>{t('Non è Ancora Finita · Juggernaut')}</legend>
        <label className="field">{t('Non è Ancora Finita')}<select value={p.notOverYet ?? ''} onChange={(e) => set({ notOverYet: (e.target.value || undefined) as DamageProtection['notOverYet'], confirmed: false })}><option value="">{t('Non utilizzare')}</option><option value="hope">{t('Guadagna 1 Speranza')}</option><option value="stress">{t('Rimuovi 1 Stress')}</option></select></label>
        <small>{t('Richiede danno Grave dopo l’Armatura e le altre riduzioni di gravità, anche con la regola del danno Massiccio. Evitare soltanto PF non cambia la gravità. Il beneficio segue il danno e i costi; Speranza e Stress rispettano i limiti della scheda.')}</small>
      </fieldset>}
      {choose(t('Aura di Aria · fonte Ravvicinata, solo attacchi non in Mischia'), 'airId', options.air)}
      {p.airId && die(t('D8 Aura di Aria'), 8, p.airValue, (airValue) => set({ airValue }))}
      {options.earth && <>{check(t('Dominio di Terra · un d6 per PF da segnare, ogni 6 evita un PF'), 'earth')}{p.earth && <><label className="field">{t('D6 Dominio di Terra · separati da spazi')}<input value={p.earthValues?.join(' ') ?? ''} onChange={(e) => set({ earthValues: e.target.value.trim() ? e.target.value.trim().split(/[\s,;]+/).map(Number) : [] })} /></label><button className="small" disabled={!preview?.hpBeforeEarth} onClick={() => set({ earthValues: Array.from({ length: preview?.hpBeforeEarth ?? 0 }, () => rollDie(6)) })}>{t('Tira {n} d6 Dominio di Terra', { n: preview?.hpBeforeEarth ?? 0 })}</button></>}</>}
      {options.fire && <>{check(t('Incarnazione di Fuoco · risposta magica all’attaccante in Mischia'), 'fire')}{p.fire && <>{die(t('D10 risposta di Fuoco'), 10, p.fireValue, (fireValue) => set({ fireValue }), () => !fireScars.problem && (beforeFireRoll?.() ?? true))}{fireScars.problem && <small role="alert">{fireScars.problem}</small>}{!!fireScars.bonus && <small>{t('La Forza dell’Odio: +{bonus} dalle Cicatrici di {name}, aggiunto una sola volta alla conferma, prima delle resistenze. Inserisci solo il risultato del d10, senza questo bonus.', { bonus: fireScars.bonus, name: target.name })}{Number.isInteger(p.fireValue) && p.fireValue! >= 1 && p.fireValue! <= 10 && t(' Totale prima delle resistenze: {n}.', { n: p.fireValue! + fireScars.bonus })}</small>}<label className="field">{t('Resistenza dell’attaccante al Fuoco magico')}<select value={p.fireResistance ?? 'none'} onChange={(e) => set({ fireResistance: e.target.value as 'none' | 'resistant' | 'immune' })}><option value="none">{t('Nessuna')}</option><option value="resistant">{t('Resistente')}</option><option value="immune">{t('Immune')}</option></select></label></>}</>}
      {options.water && combat?.stage && <label className="field">{t('Aura di Acqua · 1 Stress, sposta l’attaccante entro Prossima')}<select value={p.waterZone ?? ''} onChange={(e) => set({ waterZone: e.target.value })}><option value="">{t('Non spostare')}</option>{combat.stage.zones.map((z) => <option value={z.id} key={z.id}>{z.name}</option>)}</select></label>}
      {options.impenetrable && check(t('Impenetrabile ({name}) · 1 Stress invece dell’ultimo PF · 1/riposo breve', { name: target.armor?.name ?? 'armatura' }), 'impenetrable')}
      {options.loyal && <>{check(t('Amico Fedele · il compagno entro Prossima prende l’attacco che segnerebbe l’ultimo PF'), 'loyal')}{p.loyal && check(t('Il compagno usa Corazzato · 1 Armatura del Ranger invece dello Stress'), 'companionArmor')}</>}
      {options.talismans.length > 0 && <fieldset className="stack tight"><legend>{t('Talismani posseduti dal destinatario effettivo')}</legend>
        <small>{t('Un gettone per talismano evita un PF residuo, non abbassa la gravità e non cura PF già segnati. Di norma si risolve dopo le altre protezioni; con Dominio di Terra scegli l’ordine dei dadi. Conferma che gli oggetti sono ancora indossati o portati.')}</small>
        {options.talismans.map((owner) => <label key={owner.id}><input type="checkbox" checked={p.talismanIds?.includes(owner.id) ?? false} onChange={(e) => { const ids = e.target.checked ? [...(p.talismanIds ?? []), owner.id] : (p.talismanIds ?? []).filter((id) => id !== owner.id); set({ talismanIds: ids, talismanBeforeEarth: ids.length ? p.talismanBeforeEarth : undefined }) }} />{t('Talismano di {name} · 1 gettone ({hfPoolValue} disponibili), −1 PF', { name: owner.name, hfPoolValue: hfPoolValue(owner, 'talisman') })}</label>)}
        {p.earth && !!p.talismanIds?.length && <label><input type="checkbox" checked={!!p.talismanBeforeEarth} onChange={(e) => set({ talismanBeforeEarth: e.target.checked, earthValues: [] })} />{t('Risolvi i talismani prima dei d6 di Dominio di Terra · cambia il numero di dadi da tirare')}</label>}
      </fieldset>}
      <label><input type="checkbox" checked={!!p.confirmed} onChange={(e) => set({ confirmed: e.target.checked })} />{' '}{t('Confermo portate e presupposti narrativi delle protezioni')}</label>
    </div>
  </details>
}
