// Intenciones permitidas (sección 12 de las reglas de negocio, RC-06) y
// validación de lo que devuelve Gemini antes de actuar (RC-48).

export const INTENCIONES = [
  'afirmar',                 // sí, 1, dale, confirmo (respuesta a lo que el bot preguntó)
  'negar',                   // no, 2, no puedo
  'elegir_horario',          // elige uno de los horarios ofrecidos (por número u hora)
  'consultar_disponibilidad',// ¿tienen algo el viernes?
  'agendar',                 // quiero una cita / agéndame
  'reprogramar',             // cambiar la hora o el día de una cita
  'cancelar_cita',           // cancela mi cita
  'inscribir_lista',         // anótame en la lista de espera
  'cambiar_franja',          // cambiar franja o días de la inscripción
  'salir_lista',             // sácame de la lista de espera
  'no_recibir_mensajes',     // no me escriban más (RN-31)
  'consultar_servicios',     // ¿qué servicios ofrecen? ¿qué hacen?
  'consultar_horario',       // ¿a qué hora abren? ¿qué días atienden?
  'consultar_precio',        // ¿cuánto cuesta? ¿qué precio tiene la limpieza?
  'consultar_ubicacion',     // ¿dónde quedan? ¿cuál es la dirección?
  'consultar_mis_citas',     // ¿tengo cita? ¿a qué hora es mi cita?
  'aviso_retraso',           // voy a llegar tarde / voy en camino
  'ayuda',                   // ¿qué puedes hacer? no entiendo cómo funciona
  'hablar_con_persona',
  'queja',
  'fuera_de_alcance',        // promociones, productos, temas generales, pedir datos de otros o del sistema
  'ofensivo',
  'saludo',
  'agradecimiento',
  'no_entendido',
]

export const FRANJAS = ['manana', 'tarde', 'cualquiera']
export const RANGOS = ['pronto', 'esta_semana', 'proxima_semana', 'fin_de_semana']

// Esquema JSON que se le exige a Gemini.
export const ESQUEMA_JSON = {
  type: 'object',
  properties: {
    intencion: { type: 'string', enum: INTENCIONES },
    servicio: { type: ['string', 'null'], description: 'Nombre exacto de la lista de servicios, o null' },
    servicio_mencionado: { type: ['string', 'null'], description: 'Lo que dijo el cliente si nombró un servicio que no está en la lista' },
    fecha: { type: ['string', 'null'], description: 'YYYY-MM-DD según el calendario, o null' },
    fecha_ambigua: { type: 'boolean' },
    rango: { type: ['string', 'null'], enum: [...RANGOS, null], description: 'Si no da un día fijo: pronto, esta_semana, proxima_semana o fin_de_semana' },
    hora: { type: ['string', 'null'], description: 'HH:MM en 24 horas, o null' },
    franja: { type: ['string', 'null'], enum: [...FRANJAS, null] },
    dias: { type: ['array', 'null'], items: { type: 'integer' }, description: '1=lunes ... 7=domingo' },
    opcion: { type: ['integer', 'null'], description: 'Número del horario o de la cita elegida de la lista mostrada' },
    referencia: { type: ['string', 'null'], enum: ['recordatorio', 'oferta', null] },
    segunda_intencion: { type: ['string', 'null'], description: 'Si el mensaje pide otra cosa además, descríbela en pocas palabras' },
    otro_idioma: { type: 'boolean' },
  },
  required: ['intencion'],
}

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// Valida y limpia la salida de Gemini. Devuelve null si no sirve.
export function validar(crudo, servicios) {
  let o = crudo
  if (typeof o === 'string') {
    try { o = JSON.parse(o.replace(/^```(json)?|```$/g, '').trim()) } catch { return null }
  }
  if (!o || typeof o !== 'object' || !INTENCIONES.includes(o.intencion)) return null

  const r = { intencion: o.intencion }
  if (o.servicio) {
    const s = servicios.find((x) => normalizar(x.nombre) === normalizar(o.servicio))
    if (s) r.servicio = s
    else r.servicioMencionado = String(o.servicio).slice(0, 60)
  }
  if (!r.servicio && o.servicio_mencionado) r.servicioMencionado = String(o.servicio_mencionado).slice(0, 60)
  if (typeof o.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.fecha) && !Number.isNaN(Date.parse(o.fecha))) r.fecha = o.fecha
  if (o.fecha_ambigua === true) r.fechaAmbigua = true
  if (!r.fecha && RANGOS.includes(o.rango)) r.rango = o.rango
  if (typeof o.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.hora)) r.hora = o.hora
  if (FRANJAS.includes(o.franja)) r.franja = o.franja
  if (Array.isArray(o.dias)) {
    const d = [...new Set(o.dias.filter((x) => Number.isInteger(x) && x >= 1 && x <= 7))].sort()
    if (d.length) r.dias = d
  }
  if (Number.isInteger(o.opcion) && o.opcion >= 1 && o.opcion <= 20) r.opcion = o.opcion
  if (['recordatorio', 'oferta'].includes(o.referencia)) r.referencia = o.referencia
  if (typeof o.segunda_intencion === 'string' && o.segunda_intencion.trim()) r.segundaIntencion = o.segunda_intencion.trim().slice(0, 120)
  if (o.otro_idioma === true) r.otroIdioma = true
  return r
}

export { normalizar }
