// Prueba el banco de frases comunes (herramientas/frases.js) con Gemini real,
// usando la clave de bot/.env. No toca la base de datos ni Telegram: solo mide
// qué entiende el bot de cada frase. No muestra la clave.
//
// Uso:
//   pnpm probar-frases                 todas las frases (unos 10 a 15 minutos)
//   pnpm probar-frases -- --grupo citas   solo los grupos cuyo nombre contenga "citas"
//   pnpm probar-frases -- --sin-gemini     solo palabras clave (como si Gemini no respondiera)
//   pnpm probar-frases -- --pausa 5000     espera entre frases en milisegundos (por defecto 3000)
//
// Al final deja el resumen en bot/resultado_frases.txt para enviárselo a Claude.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cargarConfiguracion } from '../src/config.js'
import { crearInterpreteGemini } from '../src/interprete/gemini.js'
import { buscarTelefono, nombreLeido } from '../src/cerebro/entender.js'
import { configurarRegistro, limpiar } from '../src/registro.js'
import { FRASES, TELEFONOS, NOMBRES } from './frases.js'
import { clasificar, revisar } from './clasificar.js'

const args = process.argv.slice(2)
const valor = (n) => { const k = args.indexOf(n); return k >= 0 ? args[k + 1] : null }
const sinGemini = args.includes('--sin-gemini')
const grupo = valor('--grupo')?.toLowerCase()
const pausa = Number(valor('--pausa') ?? 3000) // el nivel gratuito de Gemini admite pocas consultas por minuto

const { config } = cargarConfiguracion()
configurarRegistro([config.geminiClave, config.telegramToken, config.supabaseClave].filter(Boolean))
let interprete = null
if (!sinGemini) {
  if (!config.geminiClave) { console.log('No hay GEMINI_API_KEY en bot/.env. Usa --sin-gemini para probar solo las palabras clave.'); process.exit(1) }
  interprete = crearInterpreteGemini(config)
  console.log(`Probando con ${interprete.nombre}.`)
} else console.log('Probando sin Gemini (solo atajos y palabras clave).')

const lineas = []
const salida = (t = '') => { console.log(t); lineas.push(t) }
const espera = (ms) => new Promise((r) => setTimeout(r, ms))
let total = 0, bien = 0, sinRespuesta = 0
const fallas = []
const inicio = Date.now()

// 1) Teléfonos y nombres: se leen sin Gemini.
let datosBien = 0
for (const [t, esperado] of TELEFONOS) {
  const r = buscarTelefono(t)?.tel ?? null
  if (r === esperado) datosBien++
  else fallas.push({ grupo: 'Datos del cliente', texto: t, dif: [`teléfono: esperaba ${esperado ?? '(ninguno)'}, leyó ${r ?? '(ninguno)'}`], via: 'lectura directa' })
}
for (const [t, esperado] of NOMBRES) {
  const r = nombreLeido(t)
  if (r === esperado) datosBien++
  else fallas.push({ grupo: 'Datos del cliente', texto: t, dif: [`nombre: esperaba ${esperado ?? '(rechazarlo)'}, leyó ${r ?? '(lo rechazó)'}`], via: 'lectura directa' })
}
const datosTotal = TELEFONOS.length + NOMBRES.length
salida(`Datos del cliente (teléfono y nombre): ${datosBien}/${datosTotal}`)
total += datosTotal; bien += datosBien

// 2) Frases por grupo.
for (const [nombre, frases] of Object.entries(FRASES)) {
  if (grupo && !nombre.toLowerCase().includes(grupo)) continue
  let g = 0
  for (const f of frases) {
    let r = await clasificar(f.texto, f.contexto, interprete)
    if (r.sinGemini && interprete && !['respuesta corta', 'atajo'].includes(r.via)) {
      // Gemini no respondió (cuota o saturación): se espera y se intenta una vez más.
      console.log(`  Gemini no respondió a «${f.texto}»; espero 30 s y lo intento de nuevo...`)
      await espera(30000)
      r = await clasificar(f.texto, f.contexto, interprete)
      if (r.sinGemini) sinRespuesta++
    }
    const dif = revisar(r, f.esperado)
    if (!dif.length) g++
    else fallas.push({ grupo: nombre, texto: f.texto, contexto: f.contexto, dif, via: r.via })
    if (interprete && r.via !== 'respuesta corta' && r.via !== 'atajo') await espera(pausa)
  }
  total += frases.length; bien += g
  salida(`${nombre}: ${g}/${frases.length}`)
}

salida()
salida(`TOTAL: ${bien}/${total} (${Math.round((bien / total) * 100)} %) en ${Math.round((Date.now() - inicio) / 1000)} s.`)
if (interprete && sinRespuesta) salida(`Gemini no respondió ${sinRespuesta} veces (saturado o sin cuota); esas frases se resolvieron solo con palabras clave.`)
if (fallas.length) {
  salida('\nFrases que no entendió como se esperaba:')
  for (const x of fallas) salida(`- [${x.grupo}${x.contexto ? ` · después de: ${x.contexto}` : ''}] «${x.texto}» (${x.via}): ${x.dif.join('; ')}`)
}
const archivo = fileURLToPath(new URL('../resultado_frases.txt', import.meta.url))
writeFileSync(archivo, limpiar(`Prueba de frases · ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })} · ${interprete ? interprete.nombre : 'sin Gemini'}\n\n${lineas.join('\n')}\n`))
console.log(`\nResumen guardado en bot/resultado_frases.txt (no contiene claves).`)
