// Prueba de Gemini desde este computador: mide cuánto tarda cada modelo en
// responder un mensaje corto, con la clave de bot/.env. No muestra la clave.
// Uso: pnpm probar-gemini
import { GoogleGenAI } from '@google/genai'
import { cargarConfiguracion } from '../src/config.js'

const { config } = cargarConfiguracion()
if (!config.geminiClave) {
  console.log('No hay GEMINI_API_KEY en bot/.env.')
  process.exit(1)
}
const ocultar = (t) => String(t).split(config.geminiClave).join('[clave]').slice(0, 160)
const ai = new GoogleGenAI({ apiKey: config.geminiClave, httpOptions: { timeout: 60000 } })

const modelos = [...new Set([config.geminiModelo, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite'])]
console.log(`Modelo configurado en el bot: ${config.geminiModelo}\n`)

for (const modelo of modelos) {
  const inicio = Date.now()
  try {
    const r = await ai.models.generateContent({
      model: modelo,
      contents: 'El cliente escribió: "hola, quiero agendar una cita". Responde solo con JSON: {"intencion": "..."}',
      config: { responseMimeType: 'application/json', temperature: 0, maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
    })
    const s = ((Date.now() - inicio) / 1000).toFixed(1)
    console.log(`OK     ${modelo.padEnd(24)} ${s} s   respuesta: ${ocultar(r.text ?? '(vacía)').replace(/\s+/g, ' ')}`)
  } catch (e) {
    const s = ((Date.now() - inicio) / 1000).toFixed(1)
    console.log(`FALLA  ${modelo.padEnd(24)} ${s} s   ${ocultar(e?.message ?? e).replace(/\s+/g, ' ')}`)
  }
}
console.log('\nUsa en bot/.env (GEMINI_MODELO=...) el modelo que dé OK con menos segundos.')
