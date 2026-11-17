// Revisión automática de claves (T2.6): busca patrones de claves en los
// archivos del bot antes de entregarlo o de hacer commit. Si encuentra alguna,
// termina con error. No revisa .env ni node_modules.
// Uso: pnpm revisar-claves
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const IGNORAR = new Set(['node_modules', '.env', '.git'])
const PATRONES = [
  ['Token de Telegram', /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/],
  ['Clave secreta de Supabase', /sb_secret_[A-Za-z0-9_-]{10,}/],
  ['Clave JWT (service_role u otra)', /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/],
  ['Clave de Google (Gemini)', /AIza[0-9A-Za-z_-]{35}/],
]

const hallazgos = []
function revisar(carpeta) {
  for (const nombre of readdirSync(carpeta)) {
    if (IGNORAR.has(nombre)) continue
    const ruta = join(carpeta, nombre)
    if (statSync(ruta).isDirectory()) { revisar(ruta); continue }
    const texto = readFileSync(ruta, 'utf8')
    for (const [tipo, patron] of PATRONES) if (patron.test(texto)) hallazgos.push(`${relative(raiz, ruta)}: posible ${tipo}`)
  }
}
revisar(raiz)

if (hallazgos.length) {
  console.error('Se encontraron posibles claves; no entregues ni hagas commit hasta quitarlas:')
  for (const h of hallazgos) console.error('  - ' + h)
  process.exit(1)
}
console.log('Revisión de claves: sin hallazgos.')
