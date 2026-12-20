import { lazy, Suspense, useState } from 'react'
import { Empty, Field, NumberField } from '../components/common.tsx'
import { PcQuickCard } from '../components/PcCard.tsx'
import { DomainCardsPanel } from '../components/pc/DomainCardsPanel.tsx'
import { EquipmentPanel } from '../components/pc/EquipmentPanel.tsx'
import { ExpansionEditor } from '../components/pc/ExpansionPanel.tsx'
import { HeritagePanel } from '../components/pc/HeritagePanel.tsx'
import { PcCardsPanel } from '../components/pc/PcCardsPanel.tsx'
import { InventoryPanel } from '../components/pc/InventoryPanel.tsx'
import { BackgroundPanel } from '../components/pc/BackgroundPanel.tsx'
import { CLASS_IDS, domainLabel, STARTING_TRAIT_ARRAY, TRAITS, tierOfLevel } from '../rules/constants.ts'
import { subclassSpellcast } from '../rules/classAccess.ts'
import { pcStats } from '../rules/equipment.ts'
import { useStore } from '../store/useStore.ts'
import type { ClassId, PC, TraitKey } from '../types.ts'
import { signed } from '../utils.ts'
import { LevelUpModal } from '../components/pc/LevelUpModal.tsx'
import { AccessibilityPanel } from '../components/pc/AccessibilityPanel.tsx'
import { ADVANCEMENT_SHORT, SUBCLASS_STAGE_LABEL, SUBCLASS_STAGES, subclassStage } from '../rules/leveling.ts'
import { PcCopyModal } from '../components/pc/PcCopyModal.tsx'
import { PcExportModal } from '../components/pc/PcExportModal.tsx'
import { PcImportModal } from '../components/pc/PcImportModal.tsx'
import { confirmDialog, notify } from '../components/ui/dialogStore.ts'
import { withFreshIds } from '../rules/pcSheet.ts'
import { navigate, tabFromSlug, useRoute } from '../router.ts'
import { PortraitField } from '../components/PortraitField.tsx'
import { CoreBonusSettings } from '../components/pc/CoreBonusSettings.tsx'
import { EffectsPanel } from '../components/pc/EffectsPanel.tsx'
import { usesHopeFear } from '../rules/hopeFear.ts'
import { ClassToolsPanel } from '../components/pc/ClassToolsPanel.tsx'
import { ClassGuideButton } from '../components/pc/ClassGuideDialog.tsx'
import { isDruid } from '../rules/beastform.ts'
import { isBeastbound } from '../rules/companion.ts'
import { classInfo, customSpellcast, isCustomClassId } from '../rules/classes.ts'
import { FRAME_PRESETS, presetFor } from '../rules/campaign.ts'
import { Icon } from '../components/ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'
import { ancestryLabel, bilingualName, classLabel, communityLabel, featureLabel, subclassLabel, traitLabel, traitVerbs } from '../i18n/labels.ts'

const ReanimatedRebirthDialog = lazy(() => import('../components/pc/ReanimatedRebirthDialog.tsx'))

export function PartyView() {
  const pcs = useStore((s) => s.pcs)
  const { addPc } = useStore.getState()
  // il PG aperto è nell'indirizzo (#/pg/<id>): ricarica e link diretti lo ritrovano
  const route = useRoute()
  const selected = route.id && pcs.some((p) => p.id === route.id) ? route.id : (pcs[0]?.id ?? null)
  const setSelected = (id: string | null) => navigate(id ? { view: 'party', id } : { view: 'party' }, { replace: true })
  const [dialog, setDialog] = useState<'import' | 'export' | null>(null)
  const pc = pcs.find((p) => p.id === selected) ?? null

  return (
    <div className="split">
      <aside className="stack">
        <div className="row between">
          <h2>{t('Schede del gruppo')}</h2>
          <button className="primary" onClick={() => setSelected(addPc())}>
            {t('+ Nuovo PG')}
          </button>
        </div>
        <div className="row tight">
          <button className="small" onClick={() => setDialog('import')}>
            {t('Importa schede…')}
          </button>
          <button className="small" disabled={pcs.length === 0} onClick={() => setDialog('export')}>
            {t('Esporta…')}
          </button>
        </div>
        {pcs.length === 0 && <Empty>{t('Aggiungi i personaggi dei tuoi giocatori o importa le loro schede.')}</Empty>}
        {pcs.map((p) => (
          <button key={p.id} className={`card ${p.id === selected ? 'selected' : ''}`} aria-pressed={p.id === selected} style={{ textAlign: 'left' }} onClick={() => setSelected(p.id)}>
            <div className="card-title">
              <b>{p.name}</b>
              <small className="muted">
                {t('{name} liv. {level}', { name: classLabel(p.classId, classInfo(p.classId).name), level: p.level })} · {ancestryLabel(p.ancestry)} {communityLabel(p.community)}
              </small>
            </div>
            <small className="muted">
              {t('Giocatore:')}{' '}{p.player || '—'}{' '}{t('· PF {n}/{hpMax} · Speranza {hope}', { n: p.hpMax - p.hpMarked, hpMax: p.hpMax, hope: p.hope })}
            </small>
          </button>
        ))}
      </aside>
      <section>{pc ? <PcEditor key={pc.id} pc={pc} onDeleted={() => setSelected(null)} onSelect={setSelected} /> : <Empty>{t('Seleziona un personaggio.')}</Empty>}</section>
      {dialog === 'import' && <PcImportModal onClose={() => setDialog(null)} onImported={(ids) => ids[0] && setSelected(ids[0])} />}
      {dialog === 'export' && <PcExportModal initial={[]} onClose={() => setDialog(null)} />}
    </div>
  )
}

type PcTab = 'sheet' | 'classTools' | 'heritage' | 'equipment' | 'inventory' | 'story' | 'access' | 'hopeFear'

const PC_TABS: { key: PcTab; label: string }[] = [
  { key: 'sheet', label: t('Scheda') },
  { key: 'classTools', label: t('Classe') },
  { key: 'heritage', label: t('Origini e carte') },
  { key: 'equipment', label: t('Equipaggiamento') },
  { key: 'inventory', label: t('Inventario') },
  { key: 'story', label: t('Storia e note') },
  { key: 'access', label: t('Accessibilità') },
  { key: 'hopeFear', label: t('Hope & Fear') },
]

/** Nome della sezione nell'indirizzo (#/pg/<id>/equipaggiamento) */
const PC_TAB_SLUG: Record<PcTab, string> = {
  sheet: 'scheda',
  classTools: 'classe',
  heritage: 'origini',
  equipment: 'equipaggiamento',
  inventory: 'inventario',
  story: 'storia',
  access: 'accessibilita',
  hopeFear: 'espansioni',
}

function PcEditor({ pc, onDeleted, onSelect }: { pc: PC; onDeleted: () => void; onSelect: (id: string) => void }) {
  const { updatePc, removePc } = useStore.getState()
  const [levelingUp, setLevelingUp] = useState(false)
  const [rebirthOpen, setRebirthOpen] = useState(false)
  const andaluria = useStore((s) => presetFor(s.campaign.frame?.id) === FRAME_PRESETS['dark-heart-of-andaluria'])
  const [dialog, setDialog] = useState<'export' | 'copy' | null>(null)
  const hideHopeFear = useStore((s) => !!s.settings.hideHopeFear)
  const set = (patch: Partial<PC>) => {
    const problem = updatePc(pc.id, patch)
    if (problem) notify(problem, { kind: 'warning' })
  }
  // anche per ridisegnare la scheda quando il GM cambia una classe della casa
  const customClasses = useStore((s) => s.customClasses)
  const cls = classInfo(pc.classId)
  const missingCustom = isCustomClassId(pc.classId) && !customClasses.some((c) => c.id === pc.classId)
  // opzioni di Hope & Fear nascoste dalle impostazioni (restano quelle già scelte)
  const classIds = CLASS_IDS.filter((id) => !hideHopeFear || !classInfo(id).expansion || id === pc.classId)
  const stats = pcStats(pc)
  const traitSum = Object.values(pc.traits).reduce((a, b) => a + b, 0)
  const standardSum = STARTING_TRAIT_ARRAY.reduce((a, b) => a + b, 0)

  function changeClass(id: ClassId) {
    const next = classInfo(id)
    const keepHp = pc.hpMax - cls.hp
    const subclass = next.subclasses[0] ?? ''
    set({ classId: id, subclass, hpMax: next.hp + Math.max(0, keepHp), ...(next.expansion && !pc.multiclass ? { spellcastTrait: subclassSpellcast(id, subclass) } : customSpellcast(id, subclass) ? { spellcastTrait: customSpellcast(id, subclass) } : {}) })
  }
  function changeSubclass(subclass: string) {
    const trait = customSpellcast(pc.classId, subclass)
    set({ subclass, ...(cls.expansion && !pc.multiclass ? { spellcastTrait: subclassSpellcast(pc.classId, subclass) } : trait ? { spellcastTrait: trait } : {}) })
  }

  // Forma Bestiale (Druido) e compagno (Ranger Ferale) hanno la loro sezione, con il nome giusto
  const classTabLabel = pc.multiclass ? t('Classe') : isDruid(pc) ? t('Forma Bestiale') : isBeastbound(pc) ? t('Compagno') : t('Classe')
  const visibleTabs = PC_TABS.filter((tabDef) => (tabDef.key !== 'hopeFear' || !hideHopeFear || usesHopeFear(pc)) && (tabDef.key !== 'classTools' || classTabLabel)).map((tabDef) => (tabDef.key === 'classTools' && classTabLabel ? { ...tabDef, label: classTabLabel } : tabDef))
  const requested = tabFromSlug(PC_TAB_SLUG, useRoute().tab, 'sheet')
  const tab = visibleTabs.some((tabDef) => tabDef.key === requested) ? requested : 'sheet'
  const setTab = (next: PcTab) => navigate({ view: 'party', id: pc.id, tab: PC_TAB_SLUG[next] }, { replace: true })

  return (
    <div className="pc-editor">
      <div className="stack pc-editor-main">
        <div className="row between">
          <h2>{pc.name}</h2>
          <div className="row tight">
            <a href="#/academy/voce~creazione">{t('Guida alla scheda')}</a>
            <button onClick={() => setLevelingUp(true)} disabled={pc.level >= 10}>
              {t('Sali di livello')}
            </button>
            <button className="small" onClick={() => setDialog('export')}>
              {t('Esporta…')}
            </button>
            <button className="small" onClick={() => setDialog('copy')}>
              {t('Altra campagna…')}
            </button>
            <button
              className="small"
              onClick={() => {
                const copy = { ...withFreshIds(pc), name: t('{name} (copia)', { name: pc.name }) }
                useStore.getState().importPcs([copy])
                notify(t('Creata la copia di {name}.', { name: pc.name }), { kind: 'success' })
                onSelect(copy.id)
              }}
            >
              {t('Duplica')}
            </button>
            <button
              className="small danger"
              onClick={async () => {
                const ok = await confirmDialog({ title: t('Eliminare {name}?', { name: pc.name }), message: t('La scheda sparisce da questa campagna. Per tenerne una copia, prima esportala.'), confirmLabel: t('Elimina'), danger: true })
                if (ok) {
                  removePc(pc.id)
                  onDeleted()
                }
              }}
            >
              {t('Elimina')}
            </button>
          </div>
        </div>
        <div className="row tight" role="group" aria-label={t('Sezioni della scheda di {name}', { name: pc.name })}>
          {visibleTabs.map((tabDef) => (
            <button key={tabDef.key} aria-pressed={tab === tabDef.key} className={tab === tabDef.key ? 'active' : ''} onClick={() => setTab(tabDef.key)}>
              {tabDef.label}
            </button>
          ))}
        </div>

        {pc.permanentDeparture && <p className="callout fear" role="status">{t('Ha lasciato per sempre il gruppo per l’Umbra. La scheda rimane nell’archivio del GM e non partecipa ai tiri, ai riposi o allo schermo giocatori.')}</p>}
        {pc.witheringBody && <p className="callout fear" role="status">{t('Corpo originale reclamato per sempre dalla Selva Avvizzente alla morte ({tokensAtDeath} gettoni). Non è disponibile per il recupero dei resti.', { tokensAtDeath: pc.witheringBody.tokensAtDeath })}</p>}
        {pc.dead && andaluria && <button className="small" disabled={!!pc.witheringBody || !!pc.permanentDeparture} onClick={() => setRebirthOpen(true)}>{t('Risveglio concordato del Rianimato…')}</button>}
        {rebirthOpen && <Suspense fallback={<p role="status">{t('Apertura risveglio…')}</p>}><ReanimatedRebirthDialog pc={pc} onClose={() => setRebirthOpen(false)} /></Suspense>}
        {/* Anteprima al tavolo vicino alle schede, anche quando il layout è a colonna singola. */}
        <details className="panel pc-live-preview" open={tab === 'sheet'}>
          <summary><Icon name="session-session" /> <b>{t('Anteprima al tavolo')}</b></summary>
          <PcQuickCard pc={pc} />
        </details>
        {tab === 'sheet' && (
          <>
            <PortraitField kind="PG" name={pc.name} imageKey={pc.portraitKey} onChange={(portraitKey) => set({ portraitKey })} />
            <CoreBonusSettings pc={pc} onChange={set} />
            <EffectsPanel pc={pc} />
            <div className="grid cols-2">
              <div className="panel stack">
                <h3>{t('Identità')}</h3>
                <div className="fields">
                  <Field label={t('Nome')}>
                    <input value={pc.name} onChange={(e) => set({ name: e.target.value })} />
                  </Field>
                  <Field label={t('Pronomi')}>
                    <input value={pc.pronouns} onChange={(e) => set({ pronouns: e.target.value })} />
                  </Field>
                  <Field label={t('Giocatore')}>
                    <input value={pc.player} onChange={(e) => set({ player: e.target.value })} />
                  </Field>
                  <NumberField label={t('Livello (rango {tierOfLevel})', { tierOfLevel: tierOfLevel(pc.level) })} value={pc.level} min={1} max={10} onChange={(n) => set({ level: Math.min(10, Math.max(1, n)) })} />
                  <Field label={t('Classe')}>
                    <select value={pc.classId} onChange={(e) => changeClass(e.target.value as ClassId)}>
                      {classIds
                        .filter((id) => !classInfo(id).expansion)
                        .map((id) => (
                          <option key={id} value={id}>
                            {bilingualName(classInfo(id).name, classInfo(id).nameEn)}
                          </option>
                        ))}
                      {classIds.some((id) => classInfo(id).expansion) && (
                        <optgroup label={t('Hope & Fear')}>
                          {classIds
                            .filter((id) => classInfo(id).expansion)
                            .map((id) => (
                              <option key={id} value={id}>
                                {bilingualName(classInfo(id).name, classInfo(id).nameEn)}
                              </option>
                            ))}
                        </optgroup>
                      )}
                      {(customClasses.length > 0 || missingCustom) && (
                        <optgroup label={t('Della casa')}>
                          {customClasses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {classInfo(c.id).name} ({classInfo(c.id).nameEn})
                            </option>
                          ))}
                          {missingCustom && <option value={pc.classId}>{cls.name}</option>}
                        </optgroup>
                      )}
                    </select>
                  </Field>
                  <Field label={t('Sottoclasse')}>
                    {cls.subclasses.length === 0 ? (
                      <input value={pc.subclass} onChange={(e) => set({ subclass: e.target.value })} />
                    ) : (
                      <select value={pc.subclass} onChange={(e) => changeSubclass(e.target.value)}>
                        {!cls.subclasses.includes(pc.subclass) && <option value={pc.subclass}>{pc.subclass || '—'}</option>}
                        {cls.subclasses.map((s) => (
                          <option key={s} value={s}>{subclassLabel(s)}</option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field label={t('Stadio della sottoclasse')}>
                    <select value={pc.subclassStage ?? ''} onChange={(e) => set({ subclassStage: (e.target.value || undefined) as PC['subclassStage'] })}>
                      <option value="">{t('Dagli avanzamenti ({SUBCLASS_STAGE_LABEL}', { SUBCLASS_STAGE_LABEL: SUBCLASS_STAGE_LABEL[subclassStage({ advancements: pc.advancements })] })})</option>
                      {SUBCLASS_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {SUBCLASS_STAGE_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {missingCustom && <small className="callout warn">{t('La classe della casa di {name} non è in questo browser: ricreala nel Compendio («Classi della casa») o importa la scheda completa che la contiene.', { name: pc.name })}</small>}
                <small className="muted">
                  {t('Domini: {join} · Evasione base {evasion} · PF base {hp} · Privilegio della Speranza: {hopeFeature} (3 Speranza)', { join: cls.domains.map(domainLabel).join(' + '), evasion: cls.evasion, hp: cls.hp, hopeFeature: featureLabel(cls.hopeFeature) })}
                </small>
                <div className="row tight">
                  <ClassGuideButton pc={pc} />
                </div>
              </div>

              <div className="panel stack">
                <h3>{t('Tratti')}</h3>
                <div className="fields">
                  {TRAITS.map((tabDef) => (
                    <label key={tabDef.key} className="field" title={traitVerbs(tabDef.key)}>
                      <span>
                        {traitLabel(tabDef.key)}
                        {pc.spellcastTrait === tabDef.key && <> <Icon name="dice-spellcast" label={t('Tratto da incantatore')} /></>}
                        {pc.markedTraits?.includes(tabDef.key) ? ' ●' : ''}
                        {stats.traits[tabDef.key] !== pc.traits[tabDef.key] ? t(' → {signed}', { signed: signed(stats.traits[tabDef.key]) }) : ''}
                      </span>
                      <input
                        type="number"
                        value={pc.traits[tabDef.key]}
                        onChange={(e) => set({ traits: { ...pc.traits, [tabDef.key]: parseInt(e.target.value, 10) || 0 } })}
                      />
                    </label>
                  ))}
                </div>
                {(pc.markedTraits?.length ?? 0) > 0 && (
                  <small className="muted">
                    {t('● marcato: non si aumenta di nuovo fino al livello')}{' '}{pc.level < 5 ? 5 : 8}.{' '}
                    <button className="small ghost" onClick={() => set({ markedTraits: [] })}>
                      {t('Libera')}
                    </button>
                  </small>
                )}
                <small className={traitSum !== standardSum && pc.level === 1 ? 'tag warn' : 'muted'}>
                  {t('Distribuzione iniziale: +2, +1, +1, 0, 0, −1 (somma {signed}; attuale {signed2}', { signed: signed(standardSum), signed2: signed(traitSum) })})
                </small>
                <Field label={t('Tratto da incantatore')}>
                  <select value={pc.spellcastTrait} onChange={(e) => set({ spellcastTrait: e.target.value as TraitKey | '' })}>
                    <option value="">{t('— nessuno —')}</option>
                    {TRAITS.map((tabDef) => (
                      <option key={tabDef.key} value={tabDef.key}>
                        {traitLabel(tabDef.key)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>

            <div className="grid cols-2">
              <div className="panel stack">
                <h3>{t('Risorse')}</h3>
                <div className="fields">
                  <NumberField label={t('Bonus Evasione (tot. {evasion})', { evasion: stats.evasion })} value={pc.evasionBonus} onChange={(n) => set({ evasionBonus: n })} />
                  <NumberField label={t('PF massimi')} value={pc.hpMax} min={1} max={12} onChange={(n) => set({ hpMax: Math.max(1, n), hpMarked: Math.min(pc.hpMarked, Math.max(1, n)) })} />
                  <NumberField label={t('Stress massimo')} value={pc.stressMax} min={1} max={12} onChange={(n) => set({ stressMax: Math.max(1, n), stressMarked: Math.min(pc.stressMarked, Math.max(1, n)) })} />
                  <NumberField label={t('Competenza')} value={pc.proficiency} min={1} max={6} onChange={(n) => set({ proficiency: Math.max(1, n) })} />
                  <NumberField label={t('Cicatrici')} value={pc.scars} min={0} max={6} onChange={(n) => set({ scars: Math.min(6, Math.max(0, n)) })} />
                </div>
              </div>

              <div className="panel stack">
                <h3>{t('Esperienze')}</h3>
                {pc.experiences.map((ex, i) => (
                  <div key={i} className="row">
                    <input
                      className="grow"
                      value={ex.name}
                      aria-label={t('Esperienza {n}', { n: i + 1 })}
                      placeholder={t('es. Assassina del Sindacato Zaffiro')}
                      onChange={(e) => set({ experiences: pc.experiences.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                    />
                    <input
                      type="number"
                      value={ex.bonus}
                      aria-label={t('Bonus di {name}', { name: ex.name || t('Esperienza {i}', { i: i + 1 }) })}
                      onChange={(e) => set({ experiences: pc.experiences.map((x, j) => (j === i ? { ...x, bonus: parseInt(e.target.value, 10) || 0 } : x)) })}
                    />
                    <button className="small ghost" onClick={() => set({ experiences: pc.experiences.filter((_, j) => j !== i) })} aria-label={t('Rimuovi esperienza')}>
                      <Icon name="close" />
                    </button>
                  </div>
                ))}
                <button className="small" onClick={() => set({ experiences: [...pc.experiences, { name: '', bonus: 2 }] })}>
                  {t('+ Esperienza')}
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'story' && (
          <>
          <BackgroundPanel pc={pc} onChange={set} />
          <div className="panel stack">
            <h3>{t('Storia e note')}</h3>
            <Field label={t('Agganci narrativi (uno per riga: persone, luoghi, segreti, debiti)')}>
              <textarea
                rows={4}
                value={pc.hooks}
                onChange={(e) => set({ hooks: e.target.value })}
                placeholder={t('La sorella scomparsa nella Foresta Grigia\nDeve 3 sacchi d\'oro al Sindacato\nHa giurato vendetta contro il capitano Ferrovecchio')}
              />
            </Field>
            <Field label={t('Note (background, connessioni…)')}>
              <textarea rows={8} value={pc.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
            {(pc.advancements?.length ?? 0) > 0 && (
              <small className="muted">
                {t('Avanzamenti:')}{' '}
                {pc.advancements!.map((a, i) => (
                  <span key={i}>
                    {i > 0 ? ' · ' : ''}{t('liv. {level}', { level: a.level })} {ADVANCEMENT_SHORT[a.id]}
                  </span>
                ))}
              </small>
            )}
          </div>
          </>
        )}

        {tab === 'heritage' && (
          <>
            <div className="grid cols-2">
              <HeritagePanel pc={pc} />
              <PcCardsPanel pc={pc} />
            </div>
            <DomainCardsPanel pc={pc} />
          </>
        )}
        {tab === 'equipment' && <EquipmentPanel pc={pc} />}
        {tab === 'inventory' && <InventoryPanel pc={pc} />}
        {tab === 'access' && <AccessibilityPanel pc={pc} />}
        {tab === 'hopeFear' && <ExpansionEditor pc={pc} />}
        {tab === 'classTools' && <ClassToolsPanel pc={pc} />}
      </div>

      {levelingUp && <LevelUpModal pc={pc} onClose={() => setLevelingUp(false)} />}
      {dialog === 'export' && <PcExportModal initial={[pc.id]} onClose={() => setDialog(null)} />}
      {dialog === 'copy' && <PcCopyModal pc={pc} onClose={() => setDialog(null)} onMoved={onDeleted} />}
    </div>
  )
}
