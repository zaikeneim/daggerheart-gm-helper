import { useState } from 'react'
import { uid, useStore } from '../../store/useStore.ts'
import { runRitualAction } from '../../store/ritualActions.ts'
import { spellcastChoices } from '../../rules/classAccess.ts'
import { TRAITS } from '../../rules/constants.ts'
import { emptyRituals, RITUAL_DOMAINS, RITUAL_ORIGINS, RITUAL_POWERS, RITUAL_TRADITIONS, ritualDomainLabel, ritualDomains, ritualTraitChoices, saveKnownRitual, type KnownRitual, type RitualDomain, type RitualOrigin, type RitualPower } from '../../rules/rituals.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

/** Annota un rituale conosciuto: nome, Dominio, Potenza, intento, tratto, catalizzatore noto e provenienza */
export function RitualKnowledgeEditor({ pcId, knownId, onClose }: { pcId: string; knownId?: string; onClose: () => void }) {
  const pc = useStore((s) => s.pcs.find((entry) => entry.id === pcId))
  const all = useStore((s) => s.campaign.domainRituals?.known ?? [])
  const saved = all.find((entry) => entry.id === knownId)
  const own = pc ? ritualDomains(pc) : []
  const [draft, setDraft] = useState<KnownRitual>(() => {
    const domain = saved?.domain ?? own[0] ?? 'Arcana'
    return saved ? { ...saved } : { id: uid('known-ritual'), pcId, name: '', domain, power: 'minor', intent: '', trait: pc ? ritualTraitChoices(pc, domain)[0] : 'instinct', catalyst: '', origin: all.some((k) => k.pcId === pcId) ? 'discovery' : 'creation' }
  })
  const [problem, setProblem] = useState('')
  if (!pc) return <Modal title={t('Rituale conosciuto')} onClose={onClose}><p role="alert">{t('Questo PG non è più nella campagna.')}</p></Modal>

  const traits = ritualTraitChoices(pc, draft.domain)
  const spell = spellcastChoices(pc).length > 0
  const tradition = RITUAL_TRADITIONS[draft.domain]
  const others = RITUAL_DOMAINS.filter((d) => !own.includes(d))
  const patch = (next: Partial<KnownRitual>) => setDraft((current) => {
    const merged = { ...current, ...next }
    const choices = ritualTraitChoices(pc, merged.domain)
    // alla creazione si conosce un rituale Minore o Medio
    const power = merged.origin === 'creation' && !['minor', 'medium'].includes(merged.power) ? 'medium' : merged.power
    return { ...merged, power, trait: choices.includes(merged.trait) ? merged.trait : choices[0] }
  })
  return <Modal title={`${saved ? t('Modifica rituale') : t('Rituale conosciuto')} · ${pc.name}`} onClose={onClose} wide>
    <form className="stack" onSubmit={(e) => {
      e.preventDefault()
      const issue = runRitualAction((s) => {
        const result = saveKnownRitual(s.campaign.domainRituals ?? emptyRituals(), s.pcs, draft)
        return { ...result, note: result.state ? saved ? t('{name}: rituale conosciuto «{trim}» aggiornato.', { name: pc.name, trim: draft.name.trim() }) : t('{name}: rituale conosciuto «{trim}» annotato.', { name: pc.name, trim: draft.name.trim() }) : undefined }
      })
      if (issue) setProblem(issue)
      else onClose()
    }}>
      <label className="field">{t('Nome del rituale')}<input value={draft.name} required onChange={(e) => patch({ name: e.target.value })} /></label>
      <div className="grid cols-2">
        <label className="field"><span>{t('Dominio')}</span><select value={draft.domain} onChange={(e) => patch({ domain: e.target.value as RitualDomain })}>
          <optgroup label={t('Domini di {name}', { name: pc.name })}>{own.map((d) => <option key={d} value={d}>{ritualDomainLabel(d)}</option>)}</optgroup>
          {others.length > 0 && <optgroup label={t('Altri Domini · solo studio')}>{others.map((d) => <option key={d} value={d}>{ritualDomainLabel(d)}</option>)}</optgroup>}
        </select></label>
        <label className="field"><span>{t('Potenza')}</span><select value={draft.power} onChange={(e) => patch({ power: e.target.value as RitualPower })}>{(Object.keys(RITUAL_POWERS) as RitualPower[]).map((key) => <option key={key} value={key} disabled={draft.origin === 'creation' && !['minor', 'medium'].includes(key)}>{t('{name} · Peso base {weight} · Difficoltà {difficulty}', { name: RITUAL_POWERS[key].name, weight: RITUAL_POWERS[key].weight, difficulty: RITUAL_POWERS[key].difficulty })}</option>)}</select></label>
        <label className="field"><span>{t('Provenienza')}</span><select value={draft.origin} onChange={(e) => patch({ origin: e.target.value as RitualOrigin })}>{(Object.keys(RITUAL_ORIGINS) as RitualOrigin[]).map((key) => <option key={key} value={key}>{RITUAL_ORIGINS[key]}</option>)}</select></label>
        <label className="field"><span>{t('Tratto del Tiro Rituale')}</span><select value={draft.trait} onChange={(e) => patch({ trait: e.target.value as KnownRitual['trait'] })}>{TRAITS.filter((item) => traits.includes(item.key)).map((item) => <option key={item.key} value={item.key}>{item.name} ({pc.traits[item.key] >= 0 ? '+' : ''}{pc.traits[item.key]})</option>)}</select></label>
      </div>
      <p className="callout"><b>{tradition.name}</b>: {t('{scope}. Confine: {boundary}', { scope: tradition.scope, boundary: tradition.boundary })}.</p>
      {!own.includes(draft.domain) && <p className="callout warn">{t('{name} non ha questo Dominio: può studiare il rituale come curiosità della storia, ma non celebrarlo né fare da co-celebrante finché non lo ottiene (per esempio con la multiclasse).', { name: pc.name })}</p>}
      <small>{spell ? t('Chi ha un Tratto da Incantatore lo usa sempre: il Tiro Rituale è anche un Tiro Incantesimo.') : t('Senza Tratto da Incantatore si sceglie una volta un tratto della tradizione{domain}.', { domain: draft.domain === 'Dread' ? t(' (per il Terrore va concordato al tavolo)') : '' })}</small>
      <label className="field">{t('Intento del rituale')}<textarea rows={3} required value={draft.intent} onChange={(e) => patch({ intent: e.target.value })} placeholder={t('Che cosa cambia nel mondo? Al momento si scelgono area e bersagli, l’intento resta questo.')} /></label>
      <label className="field">{t('Catalizzatore noto (facoltativo)')}<input value={draft.catalyst} onChange={(e) => patch({ catalyst: e.target.value })} placeholder={t('Un ingrediente raro e specifico, trovato nella storia')} /></label>
      {draft.origin === 'discovery' && <small>{t('Per farlo proprio serve la mossa di riposo lungo «Lavorare a un Progetto» con un Conto da {study}; il GM può ridurlo con un insegnante presente.', { study: RITUAL_POWERS[draft.power].study })}</small>}
      {draft.origin === 'insight' && <small>{t('Ai livelli 2, 5 e 8 il PG può imparare un rituale dei propri Domini spiegando nella finzione da dove arriva.')}</small>}
      {problem && <p role="alert" className="callout fear">{problem}</p>}
      <div className="row"><button type="submit" className="primary">{t('Salva rituale')}</button><button type="button" className="ghost" onClick={onClose}>{t('Annulla')}</button></div>
    </form>
  </Modal>
}
