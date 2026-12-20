/**
 * Registrazione del service worker. Una versione nuova resta in attesa finché il GM non sceglie
 * «Aggiorna»: niente ricariche a sorpresa durante la partita.
 */
export function registerServiceWorker(onUpdate?: (apply: () => void) => void): void {
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    // al primo avvio non c'è un controllore: la presa di controllo non deve ricaricare la pagina
    const hadController = !!navigator.serviceWorker.controller
    let applying = false
    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!(hadController || applying) || reloading) return
      reloading = true
      window.location.reload()
    })
    void navigator.serviceWorker.register('/sw.js').then((registration) => {
      if (!registration) return
      // al clic si parla con la versione in attesa in quel momento (una più nuova può aver preso il posto di quella annunciata)
      const offer = () =>
        onUpdate?.(() => {
          applying = true
          registration.waiting?.postMessage('SKIP_WAITING')
        })
      if (registration.waiting && navigator.serviceWorker.controller) offer()
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) offer()
        })
      })
      // una sessione dura ore: ogni ora si controlla se è uscita una versione nuova
      window.setInterval(() => void registration.update().catch(() => undefined), 60 * 60 * 1000)
    }).catch(() => undefined)
  })
}
