import type { ReactNode } from 'react'

export interface TabGroup<K extends string> {
  /** Il compito che accomuna le schede («Gioca», «Mondo», «Preparazione») */
  label: string
  tabs: { key: K; label: ReactNode; title?: string }[]
}

/**
 * Schede di una vista divise in pochi gruppi con un'etichetta visibile: al posto di una lunga fila
 * uniforme, il GM vede prima il compito e poi la scheda. I gruppi vuoti non compaiono.
 */
export function GroupedTabs<K extends string>({ groups, active, onSelect, label }: { groups: TabGroup<K>[]; active: K; onSelect: (key: K) => void; label: string }) {
  return (
    <div className="tab-groups" role="group" aria-label={label}>
      {groups
        .filter((g) => g.tabs.length > 0)
        .map((g) => (
          <div key={g.label} className="tab-group" role="group" aria-label={g.label}>
            <span className="tab-group-label" aria-hidden>
              {g.label}
            </span>
            {g.tabs.map((t) => (
              <button key={t.key} className={active === t.key ? 'active' : ''} aria-pressed={active === t.key} title={t.title} onClick={() => onSelect(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
        ))}
    </div>
  )
}
