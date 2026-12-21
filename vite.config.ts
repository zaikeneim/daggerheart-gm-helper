import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorkerPlugin } from './build/swPlugin.ts'

/** React e lo store in un file a parte: cambiano di rado, restano in cache fra un aggiornamento e l'altro */
const VENDOR = /[\\/]node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), serviceWorkerPlugin()],
  // Le copie di verifica in .cache non sono ingressi dell'applicazione.
  optimizeDeps: { entries: ['index.html'] },
  server: { watch: { ignored: ['**/.cache/**', '**/release/**', '**/tmp/**'] } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => (VENDOR.test(id) ? 'vendor' : undefined),
      },
    },
  },
})
