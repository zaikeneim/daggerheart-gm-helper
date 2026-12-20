import { describe, expect, it } from 'vitest'
import { backupReminderDue, lastBackupLabel } from './backupReminder.ts'

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 8, 30, 12)

describe('promemoria del backup', () => {
  it('non disturba senza dati da perdere', () => {
    expect(backupReminderDue({ lastBackupAt: null, snoozedUntil: null, hasData: false, now })).toBe(false)
  })

  it('compare se non c’è mai stato un backup o se è più vecchio di 14 giorni', () => {
    expect(backupReminderDue({ lastBackupAt: null, snoozedUntil: null, hasData: true, now })).toBe(true)
    expect(backupReminderDue({ lastBackupAt: now - 15 * DAY, snoozedUntil: null, hasData: true, now })).toBe(true)
    expect(backupReminderDue({ lastBackupAt: now - 3 * DAY, snoozedUntil: null, hasData: true, now })).toBe(false)
  })

  it('«Più tardi» lo rimanda', () => {
    expect(backupReminderDue({ lastBackupAt: null, snoozedUntil: now + DAY, hasData: true, now })).toBe(false)
    expect(backupReminderDue({ lastBackupAt: null, snoozedUntil: now - 1, hasData: true, now })).toBe(true)
  })

  it('dice quando è stato fatto l’ultimo', () => {
    expect(lastBackupLabel(null, now)).toBe('mai')
    expect(lastBackupLabel(now - 2 * 60 * 60 * 1000, now)).toBe('oggi')
    expect(lastBackupLabel(now - DAY, now)).toBe('ieri')
    expect(lastBackupLabel(now - 12 * DAY, now)).toBe('12 giorni fa')
  })
})
