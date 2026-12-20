import { lazy, Suspense, useState } from 'react'
import { RANGES, TRAITS } from '../../rules/constants.ts'
import { handsUsed, MAX_INVENTORY_WEAPONS, pcStats, weaponAttack, type Modifiers } from '../../rules/equipment.ts'
import { starterArmor, uid, useStore } from '../../store/useStore.ts'
import type { Armor, PC, Tier, Weapon, WeaponCategory } from '../../types.ts'
import { signed, weaponSummary } from '../../utils.ts'
import { Field, NumberField } from '../common.tsx'
import { PickerModal } from '../PickerModal.tsx'
import { notify } from '../ui/dialogStore.ts'
import { changeArmor, equipWeapon } from '../../rules/equipmentChanges.ts'
import { ignoresBurden } from '../../rules/coreBonuses.ts'
import { SixShotsControls } from './SixShotsControls.tsx'
import { HfArmorControls } from './HfEquipmentControls.tsx'
import { frontierAvailable } from '../../rules/frontierTools.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'
import { traitLabel } from '../../i18n/labels.ts'

const FrontierToolsDialog = lazy(() => import('./FrontierToolsDialog.tsx'))
const ShotgunDialog = lazy(() => import('./ShotgunDialog.tsx'))

function modifiersLabel(m: Modifiers): string {
  const parts: string[] = []
  if (m.evasion) parts.push(t('Evasione {v}', { v: signed(m.evasion) }))
  if (m.armorScore) parts.push(t('Armatura {v}', { v: signed(m.armorScore) }))
  if (m.major) parts.push(t('soglia Maggiore {v}', { v: signed(m.major) }))
  if (m.severe) parts.push(t('soglia Grave {v}', { v: signed(m.severe) }))
  if (m.spellcast) parts.push(t('Incantesimi {v}', { v: signed(m.spellcast) }))
  for (const traitDef of TRAITS) if (m.traits[traitDef.key]) parts.push(`${traitLabel(traitDef.key)} ${signed(m.traits[traitDef.key])}`)
  return parts.join(', ')
}

/** Il nome dell'arma nuova, scritto con l'app in italiano o in inglese */
const isBlankWeaponName = (name: string) => name === 'Arma personalizzata' || name === t('Arma personalizzata')

function blankWeapon(category: WeaponCategory): Weapon {
  return { id: uid('wpn'), name: t('Arma personalizzata'), category, tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '', source: 'custom' }
}

export function EquipmentPanel({ pc }: { pc: PC }) {
  const { updatePc, markPc, addLog } = useStore.getState()
  const armors = useStore((s) => s.armors)
  const weapons = useStore((s) => s.weapons)
  const campaign = useStore((s) => s.campaign)
  const [frontierTool, setFrontierTool] = useState<'lasso' | 'shotgun' | null>(null)
  const [picker, setPicker] = useState<null | 'armor' | WeaponCategory | 'inventory'>(null)
  const stats = pcStats(pc)
  const set = (patch: Partial<PC>) => updatePc(pc.id, patch)
  const partyTier = (pc.level <= 1 ? 1 : pc.level <= 4 ? 2 : pc.level <= 7 ? 3 : 4) as Tier

  function equip(category: WeaponCategory, w: Weapon) {
    const copy = { ...w, id: uid('wpn') }
    const result = equipWeapon(pc, category, copy)
    if (result.problem) return void notify(result.problem, { kind: 'warning' })
    set(result.patch!)
  }

  function stash(category: WeaponCategory) {
    const w = category === 'primary' ? pc.primaryWeapon : pc.secondaryWeapon
    if (!w || pc.inventoryWeapons.length >= MAX_INVENTORY_WEAPONS) return
    set({ [category === 'primary' ? 'primaryWeapon' : 'secondaryWeapon']: null, inventoryWeapons: [...pc.inventoryWeapons, w] })
  }

  function swapIn(index: number, inDanger: boolean) {
    const w = pc.inventoryWeapons[index]
    if (inDanger && pc.stressMarked >= pc.stressMax) return void notify(t('Serve una casella Stress libera per impugnare in pericolo.'), { kind: 'warning' })
    const result = equipWeapon(pc, w.category, w, index)
    if (result.problem) return void notify(result.problem, { kind: 'warning' })
    set(result.patch!)
    if (inDanger) markPc(pc.id, 'stress', 1, t('impugna {name} in pericolo', { name: w.name }))
    else addLog('note', t('{name} impugna {name2}', { name: pc.name, name2: w.name }))
  }

  const weaponItems = (category: WeaponCategory | 'any') =>
    weapons
      .filter((w) => category === 'any' || w.category === category)
      .map((w) => ({
        id: w.id,
        title: w.name,
        tier: w.tier,
        subtitle: `${w.category === 'primary' ? t('Primaria') : t('Secondaria')} · ${weaponSummary(w)}${w.frame ? ` · ${w.frame}` : ''}`,
        detail: w.feature || undefined,
        tags: w.damageType.includes('mag') ? <span className="tag fear">{t('magica')}</span> : undefined,
      }))

  return (
    <div className="panel stack">
      <h3>{t('Equipaggiamento')}</h3>
      <div className="row tight">
        <span className="stat">
          <b>{stats.evasion}</b>
          <span>{t('Evasione')}</span>
        </span>
        <span className="stat">
          <b>{stats.armorScore}</b>
          <span>{t('Armatura')}</span>
        </span>
        <span className="stat">
          <b>
            {stats.major}/{stats.severe}
          </b>
          <span>{t('Soglie')}</span>
        </span>
        <span className="stat">
          <b>{handsUsed(pc)}/2</b>
          <span>{t('Mani')}</span>
        </span>
      </div>
      {stats.sources.length > 0 && (
        <small className="muted">
          {t('Modificatori attivi: {join}', { join: stats.sources.map((s) => `${s.source} (${modifiersLabel(s.modifiers)})`).join(' · ') })}
        </small>
      )}

      <h4>{t('Armatura')}</h4>
      {pc.armor ? (
        <><ArmorEditor armor={pc.armor} level={pc.level} onChange={(armor) => set({ armor })} /><HfArmorControls pc={pc} /></>
      ) : (
        <p className="muted">{t('Senza armatura: punteggio 0, soglie {level}', { level: pc.level })}/{pc.level * 2}.</p>
      )}
      <div className="row tight">
        <button className="small" onClick={() => setPicker('armor')}>
          {pc.armor ? t('Cambia armatura') : t('Indossa armatura')}
        </button>
        {pc.armor && (
          <button className="small ghost" onClick={() => set(changeArmor(pc, null))}>
            {t('Togli')}
          </button>
        )}
        {!pc.armor && (
          <button className="small ghost" onClick={() => set({ armor: starterArmor() })}>
            {t('Personalizzata')}
          </button>
        )}
      </div>
      <small className="muted">{t('L\'armatura non si cambia in pericolo e non si porta nello zaino. Le caselle segnate restano legate all\'armatura vecchia.')}</small>
      {!!pc.storedArmors?.length && (
        <section className="stack tight" aria-label={t('Armature conservate')}>
          <h4>{t('Armature conservate (non trasportate)')}</h4>
          {pc.storedArmors.map(({ armor, marked }) => (
            <div className="row between" key={armor.id}>
              <span>{armor.name} · {t('{marked} caselle segnate', { marked })}</span>
              <button className="small" onClick={() => set(changeArmor(pc, armor))}>{t('Indossa {name}', { name: armor.name })}</button>
            </div>
          ))}
        </section>
      )}

      <h4>{t('Armi attive')}</h4>
      {(['primary', 'secondary'] as WeaponCategory[]).map((cat) => {
        const w = cat === 'primary' ? pc.primaryWeapon : pc.secondaryWeapon
        const blocked = !ignoresBurden(pc) && cat === 'secondary' && pc.primaryWeapon?.burden === 2
        return (
          <div key={cat} className="panel flat stack tight">
            <div className="row between">
              <b>{cat === 'primary' ? t('Primaria') : t('Secondaria')}</b>
              <span className="row tight">
                <button className="small" disabled={blocked} onClick={() => setPicker(cat)}>
                  {w ? t('Cambia') : t('Scegli')}
                </button>
                {!w && (
                  <button className="small ghost" disabled={blocked} onClick={() => equip(cat, blankWeapon(cat))}>
                    {t('Personalizzata')}
                  </button>
                )}
                {w && (
                  <>
                    <button className="small ghost" disabled={pc.inventoryWeapons.length >= MAX_INVENTORY_WEAPONS} onClick={() => stash(cat)}>
                      {t('Nello zaino')}
                    </button>
                    <button className="small ghost" onClick={() => set({ [cat === 'primary' ? 'primaryWeapon' : 'secondaryWeapon']: null })}>
                      {t('Rimuovi')}
                    </button>
                  </>
                )}
              </span>
            </div>
            {blocked && <small className="muted">{t('L\'arma primaria è a due mani: niente arma secondaria.')}</small>}
            {w && <WeaponEditor weapon={w} pc={pc} onChange={(nw) => set({ [cat === 'primary' ? 'primaryWeapon' : 'secondaryWeapon']: nw })} />}
          </div>
        )
      })}

      <h4>
        {t('Armi nello zaino ({inventoryWeaponsCount}', { inventoryWeaponsCount: pc.inventoryWeapons.length })}/{MAX_INVENTORY_WEAPONS})
      </h4>
      {pc.inventoryWeapons.map((w, i) => (
        <div key={w.id} className="row between">
          <span>
            <b>{w.name}</b> <small className="muted">{weaponSummary(w, pc.proficiency)}</small>
          </span>
          <span className="row tight">
            <button className="small" onClick={() => swapIn(i, false)} title={t('Con calma o durante un riposo')}>
              {t('Impugna')}
            </button>
            <button className="small fear" onClick={() => swapIn(i, true)} title={t('In pericolo costa 1 Stress')}>
              {t('Impugna in pericolo (−1 Stress)')}
            </button>
            <button className="small ghost" onClick={() => set({ inventoryWeapons: pc.inventoryWeapons.filter((_, j) => j !== i) })} aria-label={t('Togli l’arma dallo zaino')}>
              <Icon name="close" />
            </button>
          </span>
        </div>
      ))}
      {pc.inventoryWeapons.length < MAX_INVENTORY_WEAPONS && (
        <button className="small" onClick={() => setPicker('inventory')}>
          {t('+ Arma nello zaino')}
        </button>
      )}

      {picker === 'armor' && (
        <PickerModal
          title={t('Scegli l\'armatura')}
          initialTier={armors.length ? partyTier : 0}
          items={armors.map((a) => ({
            id: a.id,
            title: a.name,
            tier: a.tier,
            subtitle: t('Soglie base {baseMajor}/{baseSevere} · Punteggio {baseScore}{feature}{frame}', { baseMajor: a.baseMajor, baseSevere: a.baseSevere, baseScore: a.baseScore, feature: a.feature ? ` · ${a.feature.split(':')[0]}` : '', frame: a.frame ? ` · ${a.frame}` : '' }),
            detail: a.feature || undefined,
          }))}
          empty={t('Nessuna armatura nel compendio: importala dal PDF (Compendio → Importa) o usa un\'armatura personalizzata.')}
          onPick={(id) => {
            const a = armors.find((x) => x.id === id)!
            set(changeArmor(pc, { ...a, id: uid('armor') }))
            setPicker(null)
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {(picker === 'primary' || picker === 'secondary') && (
        <PickerModal
          title={picker === 'primary' ? t('Scegli l\'arma primaria') : t('Scegli l\'arma secondaria')}
          initialTier={weapons.length ? partyTier : 0}
          items={weaponItems(picker).map((i) => {
            const w = weapons.find((x) => x.id === i.id)!
            const tooHeavy = !ignoresBurden(pc) && picker === 'secondary' && (pc.primaryWeapon?.burden ?? 0) + w.burden > 2
            return { ...i, disabled: tooHeavy }
          })}
          empty={t('Nessuna arma nel compendio: importala dal PDF o usa un\'arma personalizzata.')}
          onPick={(id) => {
            equip(picker, weapons.find((x) => x.id === id)!)
            setPicker(null)
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {frontierAvailable(campaign) && <section className="stack tight"><h4>{t('Ferri del Mestiere · Terre Aride')}</h4><small>{t('Conferma il privilegio indicato sulla tua arma: il nome non attiva regole automaticamente.')}</small><div className="row"><button onClick={() => setFrontierTool('lasso')}>{t('Lazo · Legato…')}</button><button disabled={!pc.primaryWeapon || pc.primaryWeapon.burden !== 2 || !!pc.beastform} onClick={() => setFrontierTool('shotgun')}>{t('Fucile a Pompa · Cartucce…')}</button></div></section>}
      {frontierTool && <Suspense fallback={<p>{t('Caricamento…')}</p>}>{frontierTool === 'shotgun' ? <ShotgunDialog pcId={pc.id} onClose={() => setFrontierTool(null)} /> : <FrontierToolsDialog pcId={pc.id} onClose={() => setFrontierTool(null)} />}</Suspense>}
      {picker === 'inventory' && (
        <PickerModal
          title={t('Arma nello zaino')}
          initialTier={weapons.length ? partyTier : 0}
          items={weaponItems('any')}
          empty={t('Nessuna arma nel compendio.')}
          onPick={(id) => {
            const w = weapons.find((x) => x.id === id)!
            set({ inventoryWeapons: [...pc.inventoryWeapons, { ...w, id: uid('wpn') }] })
            setPicker(null)
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  )
}

function ArmorEditor({ armor, level, onChange }: { armor: Armor; level: number; onChange: (a: Armor) => void }) {
  const [editing, setEditing] = useState(false)
  const set = (patch: Partial<Armor>) => onChange({ ...armor, ...patch })
  if (!editing) {
    return (
      <div className="stack tight">
        <div className="row between">
          <span>
            <b>{armor.name}</b> <small className="muted" title={t('Rango')}>R{armor.tier}</small>
          </span>
          <button className="small ghost" onClick={() => setEditing(true)}>
            {t('Modifica')}
          </button>
        </div>
        <small className="muted">
          {t('Soglie base {baseMajor}/{baseSevere} (+{level} livello = {n}/{n2}) · Punteggio {baseScore}', { baseMajor: armor.baseMajor, baseSevere: armor.baseSevere, level, n: armor.baseMajor + level, n2: armor.baseSevere + level, baseScore: armor.baseScore })}
        </small>
        {armor.feature && <small>{armor.feature}</small>}
      </div>
    )
  }
  return (
    <div className="stack tight">
      <div className="fields">
        <Field label={t('Nome')}>
          <input value={armor.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <NumberField label={t('Soglia base Maggiore')} value={armor.baseMajor} onChange={(n) => set({ baseMajor: n })} />
        <NumberField label={t('Soglia base Grave')} value={armor.baseSevere} onChange={(n) => set({ baseSevere: n })} />
        <NumberField label={t('Punteggio base')} value={armor.baseScore} min={0} max={12} onChange={(n) => set({ baseScore: Math.max(0, n) })} />
      </div>
      <Field label={t('Caratteristica (es. Heavy: −1 to Evasion)')}>
        <input value={armor.feature} onChange={(e) => set({ feature: e.target.value })} />
      </Field>
      <button className="small" onClick={() => setEditing(false)}>
        {t('Fatto')}
      </button>
    </div>
  )
}

function WeaponEditor({ weapon, pc, onChange }: { weapon: Weapon; pc: PC; onChange: (w: Weapon) => void }) {
  const [editing, setEditing] = useState(weapon.source === 'custom' && isBlankWeaponName(weapon.name))
  const set = (patch: Partial<Weapon>) => onChange({ ...weapon, ...patch })
  const attack = weaponAttack(pc, weapon)
  if (!editing) {
    return (
      <div className="stack tight">
        <div className="row between">
          <span>
            <b>{weapon.name}</b> <small className="muted" title={t('Rango')}>R{weapon.tier}</small>
          </span>
          <button className="small ghost" onClick={() => setEditing(true)}>
            {t('Modifica')}
          </button>
        </div>
        <small className="muted">{weaponSummary(weapon, pc.proficiency)}</small>
        <small>
          {t('Attacco {signed} · danni {damage}', { signed: signed(attack.modifier), damage: attack.damage })}
        </small>
        {weapon.boundDamage === true && weapon.category === 'primary' && weapon.burden === 2 && <small>{t('Vincolato: +{level} già incluso nei danni dell’Ikonis.', { level: pc.level })}</small>}
        {weapon.feature && <small>{weapon.feature}</small>}
        <SixShotsControls key={weapon.id} pcId={pc.id} weaponId={weapon.id} allowSetup />
        {attack.warnings.map((w) => (
          <span key={w} className="tag warn">
            {w}
          </span>
        ))}
      </div>
    )
  }
  return (
    <div className="stack tight">
      <div className="fields">
        <Field label={t('Nome')}>
          <input value={weapon.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label={t('Tratto')}>
          <select value={weapon.trait} onChange={(e) => set({ trait: e.target.value })}>
            {TRAITS.map((traitDef) => (
              <option key={traitDef.key} value={traitDef.nameEn}>
                {traitLabel(traitDef.key)}
              </option>
            ))}
            <option value="Spellcast">{t('Incantatore')}</option>
          </select>
        </Field>
        <Field label={t('Portata')}>
          <select value={weapon.range} onChange={(e) => set({ range: e.target.value })}>
            {RANGES.map((r) => (
              <option key={r.en} value={r.en}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Dado (senza Competenza)')}>
          <input value={weapon.damage} onChange={(e) => set({ damage: e.target.value })} placeholder="d8+3" />
        </Field>
        <Field label={t('Tipo')}>
          <select value={weapon.damageType} onChange={(e) => set({ damageType: e.target.value })}>
            <option value="phy">{t('Fisico')}</option>
            <option value="mag">{t('Magico')}</option>
            <option value="phy/mag">{t('Fisico o magico')}</option>
          </select>
        </Field>
        <Field label={t('Mani')}>
          <select value={weapon.burden} onChange={(e) => set({ burden: parseInt(e.target.value, 10) as 1 | 2 })}>
            <option value={1}>{t('Una mano')}</option>
            <option value={2}>{t('Due mani')}</option>
          </select>
        </Field>
      </div>
      <Field label={t('Caratteristica (es. Reliable: +1 to attack rolls)')}>
        <input value={weapon.feature} onChange={(e) => set({ feature: e.target.value })} />
      </Field>
      <label className="row">
        <input type="checkbox" checked={weapon.boundDamage === true} disabled={weapon.boundDamage !== true && (weapon.category !== 'primary' || weapon.burden !== 2)} onChange={(e) => set({ boundDamage: e.target.checked })} />
        {t('Ikonis · Vincolato automatico: confermo che la base esclude il bonus di livello')}
      </label>
      <small className="muted">{t('La Scheda Madre: arma primaria a due mani. Se il livello è già sommato nel campo Dado, sottrailo prima di attivare. Il bonus segue il livello e non aumenta il massimo critico; disattivando torna la base inserita.')}</small>
      <button className="small" onClick={() => setEditing(false)}>
        {t('Fatto')}
      </button>
    </div>
  )
}
