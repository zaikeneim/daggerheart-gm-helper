import { createPortal } from 'react-dom'
import { backgroundForClass, backgroundForExport, bondAddress } from '../../rules/background.ts'
import { domainLabel, TRAITS } from '../../rules/constants.ts'
import { goldLabel, pcStats, weaponAttack } from '../../rules/equipment.ts'
import { ADVANCEMENT_SHORT, SUBCLASS_STAGE_LABEL, SUBCLASS_STAGES, subclassStage } from '../../rules/leveling.ts'
import { ancestryFeatureEnabled, resolvedHeritage } from '../../rules/heritage.ts'
import type { PrintedCard } from '../../import/printedCards.ts'
import type { BookIndex } from '../../import/book.ts'
import { pcClassFeatures, subclassFeatures } from '../../rules/classFeatures.ts'
import { hopeMax } from '../../store/useStore.ts'
import type { BackgroundAnswer, HeritageFeature, PC, Weapon } from '../../types.ts'
import { signed } from '../../utils.ts'
import { classInfo, customClassOf } from '../../rules/classes.ts'
import { Icon } from '../ui/Icon.tsx'
import { ancestryLabel, classLabel, communityLabel, rangeLabel, subclassLabel, traitLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

/** Dati caricati prima della stampa: carte importate e ritratti già pronti come URL */
export interface PrintExtras {
  cards: PrintedCard[]
  portraits: Record<string, string>
  /** Manuali importati: testo dei privilegi di classe */
  book?: BookIndex | null
  /** Gruppo completo per i nomi correnti dei destinatari dei Legami, anche non selezionati per la stampa. */
  pcs?: Pick<PC, 'id' | 'name'>[]
}

export interface PrintOptions {
  /** Caselle vuote da compilare a matita invece dello stato attuale */
  blank: boolean
  cardText: boolean
  includeNotes: boolean
  /** Separato dalle note del GM; i chiamanti precedenti mantengono il comportamento originario. */
  includeBackground?: boolean
  backgroundOnly?: boolean
}

function printableBackground(pc: PC, book: BookIndex | null): BackgroundAnswer[] {
  const classIds = [...new Set([pc.classId, ...(pc.multiclass ? [pc.multiclass.classId] : [])])]
  const entries = new Map<string, BackgroundAnswer>()
  for (const classId of classIds) {
    for (const entry of backgroundForClass(pc, classId, book)) entries.set(`${entry.classId}:${entry.id}`, entry)
    for (const entry of backgroundForClass(pc, classId, book, 'bond')) entries.set(`${entry.classId}:${entry.id}`, entry)
  }
  for (const entry of backgroundForExport(pc, book)) entries.set(`${entry.classId}:${entry.id}`, entry)
  return [...entries.values()]
}

function BackgroundSections({ entries, pc, pcs }: { entries: BackgroundAnswer[]; pc: PC; pcs: Pick<PC, 'id' | 'name'>[] }) {
  const groups = new Map<string, { title: string; entries: BackgroundAnswer[] }>()
  for (const entry of entries) {
    const key = entry.kind === 'background' ? 'personal' : `${entry.kind === 'bond' ? 'bond:' : ''}${entry.classId}`
    if (!groups.has(key)) groups.set(key, { title: entry.kind === 'background' ? t('Background personale') : `${entry.kind === 'bond' ? t('Legami') : t('Domande di classe')} · ${classLabel(entry.classId, classInfo(entry.classId).name)}`, entries: [] })
    groups.get(key)!.entries.push(entry)
  }
  return <>{[...groups].map(([key, group]) => <section className="pc-background" key={key}>
    <h2>{group.title}</h2>
    {group.entries.map((entry, i) => <div className="pc-background-entry" key={entry.id}>
      <h3 className="pc-background-question">{i + 1}. {entry.question || t('Domanda di background')}</h3>
      {entry.kind === 'bond' && <p>{bondAddress(entry, pc, pcs)}</p>}
      <p className="pc-pre pc-background-answer">{entry.answer || t('Risposta: __________________________________________________')}</p>
    </div>)}
  </section>)}</>
}

function PrintedBackground({ pc, book, pcs }: { pc: PC; book: BookIndex | null; pcs: Pick<PC, 'id' | 'name'>[] }) {
  const entries = printableBackground(pc, book)
  return <article className="pc-sheet">
    <header>
      <h1>{pc.name}</h1>
      <p>{t('Background · {name}', { name: classLabel(pc.classId, classInfo(pc.classId).name) })}{pc.subclass ? t(' · {subclass}', { subclass: subclassLabel(pc.subclass) }) : ''}{' '}{t('· livello {level}', { level: pc.level })}</p>
      <p>{[pc.ancestry, pc.community, pc.player ? t('Giocatore: {player}', { player: pc.player }) : ''].filter(Boolean).join(' · ')}</p>
    </header>
    {entries.length ? <BackgroundSections entries={entries} pc={pc} pcs={pcs} /> : <p>{t('Nessuna domanda di background nella scheda.')}</p>}
  </article>
}

function Boxes({ total, filled, blank, label }: { total: number; filled: number; blank: boolean; label: string }) {
  return (
    <div className="pc-track">
      <span>{label}</span>
      <span className="pc-boxes">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`pc-box ${!blank && i < filled ? 'on' : ''}`} />
        ))}
      </span>
    </div>
  )
}

function WeaponRow({ pc, w, slot }: { pc: PC; w: Weapon; slot: string }) {
  const a = weaponAttack(pc, w)
  return (
    <tr>
      <td>{slot}</td>
      <td>
        <b>{w.name}</b>
        {w.feature && <div className="pc-small">{w.feature}</div>}
      </td>
      <td>{signed(a.modifier)}</td>
      <td>{rangeLabel(w.range)}</td>
      <td>{a.damage}</td>
    </tr>
  )
}

/** Privilegi di una carta: il nome sempre, il testo solo se richiesto come per le carte dominio */
function Features({ features, cardText }: { features: Pick<HeritageFeature, 'name' | 'text'>[]; cardText: boolean }) {
  return <>{features.filter((f) => f.name.trim() || f.text.trim()).map((f, i) => (
    <div key={i} className="pc-small">
      <b>{f.name || t('Privilegio')}</b>{cardText && f.text ? t(': {text}', { text: f.text }) : ''}
    </div>
  ))}</>
}

function PrintedPc({ pc, options, extras }: { pc: PC; options: PrintOptions; extras: PrintExtras }) {
  const cls = classInfo(pc.classId)
  const stats = pcStats(pc)
  const loadout = pc.domainCards.filter((d) => d.inLoadout)
  const vault = pc.domainCards.filter((d) => !d.inLoadout)
  const { ancestry: a, community: c } = resolvedHeritage(pc, extras.cards)
  const reached = SUBCLASS_STAGES.indexOf(subclassStage(pc))
  const customSubclass = customClassOf(pc.classId)?.subclasses.find((x) => x.name.trim() === pc.subclass)
  // carte stampabili, poi manuale importato; le tappe non ancora ottenute non si stampano
  const subclassSet = subclassFeatures(pc.classId, pc.subclass, { cards: extras.cards, book: extras.book ?? null })
  const freeText = subclassSet.source === 'custom' && !Object.values(customSubclass?.stages ?? {}).some((list) => list?.length)
  const subclassShown = freeText ? [] : SUBCLASS_STAGES.filter((stage, i) => i <= reached && subclassSet.stages[stage].length)
  const portrait = extras.portraits[pc.id]
  const classSets = pcClassFeatures(pc, extras.book ?? null)
  const background = (options.includeBackground ?? options.includeNotes) ? printableBackground(pc, extras.book ?? null) : []
  return (
    <article className="pc-sheet">
      <div className={`pc-top${portrait ? ' with-portrait' : ''}`}>
        <div className="pc-top-main">
          <header>
            <h1>{pc.name}</h1>
            <p>
              {classLabel(pc.classId, cls.name)} — {subclassLabel(pc.subclass)} ({SUBCLASS_STAGE_LABEL[subclassStage(pc)]}) · {ancestryLabel(pc.ancestry)} · {t('{community} · livello {level}', { community: communityLabel(pc.community), level: pc.level })}
              {pc.pronouns ? t(' · {pronouns}', { pronouns: pc.pronouns }) : ''}
              {pc.player ? t(' · giocatore: {player}', { player: pc.player }) : ''}
            </p>
          </header>

          <section className="pc-row">
            {TRAITS.map((traitDef) => (
              <div key={traitDef.key} className="pc-stat">
                <b>{signed(stats.traits[traitDef.key])}</b>
                <span>
                  {traitLabel(traitDef.key)}
                  {pc.spellcastTrait === traitDef.key && <> <Icon name="dice-spellcast" label={t('Tratto da incantatore')} /></>}
                </span>
              </div>
            ))}
          </section>

          <section className="pc-row">
            <div className="pc-stat">
              <b>{stats.evasion}</b>
              <span>{t('Evasione')}</span>
            </div>
            <div className="pc-stat">
              <b>{stats.armorScore}</b>
              <span>{t('Punteggio armatura')}</span>
            </div>
            <div className="pc-stat">
              <b>{stats.proficiency}</b>
              <span>{t('Competenza')}</span>
            </div>
            <div className="pc-thresholds">
              <span>{t('Minore')}</span>
              <b>{stats.major}</b>
              <span>{t('Maggiore')}</span>
              <b>{stats.severe}</b>
              <span>{t('Grave')}</span>
            </div>
          </section>
        </div>
        {portrait && (
          <figure className="pc-portrait-frame">
            <img src={portrait} alt={t('Ritratto di {name}', { name: pc.name })} />
            <figcaption>{pc.name}</figcaption>
          </figure>
        )}
      </div>

      <section className="pc-tracks">
        <Boxes label={t('Punti Ferita')} total={pc.hpMax} filled={pc.hpMarked} blank={options.blank} />
        <Boxes label={t('Stress')} total={pc.stressMax} filled={pc.stressMarked} blank={options.blank} />
        <Boxes label={t('Speranza')} total={hopeMax(pc)} filled={pc.hope} blank={options.blank} />
        <Boxes label={t('Caselle Armatura')} total={stats.armorScore} filled={pc.armorMarked} blank={options.blank} />
      </section>

      {pc.experiences.length > 0 && (
        <section>
          <h2>{t('Esperienze')}</h2>
          <p>{pc.experiences.map((e) => `${e.name || t('Esperienza')} ${signed(e.bonus)}`).join(' · ')}</p>
        </section>
      )}

      <section>
        <h2>{t('Armi e armatura')}</h2>
        <table>
          <thead>
            <tr>
              <th />
              <th>{t('Arma')}</th>
              <th>{t('Attacco')}</th>
              <th>{t('Portata')}</th>
              <th>{t('Danni')}</th>
            </tr>
          </thead>
          <tbody>
            {pc.primaryWeapon && <WeaponRow pc={pc} w={pc.primaryWeapon} slot={t('Primaria')} />}
            {pc.secondaryWeapon && <WeaponRow pc={pc} w={pc.secondaryWeapon} slot={t('Secondaria')} />}
            {pc.inventoryWeapons.map((w) => (
              <WeaponRow key={w.id} pc={pc} w={w} slot={t('Zaino')} />
            ))}
          </tbody>
        </table>
        {pc.armor ? (
          <p>
            <b>{pc.armor.name}</b>{' '}{t('— soglie base {baseMajor}/{baseSevere}, punteggio {baseScore}', { baseMajor: pc.armor.baseMajor, baseSevere: pc.armor.baseSevere, baseScore: pc.armor.baseScore })}
            {pc.armor.feature ? t('. {feature}', { feature: pc.armor.feature }) : ''}
          </p>
        ) : (
          <p>{t('Senza armatura.')}</p>
        )}
      </section>

      <section>
        <h2>{t('Privilegi di classe')}</h2>
        <div className="pc-card">
          <b>{classSets.primary.className}</b>
          <Features features={[...(classSets.primary.hope.name ? [{ name: t('{name} (Speranza, 3)', { name: classSets.primary.hope.name }), text: classSets.primary.hope.text }] : []), ...classSets.primary.features]} cardText={options.cardText} />
        </div>
        {classSets.secondary && (
          <div className="pc-card">
            <b>{t('Multiclasse: {className}', { className: classSets.secondary.className })}</b>
            <Features features={classSets.secondary.features} cardText={options.cardText} />
          </div>
        )}
      </section>

      <section>
        <h2>{t('Origine, comunità e sottoclasse')}</h2>
        <div className="pc-card">
          <b>{t('Origine:')}{' '}{pc.ancestry || '—'}</b>
          {a.mode === 'mixed' && <span className="pc-small">{' '}{t('(mista: {join}', { join: a.ancestries.join(' · ') })})</span>}
          {a.mode === 'custom' && <span className="pc-small">{' '}{t('(personalizzata)')}</span>}
          <Features features={a.features.filter((_, i) => ancestryFeatureEnabled(pc, i === 0 ? 0 : 1))} cardText={options.cardText} />
        </div>
        <div className="pc-card">
          <b>{t('Comunità:')}{' '}{pc.community || '—'}</b>
          {c.mode === 'custom' && <span className="pc-small">{' '}{t('(personalizzata)')}</span>}
          <Features features={[c.feature]} cardText={options.cardText} />
          {c.others && <div className="pc-small">{t('Frequenta anche: {others}', { others: c.others })}</div>}
        </div>
        <div className="pc-card">
          <b>{t('Sottoclasse:')}{' '}{pc.subclass || '—'}</b> <span className="pc-small">({SUBCLASS_STAGE_LABEL[subclassStage(pc)]})</span>
          {subclassShown.map((stage) => (
            <div key={stage}>
              <span className="pc-small">{SUBCLASS_STAGE_LABEL[stage]}</span>
              <Features features={subclassSet.stages[stage]} cardText={options.cardText} />
            </div>
          ))}
          {freeText && customSubclass?.text && options.cardText && <div className="pc-small pc-pre">{customSubclass.text}</div>}
        </div>
      </section>

      <section>
        <h2>{t('Carte dominio')}</h2>
        {loadout.length === 0 && <p>{t('Nessuna carta in dotazione.')}</p>}
        {loadout.map((d) => (
          <div key={d.id} className="pc-card">
            <b>{d.card.name}</b>{' '}
            <span className="pc-small">
              ({domainLabel(d.card.domain) || '—'}{t(', livello {level}, recupero {recallCost}', { level: d.card.level, recallCost: d.card.recallCost })})
            </span>
            {options.cardText && d.card.text && <div className="pc-small">{d.card.text}</div>}
          </div>
        ))}
        {vault.length > 0 && <p className="pc-small">{t('Riserva: {join}', { join: vault.map((d) => d.card.name).join(', ') })}</p>}
      </section>

      <section>
        <h2>{t('Inventario')}</h2>
        <p>
          {pc.items.length ? pc.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`).join(' · ') : t('Nessun oggetto.')}{' '}{t('— Oro: {goldLabel}', { goldLabel: goldLabel(pc.gold) })}
        </p>
      </section>

      {(pc.advancements?.length ?? 0) > 0 && (
        <section>
          <h2>{t('Avanzamenti')}</h2>
          <p className="pc-small">{pc.advancements!.map((a) => t('liv. {level} {ADVANCEMENT_SHORT}', { level: a.level, ADVANCEMENT_SHORT: ADVANCEMENT_SHORT[a.id] })).join(' · ')}</p>
        </section>
      )}

      {background.length > 0 && <BackgroundSections entries={background} pc={pc} pcs={extras.pcs ?? []} />}
      {options.includeNotes && (pc.hooks.trim() || pc.notes.trim()) && (
        <section>
          <h2>{t('Agganci e note')}</h2>
          {pc.hooks.trim() && <p className="pc-pre">{pc.hooks}</p>}
          {pc.notes.trim() && <p className="pc-pre pc-small">{pc.notes}</p>}
        </section>
      )}
    </article>
  )
}

/** Schede da stampare o salvare in PDF: fuori dallo schermo, visibili solo in stampa */
export function PcPrintSheet({ pcs, options, extras = { cards: [], portraits: {} } }: { pcs: PC[]; options: PrintOptions; extras?: PrintExtras }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="print-only pc-print">
      {pcs.map((pc) => (
        options.backgroundOnly
          ? <PrintedBackground key={pc.id} pc={pc} book={extras.book ?? null} pcs={extras.pcs ?? pcs} />
          : <PrintedPc key={pc.id} pc={pc} options={options} extras={{ ...extras, pcs: extras.pcs ?? pcs }} />
      ))}
    </div>,
    document.body,
  )
}
