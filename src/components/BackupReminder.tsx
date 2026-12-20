import { useState } from 'react'
import { backupReminderDue, BACKUP_REMINDER_DAYS, lastBackupLabel } from '../storage/backupReminder.ts'
import { downloadFullBackup } from '../store/backupActions.ts'
import { useStore } from '../store/useStore.ts'
import { notify } from './ui/dialogStore.ts'
import { t } from '../i18n/i18n.ts'

/** I dati restano solo nel browser: ogni tanto l'app ricorda di esportarne una copia */
export function BackupReminder() {
  const hasData = useStore((s) => s.pcs.length > 0 || (s.campaign.history?.length ?? 0) > 0)
  const lastBackupAt = useStore((s) => s.lastBackupAt)
  const snoozedUntil = useStore((s) => s.backupReminderSnoozedUntil)
  const snooze = useStore((s) => s.snoozeBackupReminder)
  const [now] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  if (!backupReminderDue({ lastBackupAt, snoozedUntil, hasData, now })) return null

  async function exportNow() {
    setBusy(true)
    try {
      const files = await downloadFullBackup()
      notify(t('Backup completo esportato ({files} file). Conservalo fuori dal browser.', { files }), { kind: 'success' })
    } catch (e) {
      notify(t('Backup non esportato: {e}', { e: e instanceof Error ? e.message : String(e) }), { kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="callout warn row between" role="status">
      <span>
        <b>{t('Ultimo backup: {lastBackupLabel}', { lastBackupLabel: lastBackupLabel(lastBackupAt, now) })}.</b>{' '}{t('I dati restano solo in questo browser: esporta una copia almeno ogni {BACKUP_REMINDER_DAYS} giorni.', { BACKUP_REMINDER_DAYS })}
      </span>
      <span className="row tight">
        <button className="small primary" disabled={busy} onClick={() => void exportNow()}>
          {t('Esporta backup completo')}
        </button>
        <button className="small ghost" onClick={() => snooze(3)}>
          {t('Più tardi')}
        </button>
      </span>
    </div>
  )
}
