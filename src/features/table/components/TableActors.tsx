import { ActorRoster } from './ActorRoster.tsx'
import { ActorInspector } from './ActorInspector.tsx'
import { useTableUi } from '../actions/tableUi.ts'
import { t } from '../../../i18n/i18n.ts'

export function TableActors() {
  const inspecting = useTableUi((state) => state.inspecting)
  const actor = useTableUi((state) => state.actor)
  return <section className="table-actors stack tight">
    <div className="row tight"><button aria-pressed={!inspecting} onClick={() => useTableUi.setState({ inspecting: false })}>{t('Attori al tavolo')}</button><button aria-pressed={inspecting} disabled={!actor} onClick={() => useTableUi.setState({ inspecting: true })}>{t('Dettagli attore')}</button></div>
    <div hidden={inspecting}><ActorRoster /></div>
    <div hidden={!inspecting}><ActorInspector /></div>
  </section>
}
