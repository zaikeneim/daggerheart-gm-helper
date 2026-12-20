/** Id di una scheda di TabList, da `id` (useId) e chiave */
export const tabId = (id: string, key: string) => `${id}-tab-${key}`

/** Proprietà del pannello collegato all'elenco di schede con lo stesso `id` */
export function tabPanel(id: string, active: string) {
  return { id: `${id}-panel`, role: 'tabpanel' as const, 'aria-labelledby': tabId(id, active) }
}
