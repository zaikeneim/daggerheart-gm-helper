import { defineConfig, devices } from '@playwright/test'

/**
 * Test end-to-end sulla build di produzione (`vite preview`), con Microsoft Edge già installato:
 * nessun browser da scaricare. I file si chiamano `*.e2e.ts`, così Vitest non li raccoglie.
 * Ogni test parte da un profilo vuoto (localStorage e IndexedDB nuovi).
 * Piattaforma supportata: solo desktop. Le prove UX campionano 1280/1600/1920 px.
 */
const PORT = 4174
const browserChannel = process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chromium')

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 45_000,
  fullyParallel: true,
  // Evita troppi avvii simultanei di Edge; sovrascrivibile dalla CLI.
  workers: 2,
  reporter: [['list']],
  use: {
    // I casi storici verificano il percorso conservato durante la migrazione.
    // La nuova plancia ha scenari end-to-end separati in playwright.live.config.ts.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'cuore-della-tavola:table-layout', value: 'cards' }] }] },
    baseURL: `http://localhost:${PORT}`,
    channel: browserChannel,
    locale: 'it-IT',
    // il service worker si prova a parte: qui terrebbe in cache le versioni tra un test e l'altro
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    // Il vecchio test telefonico è conservato, ma escluso dalla piattaforma supportata.
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: browserChannel, viewport: { width: 1280, height: 800 } }, testIgnore: '**/telefono.e2e.ts' },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
