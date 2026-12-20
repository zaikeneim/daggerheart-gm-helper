import { useState } from 'react'
import type { LogEntry } from '../../types.ts'
import { resolveDreadTrauma, dreadTraumaUseProblem } from '../../rules/dreadTrauma.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { LOG_LIMIT } from '../../store/core.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { notifyUndoable } from '../ui/undoActions.ts'
import { t } from '../../i18n/i18n.ts'

export default function SharedTraumaDialog({ actorId, cardId, onClose }: { actorId: string; cardId: string; onClose: () => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign)
  const party = pcsInPlay(pcs, campaign), owner = pcs.find((p) => p.id === actorId)
  const [stamp] = useState(rollCommandStamp)
  const [donorId, setDonorId] = useState(''), [recipientId, setRecipientId] = useState('')
  const [hp, setHp] = useState<number | ''>(1)
  const [donorConfirmed, setDonorConfirmed] = useState(false), [recipientConfirmed, setRecipientConfirmed] = useState(false)
  const [problem, setProblem] = useState(''), [report, setReport] = useState<NonNullable<ReturnType<typeof resolveDreadTrauma>['report']> | null>(null)
  const donor = party.find((p) => p.id === donorId), recipient = party.find((p) => p.id === recipientId)
  const validTracks = !!donor && !!recipient && [donor.hpMax, donor.hpMarked, recipient.hpMax, recipient.hpMarked].every(Number.isSafeInteger) && donor.hpMax > 0 && recipient.hpMax > 0 && donor.hpMarked >= 0 && donor.hpMarked < donor.hpMax && recipient.hpMarked > 0 && recipient.hpMarked <= recipient.hpMax
  const maximum = validTracks ? Math.min(donor.hpMax - donor.hpMarked, recipient.hpMarked) : 0
  const ready = !!owner && !dreadTraumaUseProblem(owner) && !!donor && !!recipient && !donor.dead && !recipient.dead && donorId !== recipientId && hp !== '' && Number.isSafeInteger(hp) && hp > 0 && hp <= maximum && donorConfirmed && recipientConfirmed
  const resetConsent = () => { setDonorConfirmed(false); setRecipientConfirmed(false); setProblem('') }
  return <Modal title={t('Trauma Condiviso · trasferimento tra PG')} onClose={onClose}>
    {report ? <div className="stack">
      <p role="status">{report.donorLabel}: {t('{hp} PF subiti; {recipientLabel}: {hp2} PF recuperati. Utilizzo per riposo consumato.', { hp: report.hp, recipientLabel: report.recipientLabel, hp2: report.hp })}</p>
      {report.lastHp && <p>{t('Il donatore ha segnato l’ultimo PF. Risolvi la mossa di morte e gli eventuali privilegi disponibili dalla sua scheda.')}</p>}
      <p>{t('Puoi ripristinare entrambi i PG e l’utilizzo con Undo. Il diario conserva il trasferimento e la nota di annullamento.')}</p>
      <button onClick={onClose}>{t('Chiudi')}</button>
    </div> : <div className="stack">
      <p>{t('Una volta per riposo, due creature distinte e consenzienti in Mischia all’incantatore trasferiscono lo stesso numero di PF: una li subisce, l’altra li recupera. Nessun tiro o costo di Speranza/Stress.')}</p>
      <small>{t('Questo comando gestisce i PG del gruppo, fuori dalle mosse di riposo. NPC e avversari restano assistiti al tavolo. Il GM conferma consenso e distanza per ciascuno.')}</small>
      <label className="field">{t('Donatore di Trauma Condiviso')}<select aria-label={t('Donatore di Trauma Condiviso')} value={donorId} onChange={(e) => { setDonorId(e.target.value); if (e.target.value === recipientId) setRecipientId(''); resetConsent() }}><option value="">{t('Scegli…')}</option>{party.map((p) => <option key={p.id} value={p.id} disabled={p.dead}>{p.name}</option>)}</select></label>
      <label className="field">{t('Destinatario di Trauma Condiviso')}<select aria-label={t('Destinatario di Trauma Condiviso')} value={recipientId} onChange={(e) => { setRecipientId(e.target.value); resetConsent() }}><option value="">{t('Scegli…')}</option>{party.map((p) => <option key={p.id} value={p.id} disabled={p.dead || p.id === donorId}>{p.name}</option>)}</select></label>
      <label className="field">{t('PF da trasferire')}<input aria-label={t('PF da trasferire')} type="number" min={1} max={maximum || undefined} step={1} value={hp} onChange={(e) => { setHp(e.target.value === '' ? '' : Number(e.target.value)); resetConsent() }} /></label>
      {validTracks && <small>{t('Il donatore ha {n} PF liberi; il destinatario ha {hpMarked} PF da curare. Trasferimento massimo: {maximum}', { n: donor.hpMax - donor.hpMarked, hpMarked: recipient.hpMarked, maximum })}.</small>}
      {validTracks && hp !== '' && Number.isSafeInteger(hp) && hp > 0 && hp <= maximum && <p>{t('Dopo il trasferimento: {name} {n}/{hpMax} PF segnati; {name2} {n2}/{hpMax2} PF segnati.', { name: donor.name, n: donor.hpMarked + hp, hpMax: donor.hpMax, name2: recipient.name, n2: recipient.hpMarked - hp, hpMax2: recipient.hpMax })}{donor.hpMarked + hp === donor.hpMax ? t(' Il donatore segnerà l’ultimo PF: risolvi poi la sua mossa di morte.') : ''}</p>}
      <label><input type="checkbox" checked={donorConfirmed} onChange={(e) => setDonorConfirmed(e.target.checked)} />{t('Confermo che il donatore sia consenziente e in Mischia')}</label>
      <label><input type="checkbox" checked={recipientConfirmed} onChange={(e) => setRecipientConfirmed(e.target.checked)} />{t('Confermo che il destinatario sia consenziente e in Mischia')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!ready} onClick={() => {
        if (report) return
        const changed = rollCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const fresh = useStore.getState()
        const out = resolveDreadTrauma(fresh.pcs, pcsInPlay(fresh.pcs, fresh.campaign), { actorId, cardId, donorId, recipientId, hp: hp === '' ? 0 : hp, confirmed: donorConfirmed && recipientConfirmed }, () => uid('last-hp'))
        if (!out.pcs || !out.report || !out.note) return setProblem(out.problem ?? t('Trauma Condiviso non disponibile.'))
        const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'damage', text: out.note }
        useStore.setState({ pcs: out.pcs, log: [entry, ...fresh.log].slice(0, LOG_LIMIT) })
        setReport(out.report); notifyUndoable(out.note)
      }}>{t('Trasferisci PF e consuma l’utilizzo')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
