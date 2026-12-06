import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string
let stand = ''
try {
  stand = execSync('git rev-parse --short HEAD').toString().trim()
} catch {
  // ohne Git (z. B. Archiv) bleibt der Stand leer
}

// Relative Pfade, damit die App unter https://<nutzer>.github.io/<repo>/ läuft
export default defineConfig({
  base: './',
  plugins: [react()],
  // der CAD-Worker lädt OpenCascade per dynamischem Import nach
  worker: { format: 'es' },
  define: {
    __VERSION__: JSON.stringify(version),
    __STAND__: JSON.stringify(stand),
    __DATUM__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
})
