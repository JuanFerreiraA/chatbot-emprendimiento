// Configuración del bot. Lee bot/.env (en el computador del usuario) y valida
// cada variable sin imprimir nunca su valor.
import { parse } from 'dotenv'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'

const carpetaBot = join(dirname(fileURLToPath(import.meta.url)), '..')
const archivoEnv = join(carpetaBot, '.env')

// Nombres exactos de las variables de bot/.env.
export const VARIABLES = {
  TELEGRAM_BOT_TOKEN: 'Token del bot que entrega @BotFather',
  SUPABASE_URL: 'Dirección del proyecto de Supabase',
  SUPABASE_SECRET_KEY: 'Clave secreta de Supabase (empieza por sb_secret_)',
  GEMINI_API_KEY: 'Clave de Gemini (Google AI Studio). Opcional: sin ella el bot usa el respaldo mínimo',
  GEMINI_MODELO: 'Opcional: modelo de Gemini (predeterminado gemini-3.6-flash)',
  GEMINI_MODELOS_RESERVA: 'Opcional: modelos de reserva separados por comas (predeterminado gemini-3.1-flash-lite, gemini-3.5-flash-lite)',
}

export function cargarConfiguracion(entorno = process.env) {
  const avisos = []
  const errores = []

  if (entorno === process.env) {
    if (existsSync(archivoEnv)) {
      // Se quita la marca invisible (BOM) que a veces agrega el Bloc de notas.
      const valores = parse(readFileSync(archivoEnv, 'utf8').replace(/^\uFEFF/, ''))
      for (const [k, v] of Object.entries(valores)) if (entorno[k] === undefined) entorno[k] = v
    } else if (existsSync(`${archivoEnv}.txt`)) {
      errores.push(`El archivo quedó guardado como .env.txt. Cámbiale el nombre a .env (en ${carpetaBot}).`)
    } else if (!entorno.TELEGRAM_BOT_TOKEN) {
      errores.push(`No se encontró el archivo de claves: ${archivoEnv}. Créalo con las variables de la guía.`)
    }
  }

  const leer = (nombre) => (entorno[nombre] ?? '').trim()
  const c = {
    telegramToken: leer('TELEGRAM_BOT_TOKEN'),
    supabaseUrl: leer('SUPABASE_URL').replace(/\/+$/, ''),
    supabaseClave: leer('SUPABASE_SECRET_KEY'),
    geminiClave: leer('GEMINI_API_KEY'),
    geminiModelo: leer('GEMINI_MODELO') || 'gemini-3.6-flash',
    geminiModelosReserva: leer('GEMINI_MODELOS_RESERVA').split(',').map((x) => x.trim()).filter(Boolean),
    // Solo para las pruebas automáticas con simuladores (no se usan en el computador del usuario).
    telegramApiRaiz: leer('TELEGRAM_API_RAIZ') || undefined,
    geminiApiRaiz: leer('GEMINI_API_RAIZ') || undefined,
    intervaloEntregaMs: Number(leer('INTERVALO_ENTREGA_MS')) || 3000,
    intervaloMotorMs: Number(leer('INTERVALO_MOTOR_MS')) || 60000,
  }

  if (!c.telegramToken) errores.push('Falta TELEGRAM_BOT_TOKEN en bot/.env.')
  else if (!/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(c.telegramToken)) errores.push('TELEGRAM_BOT_TOKEN no tiene la forma de un token de @BotFather (números, dos puntos y letras).')

  if (!c.supabaseUrl) errores.push('Falta SUPABASE_URL en bot/.env.')
  else if (!/^https?:\/\/\S+$/.test(c.supabaseUrl)) errores.push('SUPABASE_URL debe empezar por https://')

  if (!c.supabaseClave) errores.push('Falta SUPABASE_SECRET_KEY en bot/.env.')
  else if (c.supabaseClave.startsWith('sb_publishable_')) errores.push('SUPABASE_SECRET_KEY tiene la clave pública (sb_publishable_). Usa la clave secreta (sb_secret_).')
  else if (!c.supabaseClave.startsWith('sb_secret_')) avisos.push('SUPABASE_SECRET_KEY no empieza por sb_secret_. Se intentará usar igual; la guía recomienda la clave secreta nueva.')


  if (!c.geminiClave) avisos.push('Sin GEMINI_API_KEY: el bot solo entiende respuestas directas (1, 2, sí, no) y pasa lo demás al personal.')

  // Valores que nunca deben aparecer en la consola.
  c.secretos = [c.telegramToken, c.supabaseClave, c.geminiClave].filter((s) => s && s.length >= 8)
  return { config: c, avisos, errores }
}
