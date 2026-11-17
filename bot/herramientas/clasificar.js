// Decide qué entendió el bot de una frase, en el mismo orden que el cerebro
// (src/cerebro/cerebro.js, función conversar): primero las respuestas cortas
// (sí, no, números, horas), luego los atajos (saludos, gracias, emojis), luego
// Gemini y por último las palabras clave de entender.js.
import { leerCorto, horaLeida } from '../src/interprete/respaldo.js'
import { rapido, sinPalabras, completar } from '../src/cerebro/entender.js'
import { AHORA, SERVICIOS, CONFIG, CONTEXTOS } from './frases.js'

export async function clasificar(texto, contexto, interprete) {
  const { borrador = null, esperas = [] } = CONTEXTOS[contexto] ?? {}
  const enLista = esperas[0]?.tipo === 'opciones'

  let corto = leerCorto(texto)
  if (corto?.directo && enLista) corto = { tipo: 'numero', n: corto.tipo === 'si' ? 1 : 2 }
  if (corto) {
    if (corto.tipo === 'numero' && enLista) return { intencion: 'elegir_horario', opcion: corto.n, via: 'respuesta corta' }
    if (corto.tipo === 'hora' && enLista) return { intencion: 'elegir_horario', hora: horaLeida(corto), via: 'respuesta corta' }
    if (corto.tipo === 'si' || corto.tipo === 'no') return { intencion: corto.tipo === 'si' ? 'afirmar' : 'negar', via: 'respuesta corta' }
  }
  const atajo = rapido(texto)
  if (atajo && !(atajo.intencion === 'agradecimiento' && esperas.length)) return { ...atajo, via: 'atajo' }
  if (sinPalabras(texto) === 'pregunta') return { intencion: 'pregunta', via: 'atajo' }

  const i0 = interprete
    ? await interprete.interpretar(texto, { negocio: CONFIG.nombre_negocio, servicios: SERVICIOS, ahora: AHORA, cfg: CONFIG, esperas, borrador })
    : null
  const antes = i0?.intencion
  const i = completar(texto, i0 ? { ...i0 } : null, { servicios: SERVICIOS, ahora: AHORA, borrador, enLista, numOpciones: esperas[0]?.opciones?.length, pendiente: esperas.length > 0 })
  if (!i) return { intencion: '(sin entender)', via: interprete ? 'Gemini no respondió' : 'palabras clave', sinGemini: !i0 }
  return { ...i, via: i0 ? (antes === i.intencion ? 'Gemini' : 'Gemini + palabras clave') : 'palabras clave', sinGemini: !i0 }
}

// Compara lo entendido con lo esperado. Devuelve la lista de diferencias.
export function revisar(r, e) {
  const dif = []
  const ok = (campo, obtenido, esperado) => { if (obtenido !== esperado) dif.push(`${campo}: esperaba ${esperado ?? '(nada)'}, entendió ${obtenido ?? '(nada)'}`) }
  if (e.i) {
    const lista = Array.isArray(e.i) ? e.i : [e.i]
    // Sin entender, el bot pasa el mensaje al personal: es lo esperado para un mensaje sin sentido.
    const obtenida = r.intencion === '(sin entender)' && lista.includes('no_entendido') ? 'no_entendido' : r.intencion
    if (!lista.includes(obtenida)) dif.push(`intención: esperaba ${lista.join(' o ')}, entendió ${r.intencion}`)
  }
  if (e.s) ok('servicio', r.servicio?.nombre, e.s)
  if (e.f) ok('fecha', r.fecha, e.f)
  if (e.r) ok('rango', r.rango, e.r)
  if (e.fr) ok('franja', r.franja, e.fr)
  if (e.h) ok('hora', r.hora, e.h)
  if (e.o) ok('opción', r.opcion, e.o)
  if (e.sm && !r.servicioMencionado) dif.push('servicio que no tenemos: no lo reconoció')
  if (e.oi && !r.otroIdioma) dif.push('otro idioma: no lo reconoció')
  return dif
}
