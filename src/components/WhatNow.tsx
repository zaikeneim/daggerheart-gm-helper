import { useState } from 'react'
import { COMPLICATION_CONTEXTS, COMPLICATIONS, GM_MOVES, OUTCOME_GUIDE, type ComplicationContext, type GmMove } from '../data/narrative.ts'
import { type RollOutcome } from '../rules/constants.ts'
import { useStore } from '../store/useStore.ts'
import { pick } from '../utils.ts'
import { Icon } from './ui/Icon.tsx'
import { outcomeLabel, outcomeShort } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

const OUTCOMES: RollOutcome[] = ['crit', 'successHope', 'successFear', 'failHope', 'failFear']

/** "Cosa succede ora?": dato l'esito di un tiro suggerisce mosse del GM e complicazioni. */
const CONTEXT_LABEL: Record<ComplicationContext, string> = { combattimento: t('combattimento'), sociale: t('sociale'), esplorazione: t('esplorazione'), viaggio: t('viaggio'), furtività: t('furtività'), magia: t('magia') }

export function WhatNow() {
  const pcs = useStore((s) => s.pcs)
  const [outcome, setOutcome] = useState<RollOutcome | null>(null)
  const [context, setContext] = useState<ComplicationContext>('combattimento')
  const [moves, setMoves] = useState<{ move: GmMove; example: string }[]>([])
  const [complication, setComplication] = useState('')
  const [hook, setHook] = useState('')

  function generate(o: RollOutcome, ctx = context) {
    setOutcome(o)
    const weights = OUTCOME_GUIDE[o].weights
    const pool = GM_MOVES.filter((m) => weights.includes(m.weight))
    const chosen: GmMove[] = []
    while (chosen.length < Math.min(2, pool.length)) {
      const m = pick(pool)
      if (!chosen.includes(m)) chosen.push(m)
    }
    setMoves(chosen.map((move) => ({ move, example: pick(move.examples) })))
    setComplication(o === 'crit' || o === 'successHope' ? '' : pick(COMPLICATIONS[ctx]))
    const withHooks = pcs.filter((p) => p.hooks.trim())
    if ((o === 'failFear' || o === 'successFear') && withHooks.length > 0) {
      const pc = pick(withHooks)
      const lines = pc.hooks.split('\n').filter((l) => l.trim())
      setHook(`${pc.name}: ${pick(lines)}`)
    } else setHook('')
  }

  return (
    <div className="stack">
      <div className="row tight">
        {OUTCOMES.map((o) => (
          <button key={o} className={`small ${outcome === o ? 'active' : ''} ${o.includes('Fear') ? 'fear' : o === 'crit' || o === 'successHope' ? 'hope' : ''}`} onClick={() => generate(o)}>
            {outcomeLabel(o)}
          </button>
        ))}
      </div>
      <div className="row tight">
        <small className="muted">{t('Contesto:')}</small>
        <select
          value={context}
          aria-label={t('Contesto')}
          onChange={(e) => {
            const ctx = e.target.value as ComplicationContext
            setContext(ctx)
            if (outcome) generate(outcome, ctx)
          }}
        >
          {COMPLICATION_CONTEXTS.map((c) => (
            <option key={c} value={c}>
              {CONTEXT_LABEL[c]}
            </option>
          ))}
        </select>
        {outcome && (
          <button className="small ghost" onClick={() => generate(outcome)}>
            <Icon name="dice" />{' '}{t('altre idee')}
          </button>
        )}
      </div>
      {outcome && (
        <div className="stack tight">
          <div className={`callout ${outcome.includes('Fear') ? 'fear' : ''}`}>
            <b>{outcomeShort(outcome)}</b> <i>«{OUTCOME_GUIDE[outcome].say}»</i>
            <br />
            <small>{OUTCOME_GUIDE[outcome].do}</small>
          </div>
          {moves.map(({ move, example }) => (
            <div key={move.name} className="feature Action">
              <span className="fname">{move.name}</span> <small className="muted">— {move.hint}</small>
              <p className="muted">{t('Es.: {example}', { example })}</p>
            </div>
          ))}
          {complication && (
            <p>
              <b>{t('Complicazione:')}</b> {complication}
            </p>
          )}
          {hook && (
            <p>
              <b>{t('Dal passato di un PG:')}</b> {hook}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
