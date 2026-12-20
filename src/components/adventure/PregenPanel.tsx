import { TRAITS } from '../../rules/constants.ts'
import type { PregenMode } from '../../rules/pregen.ts'
import { useStore } from '../../store/useStore.ts'
import type { AdventurePregen } from '../../types.ts'
import { classInfo } from '../../rules/classes.ts'
import { t } from '../../i18n/i18n.ts'
import { ancestryLabel, classLabel, communityLabel, subclassLabel, traitLabel } from '../../i18n/labels.ts'

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

/** Riga di sintesi di un pregenerato: classe, ascendenza, comunità, tratti, armi e carte */
export function PregenSummary({ p }: { p: AdventurePregen }) {
  const cls = p.classId ? classLabel(p.classId, classInfo(p.classId).name) : t('classe non riconosciuta')
  const traits = TRAITS.filter((traitDef) => p.traits[traitDef.key] !== undefined)
    .map((traitDef) => `${traitLabel(traitDef.key).slice(0, 3)} ${signed(p.traits[traitDef.key]!)}`)
    .join(' · ')
  const domainCards = p.cards.filter((c) => c.kind === 'domain')
  return (
    <div className="stack tight">
      <div className="row tight">
        <b>{p.name}</b>
        <span className="muted">
          {cls}
          {p.subclass ? t(' ({subclass})', { subclass: subclassLabel(p.subclass) }) : ''}
          {p.ancestry ? t(' · {ancestry}', { ancestry: ancestryLabel(p.ancestry) }) : ''}
          {p.community ? t(' · {community}', { community: communityLabel(p.community) }) : ''}
          {p.level > 1 ? t(' · livello {level}', { level: p.level }) : ''}
        </span>
        {!p.classId && <span className="tag warn">{t('da controllare')}</span>}
      </div>
      <small className="muted">
        {traits}
        {p.evasion !== null ? t(' · Evasione {evasion}', { evasion: p.evasion }) : ''}
        {p.thresholds ? t(' · Soglie {major}/{severe}', { major: p.thresholds.major, severe: p.thresholds.severe }) : ''}
      </small>
      {(p.weapons.length > 0 || p.armor || domainCards.length > 0) && (
        <small className="muted">
          {[...p.weapons.map((w) => w.name), p.armor?.name, ...domainCards.map((c) => c.name)].filter(Boolean).join(' · ')}
        </small>
      )}
    </div>
  )
}

/** Scelta di come rappresentare carte e oggetti dei pregenerati */
export function PregenModePicker({ mode, onChange }: { mode: PregenMode; onChange: (m: PregenMode) => void }) {
  const cards = useStore((s) => s.domainCards.length)
  const weapons = useStore((s) => s.weapons.length)
  return (
    <div className="stack tight">
      <label>
        <input type="radio" name="pregen-mode" checked={mode === 'manual'} onChange={() => onChange('manual')} /> <b>{t('Carte e oggetti del manuale')}</b>
        <small className="muted">
          {' '}
          {t('— carte dominio, armi e armature dal compendio importato, con testo e regole ufficiali; ciò che non si trova viene preso dal documento.')}
          {cards + weapons === 0 && t(' Il compendio è vuoto: importa prima il manuale (Dati → Importa il compendio).')}
        </small>
      </label>
      <label>
        <input type="radio" name="pregen-mode" checked={mode === 'document'} onChange={() => onChange('document')} /> <b>{t('Solo scheda e regole del documento')}</b>
        <small className="muted">{' '}{t('— carte, armi e armature come scritte nell’avventura, senza bisogno del manuale.')}</small>
      </label>
    </div>
  )
}
