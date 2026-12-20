import { useState } from 'react'
import { formatRoute, type Route, type View } from '../router.ts'
import { ACADEMY_NAV_ITEM, currentNavItem, NAV_GROUPS, SETTINGS_NAV_ITEM, type NavItem } from '../data/appNavigation.ts'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'

const COLLAPSED_KEY = 'cuore-della-tavola:sidebar'

/** I contesti sono visibili su ogni schermo. Su desktop tutte le sezioni sono raggiungibili direttamente. */
export function AppNavigation({ route, combatCount, shortcutFor }: { route: Route; combatCount: number; shortcutFor: (view: View) => number | null }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSED_KEY) === '1' } catch { return false }
  })
  const active = currentNavItem(route)
  const currentGroup = NAV_GROUPS.find((group) => active && group.items.includes(active))

  function toggle() {
    const next = !collapsed
    setCollapsed(next)
    try { localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0') } catch { /* la preferenza vale per questa visita */ }
  }

  function link(item: NavItem) {
    const shortcut = item.route.tab ? null : shortcutFor(item.route.view)
    return (
      <a key={item.label} href={formatRoute(item.route)} className="nav-item" aria-current={active === item ? 'page' : undefined}
        title={shortcut === null ? item.label : t('{label} · tasto {key}', { label: item.label, key: shortcut })}>
        <Icon name={item.icon} />
        <span className="nav-item-label">{item.label}</span>
        {item.route.view === 'combat' && combatCount > 0 && <span className="badge">{combatCount}</span>}
      </a>
    )
  }

  return (
    <nav className={`workspace-nav${collapsed ? ' is-collapsed' : ''}`} aria-label={t('Sezioni dell’app')}>
      <button className="small ghost sidebar-toggle" type="button" onClick={toggle}
        aria-label={collapsed ? t('Espandi navigazione') : t('Comprimi navigazione')} aria-pressed={collapsed}
        title={collapsed ? t('Espandi navigazione') : t('Comprimi navigazione')}>
        <Icon name="sidebar" />
      </button>
      <div className="context-nav" role="group" aria-label={t('Contesto di lavoro')}>
        {NAV_GROUPS.map((group) => (
          <a key={group.label} href={formatRoute(group.items[0].route)} className="context-link" title={group.label}
            aria-current={group === currentGroup ? 'location' : undefined}>
            <Icon name={group.items[0].icon} /> <span className="nav-item-label">{group.label}</span>
          </a>
        ))}
        {link(ACADEMY_NAV_ITEM)}
        {link(SETTINGS_NAV_ITEM)}
      </div>
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className={`section-nav${group === currentGroup ? ' is-current' : ''}`} role="group" aria-label={t('Sezioni di {group}', { group: group.label })}>
          <span className="section-nav-label" aria-hidden="true">{group.label}</span>
          {group.items.map(link)}
        </div>
      ))}
    </nav>
  )
}
