// Lectura directa de respuestas cortas, sin LLM (respaldo mínimo, T6.3).
// Se usa siempre primero para respuestas obvias (ahorra llamadas a Gemini) y
// es lo único que funciona si Gemini no está disponible.
import { normalizar } from './esquema.js'

const SI = new Set(['1', 'si', 'sii', 'sip', 'claro', 'claro que si', 'dale', 'ok', 'okay', 'listo', 'confirmo', 'confirmar', 'de acuerdo',
  'perfecto', 'bueno', 'va', 'si senor', 'si senora', 'si gracias', 'si por favor', 'si porfa', 'acepto', 'aceptar', 'lo quiero', 'la quiero',
  'si lo quiero', 'si la quiero', 'si ahi estare', 'ahi estare', 'si claro', 'por supuesto', 'hagale', 'de una', 'correcto', 'exacto', 'eso', 'asi es'])
const NO = new Set(['2', 'no', 'nop', 'nope', 'no gracias', 'no puedo', 'no voy', 'no podre', 'cancelo', 'cancelar', 'rechazo', 'rechazar',
  'no me sirve', 'no quiero', 'no la quiero', 'no lo quiero', 'mejor no', 'ninguno', 'ninguna', 'no por ahora', 'no senor', 'no senora'])

export function leerCorto(texto) {
  const t = normalizar(texto).replace(/[!¡¿?.,;]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  if (SI.has(t)) return { tipo: 'si', directo: t === '1' }
  if (NO.has(t)) return { tipo: 'no', directo: t === '2' }
  const num = t.match(/^(?:el|la|opcion|numero|#)?\s*(\d{1,2})$/)
  if (num) return { tipo: 'numero', n: Number(num[1]) }
  const h = t.match(/^(?:a las |las |a la |la )?(\d{1,2})(?:[:h](\d{2}))?\s*(am|pm|a m|p m)?$/)
  if (h && Number(h[1]) <= 23) return { tipo: 'hora', h: Number(h[1]), m: Number(h[2] ?? 0), sufijo: h[3]?.replace(' ', '') }
  return null
}

// Convierte una hora leída a HH:MM; sin sufijo, de 1 a 7 se entiende de la tarde.
export function horaLeida({ h, m, sufijo }) {
  let hh = h
  if (sufijo === 'pm' && hh < 12) hh += 12
  else if (sufijo === 'am' && hh === 12) hh = 0
  else if (!sufijo && hh >= 1 && hh <= 7) hh += 12
  return `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
