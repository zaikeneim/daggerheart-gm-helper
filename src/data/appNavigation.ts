import type { IconName } from '../components/ui/Icon.tsx'
import type { Route } from '../router.ts'
import { t } from '../i18n/i18n.ts'

export interface NavItem {
  route: Route
  label: string
  icon: IconName
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: t('Al tavolo'), items: [
    { route: { view: 'session' }, label: t('Sessione'), icon: 'session-session' },
    { route: { view: 'combat' }, label: t('Scontro'), icon: 'session-encounter' },
    { route: { view: 'countdowns' }, label: t('Conti alla rovescia'), icon: 'session-countdown' },
    { route: { view: 'atmosphere' }, label: t('Atmosfera'), icon: 'music' },
  ] },
  { label: t('Prepara'), items: [
    { route: { view: 'campaign' }, label: t('Campagna'), icon: 'session-campaign' },
    { route: { view: 'party' }, label: t('Personaggi'), icon: 'session-npc' },
    { route: { view: 'encounters' }, label: t('Prepara scontro'), icon: 'session-adversary' },
    { route: { view: 'narrative' }, label: t('Narrativa'), icon: 'narrative-timeline' },
    { route: { view: 'campaign', tab: 'storico' }, label: t('Archivio'), icon: 'archive' },
  ] },
  { label: t('Consulta'), items: [
    { route: { view: 'bestiary' }, label: t('Compendio'), icon: 'book' },
    { route: { view: 'reference' }, label: t('Regole'), icon: 'study-rules' },
  ] },
]

export const ACADEMY_NAV_ITEM: NavItem = { route: { view: 'academy' }, label: t('Academy'), icon: 'study-fundamentals' }
export const SETTINGS_NAV_ITEM: NavItem = { route: { view: 'settings' }, label: t('Dati e backup'), icon: 'gear' }
export const NAV_ITEMS = [...NAV_GROUPS.flatMap((group) => group.items), ACADEMY_NAV_ITEM, SETTINGS_NAV_ITEM]

export function currentNavItem(route: Route): NavItem | undefined {
  const possible = NAV_ITEMS.filter((item) => item.route.view === route.view)
  return possible.find((item) => item.route.tab === route.tab) ?? possible[0]
}
