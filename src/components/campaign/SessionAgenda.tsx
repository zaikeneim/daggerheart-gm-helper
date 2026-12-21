import { useState } from 'react'
import { agendaDate, agendaStamp, saveNextSessionDate } from '../../store/sessionAgenda.ts'
import { useSaveStatus } from '../../store/safeStorage.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { Icon } from '../ui/Icon.tsx'
import { notify } from '../ui/dialogStore.ts'
import { appLocale, t } from '../../i18n/i18n.ts'

const dayLabel = new Intl.DateTimeFormat(appLocale(), { dateStyle: 'long', timeZone: 'UTC' })

export function SessionAgenda() {
  const scheduled = useStore((state) => state.campaign.nextSessionDate)
  const next = useStore((state) => state.session + 1)
  const date = agendaDate(scheduled)
  const [editing, setEditing] = useState<{ expected: string; session: number } | null>(null)
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState('')

  function open() {
    setEditing({ expected: agendaStamp(), session: next })
    setDraft(date ? scheduled ?? '' : '')
    setProblem('')
  }

  function save(value: string | null) {
    if (!editing) return
    const changed = saveNextSessionDate(editing.expected, value)
    if (changed) {
      setProblem(changed)
      return
    }
    setEditing(null)
    if (useSaveStatus.getState().failed) {
      notify(t('Modifica applicata in memoria. Il salvataggio nel browser è incompleto.'), { kind: 'warning' })
      return
    }
    notify(value ? t('Data del prossimo incontro salvata.') : t('Data del prossimo incontro rimossa.'), { kind: 'success' })
  }

  return (
    <section className="panel stack tight" aria-labelledby="titolo-prossima-sessione">
      <div className="row between">
        <h3 id="titolo-prossima-sessione"><Icon name="session-session" />{' '}{t('Prossima sessione')}</h3>
        <button type="button" className="small" onClick={open}>{date ? t('Modifica data') : t('Pianifica data')}</button>
      </div>
      <small className="muted">{t('Sessione {next}', { next })} · {date ? <time dateTime={scheduled}>{dayLabel.format(date)}</time> : t('Data da definire')}</small>
      {editing && (
        <Modal title={t('Data della sessione {session}', { session: editing.session })} onClose={() => setEditing(null)}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); save(draft) }}>
            <label className="field">{t('Data dell’incontro')}
              <input type="date" min="0001-01-01" max="9999-12-31" required value={draft} onChange={(event) => setDraft(event.target.value)} />
            </label>
            {problem && <p className="callout danger" role="alert">{problem}</p>}
            <div className="row between">
              {date && <button type="button" className="ghost" onClick={() => save(null)}>{t('Rimuovi data')}</button>}
              <button type="submit" className="primary right" disabled={!draft}>{t('Salva data')}</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
