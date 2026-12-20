// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { registerServiceWorker } from './serviceWorkerClient.ts'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function start(result: Promise<unknown>, controller: object | null = null) {
  let loaded: EventListener | undefined
  vi.spyOn(window, 'addEventListener').mockImplementation((type, listener) => { if (type === 'load') loaded = listener as EventListener })
  const interval = vi.spyOn(window, 'setInterval').mockReturnValue(1), register = vi.fn(() => result), onUpdate = vi.fn()
  vi.stubGlobal('navigator', { serviceWorker: { register, controller, addEventListener: vi.fn() } })
  registerServiceWorker(onUpdate); loaded!(new Event('load'))
  await new Promise((resolve) => setTimeout(resolve, 0))
  return { interval, register, onUpdate }
}

it('una registrazione bloccata non genera errori né un intervallo di aggiornamento', async () => {
  const result = await start(Promise.resolve(undefined))
  expect(result.register).toHaveBeenCalledWith('/sw.js'); expect(result.interval).not.toHaveBeenCalled(); expect(result.onUpdate).not.toHaveBeenCalled()
})
it('un rifiuto del browser è gestito senza interrompere l’avvio dell’app', async () => {
  const result = await start(Promise.reject(new Error('Registrazione bloccata')))
  expect(result.interval).not.toHaveBeenCalled(); expect(result.onUpdate).not.toHaveBeenCalled()
})
it('una registrazione valida conserva il consenso prima di attivare la nuova versione', async () => {
  const worker = { postMessage: vi.fn() }, registration = { waiting: worker, addEventListener: vi.fn(), update: vi.fn().mockResolvedValue(undefined) }
  const result = await start(Promise.resolve(registration), {})
  expect(result.interval).toHaveBeenCalledOnce(); expect(worker.postMessage).not.toHaveBeenCalled()
  result.onUpdate.mock.calls[0][0]()
  expect(worker.postMessage).toHaveBeenCalledWith('SKIP_WAITING')
})
