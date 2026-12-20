import { SAFETY_TOOLS } from '../rules/campaign.ts'
import { useStore } from '../store/useStore.ts'
import { openCampaignTab } from '../views/campaignTab.ts'
import { Modal } from './common.tsx'

/**
 * Accordi di sicurezza a portata di mano durante la sessione: linee, veli e strumenti decisi alla
 * sessione zero, e una pausa che oscura lo schermo dei giocatori. Nel diario resta solo «pausa»,
 * mai il motivo; sullo schermo giocatori non arriva nulla di questo pannello.
 */
export function SafetyPanel({ onClose }: { onClose: () => void }) {
  const sz = useStore((s) => s.campaign.sessionZero)
  const paused = useStore((s) => s.playerScreen.blackout)
  const { setPlayerScreen, addLog } = useStore.getState()
  const tools = SAFETY_TOOLS.filter((t) => sz.tools.includes(t.key))
  const empty = sz.lines.length + sz.veils.length + tools.length === 0

  function togglePause() {
    setPlayerScreen({ blackout: !paused })
    addLog('note', paused ? 'Ripresa dopo la pausa' : 'Pausa al tavolo')
  }

  return (
    <Modal title="Sicurezza al tavolo" onClose={onClose}>
      <div className="stack">
        <div className="row tight">
          <button className={paused ? 'primary' : 'danger'} onClick={togglePause} autoFocus>
            {paused ? 'Riprendi il gioco' : 'Pausa: oscura lo schermo dei giocatori'}
          </button>
          <small className="muted">Nessuna spiegazione richiesta. Nel diario resta solo «pausa».</small>
        </div>
        {empty ? (
          <small className="muted">Nessun accordo registrato. Linee, veli e strumenti si decidono alla sessione zero.</small>
        ) : (
          <>
            {sz.lines.length > 0 && (
              <section className="stack tight">
                <b>Linee: non compaiono mai</b>
                <ul>
                  {sz.lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </section>
            )}
            {sz.veils.length > 0 && (
              <section className="stack tight">
                <b>Veli: solo fuori scena</b>
                <ul>
                  {sz.veils.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </section>
            )}
            {tools.length > 0 && (
              <section className="stack tight">
                <b>Strumenti concordati</b>
                <ul>
                  {tools.map((t) => (
                    <li key={t.key}>
                      <b>{t.label}</b>: {t.hint}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        <div className="row between">
          <small className="muted">Tasto «p» da qualunque schermata. Visibile solo al GM.</small>
          <button
            className="small ghost"
            onClick={() => {
              onClose()
              openCampaignTab('sessionZero')
            }}
          >
            Modifica gli accordi
          </button>
        </div>
      </div>
    </Modal>
  )
}
