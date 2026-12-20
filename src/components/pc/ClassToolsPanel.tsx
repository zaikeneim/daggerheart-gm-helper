import { useMemo } from 'react'
import { availableForms, isDruid } from '../../rules/beastform.ts'
import { classInfo, customClassOf } from '../../rules/classes.ts'
import { domainLabel } from '../../rules/constants.ts'
import {
  COMPANION_UPGRADE_IDS,
  COMPANION_UPGRADES,
  companionAttack,
  companionEvasion,
  companionStressMax,
  isBeastbound,
  newCompanion,
  upgradeCount,
  upgradeSlots,
} from '../../rules/companion.ts'
import { useStore } from '../../store/useStore.ts'
import type { Companion, CompanionUpgradeId, PC } from '../../types.ts'
import { Field } from '../common.tsx'
import { HomebrewPowers } from './HomebrewPowers.tsx'
import { confirmDialog } from '../ui/dialogStore.ts'
import { navigate } from '../../router.ts'
import { FormDetails } from './BeastformModal.tsx'
import { MulticlassPanel } from './MulticlassPanel.tsx'
import { CoreClassQuick } from './CoreClassQuick.tsx'
import { ClassReference } from './ClassReference.tsx'
import { Icon } from '../ui/Icon.tsx'
import { classLabel, traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

const EXPERIENCE_EXAMPLES = [t('Fedele fino alla fine'), t('Guida esperta'), t('Massima allerta'), t('Protettivo'), t('Scout'), t('Vigile'), t('Cavalcatura fidata'), t('Intimidatorio')]

/** Compagno del Ranger Ferale: nome, Esperienze, attacco e opzioni di livello */
function CompanionEditor({ pc }: { pc: PC }) {
  const updatePc = useStore((s) => s.updatePc)
  const c = pc.companion
  if (!c)
    return (
      <section className="panel stack">
        <h3>{t('Compagno animale')}</h3>
        <p className="muted">{t('Il Ranger Ferale ha un compagno animale: Evasione 10, due Esperienze a +2, attacco in Mischia con un d6, 3 caselle di Stress.')}</p>
        <button className="primary" onClick={() => updatePc(pc.id, { companion: newCompanion() })}>
          {t('Crea il compagno')}
        </button>
      </section>
    )
  const set = (patch: Partial<Companion>) => updatePc(pc.id, { companion: { ...c, ...patch } })
  const slots = upgradeSlots(pc)
  const used = c.upgrades.length
  const vicious = upgradeCount(c, 'vicious')
  const atk = companionAttack(c)
  const changeUpgrade = (id: CompanionUpgradeId, delta: number) => {
    if (delta > 0) set({ upgrades: [...c.upgrades, id] })
    else {
      const i = c.upgrades.lastIndexOf(id)
      if (i < 0) return
      const upgrades = c.upgrades.filter((_, j) => j !== i)
      set({ upgrades, viciousDie: Math.min(c.viciousDie, upgrades.filter((u) => u === 'vicious').length), stressMarked: Math.min(c.stressMarked, companionStressMax({ ...c, upgrades })) })
    }
  }

  return (
    <div className="stack">
      <section className="panel stack">
        <h3>{t('Compagno animale')}</h3>
        <div className="fields">
          <Field label={t('Nome')}>
            <input value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Zanna')} />
          </Field>
          <Field label={t('Animale')}>
            <input value={c.species} onChange={(e) => set({ species: e.target.value })} placeholder={t('lupo, falco, orso…')} />
          </Field>
          <Field label={t('Come attacca')}>
            <input value={c.attack} onChange={(e) => set({ attack: e.target.value })} placeholder={t('zanne, artigli, becco…')} />
          </Field>
          <Field label={t('Danno')}>
            <select value={c.damageType} onChange={(e) => set({ damageType: e.target.value as Companion['damageType'] })}>
              <option value="phy">{t('fisico')}</option>
              <option value="mag">{t('magico')}</option>
            </select>
          </Field>
        </div>
        <small>
          {t('Evasione')}{' '}<b>{companionEvasion(c)}</b>{' '}{t('· Stress')}{' '}<b>{companionStressMax(c)}</b>{' '}{t('· Attacco')}{' '}<b>{atk.rangeName}</b>, <b>{pc.proficiency}{atk.die}</b>{' '}{t('(Competenza del PG e dado del compagno)')}
        </small>
        <small className="muted">{t('Per farlo agire: Tiro Incantesimo del PG; spendendo una Speranza si aggiunge un’Esperienza del compagno. Con un successo con Speranza, la prossima azione che si basa sul suo successo ha vantaggio.')}</small>
      </section>

      <section className="panel stack">
        <h3>{t('Esperienze del compagno')}</h3>
        {c.experiences.map((x, i) => (
          <div key={i} className="row tight">
            <input
              className="grow"
              value={x.name}
              list="companion-experiences"
              placeholder={t('Esperienza')}
              aria-label={t('Esperienza {n} del compagno', { n: i + 1 })}
              onChange={(e) => set({ experiences: c.experiences.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })}
            />
            <input
              type="number"
              min={0}
              max={9}
              value={x.bonus}
              aria-label={t('Bonus dell’Esperienza {n}', { n: i + 1 })}
              style={{ width: '4.5rem' }}
              onChange={(e) => set({ experiences: c.experiences.map((y, j) => (j === i ? { ...y, bonus: Number(e.target.value) || 0 } : y)) })}
            />
            {i >= 2 && (
              <button className="small ghost" aria-label={t('Togli l’Esperienza {n}', { n: i + 1 })} onClick={() => set({ experiences: c.experiences.filter((_, j) => j !== i) })}>
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
        <datalist id="companion-experiences">
          {EXPERIENCE_EXAMPLES.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <div className="row">
          <button className="small" onClick={() => set({ experiences: [...c.experiences, { name: '', bonus: 2 }] })}>
            {t('Aggiungi un’Esperienza')}
          </button>
          <small className="muted">{t('Quando il PG guadagna un’Esperienza, anche il compagno ne guadagna una (+2).')}</small>
        </div>
      </section>

      <section className="panel stack">
        <div className="row between">
          <h3>{t('Addestramento')}</h3>
          <small className={used > slots ? 'tag warn' : 'muted'}>
            {t('Opzioni scelte {used} su {slots} disponibili', { used, slots })}
          </small>
        </div>
        <small className="muted">{t('Una per ogni livello oltre il primo, una con la Specializzazione e due con la Maestria del Ferale.')}</small>
        <ul className="upgrade-list">
          {COMPANION_UPGRADE_IDS.map((id) => {
            const info = COMPANION_UPGRADES[id]
            const n = upgradeCount(c, id)
            return (
              <li key={id}>
                <div className="row tight">
                  <button className="small ghost" disabled={n === 0} onClick={() => changeUpgrade(id, -1)} aria-label={t('Togli {name}', { name: info.name })}>
                    −
                  </button>
                  <b className="nowrap">
                    {n}/{info.max}
                  </b>
                  <button className="small ghost" disabled={n >= info.max} onClick={() => changeUpgrade(id, 1)} aria-label={t('Aggiungi {name}', { name: info.name })}>
                    +
                  </button>
                  <span>
                    <b>{info.name}</b> <small className="muted">— {info.hint}</small>
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
        {vicious > 0 && (
          <label className="row tight">
            {t('Feroce: al dado')}
            <input type="number" min={0} max={vicious} value={c.viciousDie} style={{ width: '4.5rem' }} onChange={(e) => set({ viciousDie: Math.max(0, Math.min(vicious, Number(e.target.value) || 0)) })} />
            <small className="muted">
              {t('su {vicious}, il resto alla portata ({die}', { vicious, die: atk.die })}, {atk.rangeName})
            </small>
          </label>
        )}
      </section>

      <section className="panel stack">
        <h3>{t('In gioco')}</h3>
        <small>{t('Ogni danno, di qualunque entità, gli fa segnare 1 Stress. All’ultimo esce di scena e torna all’inizio del prossimo riposo con 1 Stress recuperato; quando il PG toglie Stress con una mossa di riposo, il compagno ne toglie altrettanti (l’app lo fa da sola nel riposo).')}</small>
        <div className="row">
          <button
            className="small danger"
            onClick={async () => {
              if (await confirmDialog({ title: t('Eliminare {name}?', { name: c.name || t('il compagno') }), message: t('Nome, Esperienze e addestramento andranno persi.'), confirmLabel: t('Elimina'), danger: true })) updatePc(pc.id, { companion: undefined })
            }}
          >
            {t('Elimina il compagno')}
          </button>
        </div>
      </section>
    </div>
  )
}

/** Forme del rango del Druido, per consultarle senza trasformarsi */
function BeastformReference({ pc }: { pc: PC }) {
  const all = useStore((s) => s.beastforms)
  const forms = useMemo(() => availableForms(all, pc), [all, pc])
  return (
    <section className="panel stack">
      <h3>{t('Forme Bestiali disponibili')}</h3>
      <small className="muted">{t('Per trasformarti usa «Forma Bestiale…» sulla scheda al tavolo: costa 1 Stress (o 3 Speranza con Evoluzione, che aumenta anche un tratto di +1).')}</small>
      {forms.length === 0 ? (
        <p className="muted">{t('Nessuna forma nel compendio: importa il manuale da Compendio → «Importa dal PDF del manuale».')}</p>
      ) : (
        <div className="grid cols-2">
          {forms.map((f) => (
            <details key={f.id} className="card">
              <summary>
                <span className="tag">R{f.tier}</span> <b>{f.name}</b>
              </summary>
              <FormDetails form={f} />
            </details>
          ))}
        </div>
      )}
    </section>
  )
}

/** Classe della casa: privilegi scritti dal GM, da consultare al tavolo */
function CustomClassReference({ pc }: { pc: PC }) {
  const list = useStore((s) => s.customClasses)
  const c = customClassOf(pc.classId, list)
  const edit = (
    <button className="small" onClick={() => navigate({ view: 'bestiary', tab: 'classi' })}>
      {t('Modifica nel Compendio')}
    </button>
  )
  if (!c)
    return (
      <section className="panel stack">
        <h3>{classLabel(pc.classId, classInfo(pc.classId).name)}</h3>
        <p className="muted">{t('Questa classe della casa non è in questo browser: ricreala nel Compendio o importa la scheda completa che la contiene.')}</p>
        <div className="row">{edit}</div>
      </section>
    )
  const sub = c.subclasses.find((s) => s.name.trim() === pc.subclass)
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row between">
          <h3>
            {c.name} <small className="tag">{c.origin || t('della casa')}</small>
          </h3>
          {edit}
        </div>
        <small className="muted">
          {t('Domini: {join} · Evasione base {evasion} · PF base {hp}', { join: c.domains.map(domainLabel).join(' + '), evasion: c.evasion, hp: c.hp })}
        </small>
        {(c.hopeFeature.name || c.hopeFeature.text) && (
          <p className="pre-wrap">
            <b>{c.hopeFeature.name || t('Privilegio della Speranza')}</b>{' '}{t('(3 Speranza): {text}', { text: c.hopeFeature.text })}
          </p>
        )}
        {c.features
          .filter((f) => f.name || f.text)
          .map((f, i) => (
            <p key={i} className="pre-wrap">
              <b>{f.name}:</b> {f.text}
            </p>
          ))}
      </section>
      {sub && (
        <section className="panel stack">
          <h3>{t('Sottoclasse: {name}', { name: sub.name })}</h3>
          {sub.spellcast && <small>{t('Tratto da incantatore: {traitLabel}', { traitLabel: traitLabel(sub.spellcast) })}</small>}
          {sub.text && <p className="pre-wrap">{sub.text}</p>}
        </section>
      )}
      {c.notes && (
        <section className="panel stack">
          <h3>{t('Note')}</h3>
          <p className="pre-wrap">{c.notes}</p>
        </section>
      )}
    </div>
  )
}

/** Sezione della pagina del PG per gli strumenti di classe */
export function ClassToolsPanel({ pc }: { pc: PC }) {
  return <div className="stack">
    {!classInfo(pc.classId).custom && <ClassReference pc={pc} />}
    <CoreClassQuick pc={pc} />
    <HomebrewPowers pc={pc} />
    <MulticlassPanel pc={pc} />
    {isDruid(pc) && <BeastformReference pc={pc} />}
    {isBeastbound(pc) && <CompanionEditor pc={pc} />}
    {classInfo(pc.classId).custom && <CustomClassReference pc={pc} />}
  </div>
}
