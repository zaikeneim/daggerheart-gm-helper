import { appLang, t } from '../i18n/i18n.ts'
import { confirmDialog } from './ui/dialogStore.ts'

export type FileLang = 'it' | 'en'

export const langName = (lang: FileLang): string => (lang === 'it' ? t('italiano') : t('inglese'))

/**
 * Controllo unico della lingua di un file importato (manuale, supplementi, carte stampabili, avventure, diari,
 * homebrew, domande del nemico): se è diversa da quella dell'app, una finestra dice che cosa resterà nella lingua del
 * file e chiede se proseguire. Se la lingua non si riconosce non si chiede nulla.
 */
export async function confirmFileLang(lang: FileLang | null | undefined, { pdf = false, keeps }: { pdf?: boolean; keeps: string }): Promise<boolean> {
  if (!lang || lang === appLang()) return true
  return confirmDialog({
    title: pdf ? t('Il PDF è in {lang}', { lang: langName(lang) }) : t('Il file è in {lang}', { lang: langName(lang) }),
    message: t('L’app è in {app}: {keeps} Proseguire con l’import?', { app: langName(appLang()), keeps }),
    confirmLabel: t('Prosegui'),
  })
}
