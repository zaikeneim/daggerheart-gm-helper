import { useState } from 'react'
import { TRAITS, tierOfLevel } from '../../rules/constants.ts'
import { ADVANCEMENT_OPTIONS, applyLevelUp, clearsMarks, DOMAIN_CARD_CAP, isMilestone, levelUpProblems, OPTION_BY_ID, pickCost, remaining, tiersFor, type LevelUpChoices, type Pick } from '../../rules/leveling.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { PC, TraitKey } from '../../types.ts'
import { signed } from '../../utils.ts'
import { Modal } from '../common.tsx'
import { isBeastbound } from '../../rules/companion.ts'
import { MulticlassFields } from './MulticlassPanel.tsx'
import { cardsForChoice, levelCardSlots } from '../../rules/levelCards.ts'
import { t } from '../../i18n/i18n.ts'
import { traitLabel } from '../../i18n/labels.ts'

const TIER_LABEL: Record<2 | 3 | 4, string> = { 2: t('Rango 2 (livelli 2–4)'), 3: t('Rango 3 (livelli 5–7)'), 4: t('Rango 4 (livelli 8–10)') }

export function LevelUpModal({ pc, onClose, onPlan }: { pc: PC; onClose: () => void; onPlan?: (picks: Pick[], choices: LevelUpChoices) => string | null }) {
  const library = useStore((s) => s.domainCards)
  const [confirmProblem, setConfirmProblem] = useState('')
  const { updatePc, addLog } = useStore.getState()
  const level = pc.level + 1
  const taken = pc.advancements ?? []
  const [picks, setPicks] = useState<Pick[]>([])
  const [form, setForm] = useState<Omit<LevelUpChoices, 'traits'>>({ newExperience: '', experiences: [], cards: { ids: [], defer: library.length === 0 } })
  // due slot fissi per ogni aumento: il secondo tratto non deve "scivolare" nel primo
  const [traitSlots, setTraitSlots] = useState<(TraitKey | '')[][]>([
    ['', ''],
    ['', ''],
  ])
  const choices: LevelUpChoices = { ...form, traits: traitSlots.map((pair) => pair.filter((traitDef): traitDef is TraitKey => traitDef !== '')) }
  const setChoices = (next: LevelUpChoices) => setForm({ newExperience: next.newExperience, newCompanionExperience: next.newCompanionExperience, experiences: next.experiences, multiclass: next.multiclass, cards: next.cards })
  const milestone = isMilestone(level)
  const marked = new Set(clearsMarks(level) ? [] : (pc.markedTraits ?? []))
  const cost = pickCost(picks)
  const problems = levelUpProblems(pc, picks, choices, library)
  const cardSlots = levelCardSlots(pc, picks, choices)
  const traitPicks = picks.filter((p) => p.id === 'traits').length
  // durante la scelta, le Esperienze includono quella nuova della tappa
  const experiences = milestone ? [...pc.experiences, { name: choices.newExperience || t('nuova Esperienza'), bonus: 2 }] : pc.experiences

  function toggle(p: Pick) {
    const i = picks.findIndex((x) => x.tier === p.tier && x.id === p.id)
    const next = i >= 0 ? picks.filter((_, j) => j !== i) : [...picks, p]
    setPicks(next)
    if (form.cards) setForm({ ...form, cards: { ...form.cards, ids: form.cards.ids.slice(0, levelCardSlots(pc, next, choices).length) } })
  }

  function setTrait(pair: number, slot: number, traitDef: TraitKey | '') {
    setTraitSlots(traitSlots.map((p, i) => (i === pair ? p.map((x, j) => (j === slot ? traitDef : x)) : p)))
  }

  function confirm() {
    const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
    if (!fresh || fresh.level !== pc.level) return setConfirmProblem(t('Il livello è cambiato: chiudi e riapri l’avanzamento.'))
    const changedProblems = levelUpProblems(fresh, picks, choices, useStore.getState().domainCards)
    if (changedProblems.length) return setConfirmProblem(changedProblems.join(' '))
    if (onPlan) {
      const problem = onPlan(picks, choices)
      if (problem) return setConfirmProblem(problem)
      onClose()
      return
    }
    const { patch, reminders } = applyLevelUp(fresh, picks, choices, useStore.getState().domainCards, () => uid('pcc'))
    // Ranger Ferale: anche il compagno sale di livello (e alle tappe guadagna un'Esperienza)
    if (isBeastbound(pc)) {
      reminders.push(t('compagno: scegli un’opzione di addestramento'))
    }
    updatePc(pc.id, patch)
    const chosen = picks.map((p) => OPTION_BY_ID[p.id].label.replace(/ \(.*\)$/, '')).join(' e ')
    addLog('note', t('{name} sale al livello {level} (rango {tierOfLevel}): {chosen}. Soglie +1. Da fare: {v}.', { name: pc.name, level, tierOfLevel: tierOfLevel(level), chosen, v: reminders.join('; ') }))
    onClose()
  }

  const usedTraits = choices.traits.slice(0, traitPicks).flat()

  return (
    <Modal title={t('{name}: livello {level} → {level2}', { name: pc.name, level: pc.level, level2: level })} onClose={onClose} wide dirty={picks.length > 0 || form.newExperience.trim() !== ''}>
      <div className="stack">
        {onPlan && <p className="callout">{t('Queste scelte restano una bozza. La nuova Eco e tutti gli avanzamenti saranno applicati insieme dopo la conferma del gruppo.')}</p>}
        {milestone && (
          <div className="callout stack tight">
            <b>{t('Tappa del cammino')}</b>
            <span>{t('Competenza +1 (da {proficiency} a {n}) e una nuova Esperienza a +2.', { proficiency: pc.proficiency, n: pc.proficiency + 1 })}</span>
            {clearsMarks(level) && <span>{t('I tratti marcati si liberano: si possono aumentare di nuovo.')}</span>}
            <label className="field">
              <span>{t('Nuova Esperienza')}</span>
              <input value={choices.newExperience} placeholder={t('Es. Cartografa di rovine')} onChange={(e) => setChoices({ ...choices, newExperience: e.target.value })} />
            </label>
            {isBeastbound(pc) && pc.companion && <label className="field"><span>{t('Nuova Esperienza del compagno (+2)')}</span><input value={choices.newCompanionExperience ?? ''} placeholder={t('Puoi nominarla anche dopo, nella scheda del compagno')} onChange={(e) => setChoices({ ...choices, newCompanionExperience: e.target.value })} /></label>}
          </div>
        )}

        <div className="row between">
          <h4>{t('Scegli due avanzamenti')}</h4>
          <span className={`tag ${cost === 2 ? 'ok' : 'warn'}`}>{cost}/2</span>
        </div>
        {tiersFor(level).map((tier) => (
          <fieldset key={tier} className="stack tight" style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '0.5rem 0.75rem' }}>
            <legend>
              {TIER_LABEL[tier]}
              {tier < tierOfLevel(level) ? t(' — rango precedente') : ''}
            </legend>
            {ADVANCEMENT_OPTIONS.filter((o) => o.boxes[tier]).map((o) => {
              const selected = picks.some((p) => p.tier === tier && p.id === o.id)
              const left = remaining(taken, picks.filter((p) => !(p.tier === tier && p.id === o.id)), tier, o.id)
              const total = o.boxes[tier] ?? 0
              const atLimit = (o.id === 'hp' && pc.hpMax + picks.filter((p) => p.id === 'hp').length >= 12) || (o.id === 'stress' && pc.stressMax + picks.filter((p) => p.id === 'stress').length >= 12)
              const disabled = !selected && (atLimit || left <= 0 || cost + (o.double ? 2 : 1) > 2 || (o.id === 'traits' && traitPicks >= 2))
              return (
                <label key={o.id} className="row between" style={{ opacity: disabled ? 0.55 : 1 }}>
                  <span>
                    <input type="checkbox" checked={selected} disabled={disabled} onChange={() => toggle({ tier, id: o.id })} /> {o.label}
                    {o.id === 'domainCard' && <small className="muted">{' '}{t('(livello ≤ {min}', { min: Math.min(level, DOMAIN_CARD_CAP[tier]) })})</small>}
                  </span>
                  <small className="muted" title={t('Caselle libere in questa sezione')}>
                    {t('{max} libere su {total}', { max: Math.max(0, left), total })}
                  </small>
                </label>
              )
            })}
          </fieldset>
        ))}

        {Array.from({ length: traitPicks }, (_, pair) => (
          <div key={pair} className="row tight">
            <b>{t('Tratti')}{' '}{traitPicks > 1 ? pair + 1 : ''}:</b>
            {[0, 1].map((slot) => (
              <select key={slot} value={traitSlots[pair][slot]} onChange={(e) => setTrait(pair, slot, e.target.value as TraitKey | '')} aria-label={t('Tratto {n}', { n: slot + 1 })}>
                <option value="">—</option>
                {TRAITS.map((traitDef) => {
                  const own = traitSlots[pair][slot] === traitDef.key
                  const off = marked.has(traitDef.key) || (!own && usedTraits.includes(traitDef.key))
                  return (
                    <option key={traitDef.key} value={traitDef.key} disabled={off}>
                      {traitLabel(traitDef.key)} {signed(pc.traits[traitDef.key])}
                      {marked.has(traitDef.key) ? t(' (marcato)') : ''}
                    </option>
                  )
                })}
              </select>
            ))}
          </div>
        ))}

        {picks.some((p) => p.id === 'experiences') && (
          <div className="row tight">
            <b>{t('Esperienze da migliorare:')}</b>
            {experiences.map((e, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={choices.experiences.includes(i)}
                  disabled={!choices.experiences.includes(i) && choices.experiences.length >= 2}
                  onChange={(ev) => setChoices({ ...choices, experiences: ev.target.checked ? [...choices.experiences, i] : choices.experiences.filter((x) => x !== i) })}
                />{' '}
                {e.name || t('(senza nome)')} {signed(e.bonus)}
              </label>
            ))}
          </div>
        )}

        {picks.some((p) => p.id === 'multiclass') && (
          <MulticlassFields pc={pc} value={choices.multiclass} onChange={(multiclass) => setChoices({ ...choices, multiclass })} />
        )}

        <fieldset className="stack tight"><legend>{t('Carte dominio dell’avanzamento')}</legend>
          <small>{t('Comprende carta del livello, avanzamenti extra e privilegi della Conoscenza. Le nuove carte vanno in riserva se la dotazione è piena.')}</small>
          {cardSlots.map((slot, i) => <label className="field" key={slot.id}>{t('Carta dominio {n} (livello ≤ {maxLevel}', { n: i + 1, maxLevel: slot.maxLevel })})<select aria-label={t('Carta dominio {n}', { n: i + 1 })} value={choices.cards?.ids[i] ?? ''} onChange={(e) => { const ids = [...(choices.cards?.ids ?? [])].slice(0, cardSlots.length); ids[i] = e.target.value; setChoices({ ...choices, cards: { ids, defer: choices.cards?.defer ?? false } }) }}><option value="">{t('Da scegliere…')}</option>{cardsForChoice(pc, slot, library).map((card) => <option value={card.id} key={card.id} disabled={choices.cards?.ids.some((id, j) => id === card.id && j !== i)}>{t('{name} · liv. {level}', { name: card.name, level: card.level })} · {card.domain}</option>)}</select></label>)}
          <label><input type="checkbox" checked={choices.cards?.defer ?? false} onChange={(e) => setChoices({ ...choices, cards: { ids: choices.cards?.ids ?? [], defer: e.target.checked } })} />{t('Scegli più tardi le carte mancanti (registra scelte pendenti nella scheda)')}</label>
          {!library.length && <small>{t('Il compendio non contiene carte: importa il tuo PDF o registra ora le scelte pendenti.')}</small>}
        </fieldset>
        <small className="muted">{t('Soglie +1 automatiche. Il personaggio cosa ha imparato nell’ultimo arco? Scrivetelo nelle note.')}</small>
        {confirmProblem && <p role="alert">{confirmProblem}</p>}
        {problems.length > 0 && cost > 0 && (
          <ul className="muted" style={{ margin: 0 }}>
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <div className="row">
          <button className="primary" disabled={problems.length > 0} onClick={confirm}>
            {onPlan ? t('Conserva scelte per il livello') : t('Sali al livello')} {level}
          </button>
          <button className="ghost" onClick={onClose}>
            {t('Annulla')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
