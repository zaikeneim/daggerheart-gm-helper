import { t } from '../i18n/i18n.ts'
const DAY = 24 * 60 * 60 * 1000

/** Dopo quanti giorni senza backup l'app lo ricorda */
export const BACKUP_REMINDER_DAYS = 14

export interface BackupReminderInput {
  lastBackupAt: number | null
  snoozedUntil: number | null
  /** C'è qualcosa da perdere: personaggi o storico della campagna */
  hasData: boolean
  now: number
}

export function backupReminderDue({ lastBackupAt, snoozedUntil, hasData, now }: BackupReminderInput): boolean {
  if (!hasData) return false
  if (snoozedUntil !== null && now < snoozedUntil) return false
  return lastBackupAt === null || now - lastBackupAt > BACKUP_REMINDER_DAYS * DAY
}

/** «mai», «oggi», «ieri», «12 giorni fa» */
export function lastBackupLabel(lastBackupAt: number | null, now: number): string {
  if (lastBackupAt === null) return t('mai')
  const days = Math.floor((now - lastBackupAt) / DAY)
  return days <= 0 ? t('oggi') : days === 1 ? t('ieri') : t('{days} giorni fa', { days })
}
