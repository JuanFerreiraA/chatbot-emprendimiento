import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Variables de Supabase: se leen de panel/.env.local. Si ese archivo no
// existe, se usan las de ../config/panel.env (mismo contenido), para que el
// panel funcione sin copiar el archivo a mano.
function variablesDeRespaldo(mode) {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY) return {}
  const archivo = resolve(process.cwd(), '../config/panel.env')
  if (!existsSync(archivo)) return {}
  const definidas = {}
  for (const linea of readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*(VITE_[A-Z_]+)\s*=\s*(.*?)\s*$/)
    if (m) definidas[`import.meta.env.${m[1]}`] = JSON.stringify(m[2])
  }
  return definidas
}

// Panel de control: React + Tailwind CSS (plugin oficial de Vite).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  define: variablesDeRespaldo(mode),
  build: { chunkSizeWarningLimit: 800 },
}))
