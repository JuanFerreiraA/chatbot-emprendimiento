// Formatos y etiquetas del panel. Las fechas llegan en UTC y se muestran
// en la zona horaria del negocio (America/Bogota, UTC-5 sin horario de verano).

export const ZONA = 'America/Bogota'
const DESFASE = '-05:00'

const opcHora = { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }

export const fmtHora = (ts) => (ts ? new Date(ts).toLocaleTimeString('es-CO', opcHora) : '')

export const fmtFecha = (ts) =>
  ts
    ? new Date(ts).toLocaleDateString('es-CO', {
        timeZone: ZONA,
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : ''

export const fmtFechaCorta = (ts) =>
  ts ? new Date(ts).toLocaleDateString('es-CO', { timeZone: ZONA, day: '2-digit', month: '2-digit' }) : ''

export const fmtFechaHora = (ts) => (ts ? `${fmtFecha(ts)}, ${fmtHora(ts)}` : '')

export const fmtFechaLarga = (ts) =>
  ts
    ? new Date(ts).toLocaleDateString('es-CO', {
        timeZone: ZONA,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : ''

// Fecha YYYY-MM-DD de un instante, en la zona del negocio.
export const fechaISO = (ts) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(ts),
  )

// Instante (ISO con desfase) a partir de fecha YYYY-MM-DD y hora HH:MM locales.
export const instanteLocal = (fecha, hora = '00:00') => `${fecha}T${hora}:00${DESFASE}`

export const inicioDia = (fecha) => new Date(instanteLocal(fecha)).toISOString()
export const finDia = (fecha) => new Date(new Date(instanteLocal(fecha)).getTime() + 86400000).toISOString()

export const sumarDias = (fecha, n) => fechaISO(new Date(instanteLocal(fecha, '12:00')).getTime() + n * 86400000)

export const pesos = (n) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(
    Number(n || 0),
  )

// Primera letra en mayúscula (para fechas al inicio de una línea).
export const mayus = (t = '') => t.charAt(0).toUpperCase() + t.slice(1)

export const minutosEntre = (desde, hasta) => Math.round((new Date(hasta) - new Date(desde)) / 60000)

export const primerNombre = (nombre = '') => nombre.split(' ')[0]

export const iniciales = (nombre = '') =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

// ---------------------------------------------------------------------
// Etiquetas de estados (texto en español y colores)
// ---------------------------------------------------------------------
const c = {
  gris: 'bg-slate-100 text-slate-600 ring-slate-200',
  azul: 'bg-sky-50 text-sky-700 ring-sky-200',
  verde: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  ambar: 'bg-amber-50 text-amber-700 ring-amber-200',
  rojo: 'bg-rose-50 text-rose-700 ring-rose-200',
  violeta: 'bg-violet-50 text-violet-700 ring-violet-200',
  turquesa: 'bg-teal-50 text-teal-700 ring-teal-200',
}

export const ESTADO_CITA = {
  agendada: { texto: 'Por confirmar', color: c.ambar },
  confirmada: { texto: 'Confirmada', color: c.verde },
  cancelada: { texto: 'Cancelada', color: c.rojo },
  recuperada: { texto: 'Recuperada', color: c.violeta },
  completada: { texto: 'Completada', color: c.gris },
  no_asistio: { texto: 'No asistió', color: c.gris },
}

export const ESTADO_OFERTA = {
  enviada: { texto: 'Esperando respuesta', color: c.azul },
  aceptada: { texto: 'Aceptada', color: c.verde },
  rechazada: { texto: 'Rechazada', color: c.rojo },
  vencida: { texto: 'Vencida', color: c.ambar },
  anulada: { texto: 'Anulada', color: c.gris },
}

export const ESTADO_RECUPERACION = {
  en_curso: { texto: 'Buscando reemplazo', color: c.azul },
  pausada: { texto: 'Pausada', color: c.ambar },
  recuperada: { texto: 'Recuperada', color: c.verde },
  cubierta_manual: { texto: 'Cubierta manualmente', color: c.turquesa },
  agotada: { texto: 'Sin candidatos', color: c.gris },
  detenida: { texto: 'Detenida', color: c.gris },
  perdida: { texto: 'Perdida', color: c.rojo },
}

export const ESTADO_LISTA = {
  activa: { texto: 'Activa', color: c.verde },
  cerrada: { texto: 'Cerrada', color: c.gris },
  retirada: { texto: 'Retirada', color: c.gris },
  vencida: { texto: 'Vencida', color: c.ambar },
}

export const ESTADO_INTERES = {
  disponible: { texto: 'Disponible', color: c.verde },
  descartado: { texto: 'Usado', color: c.gris },
}

export const NIVEL = {
  lista_espera: 'Lista de espera',
  interes_previo: 'Interés previo',
}

export const FRANJA = {
  manana: 'Mañana (8:00 a 12:00)',
  tarde: 'Tarde (12:00 a 19:00)',
  cualquiera: 'Cualquier hora',
}

export const ORIGEN_CITA = {
  panel: 'Panel',
  chatbot: 'WhatsApp',
  recuperacion: 'Recuperación automática',
}

export const ORIGEN_CANCELACION = {
  personal: 'por el personal',
  cliente_chat: 'por el cliente (chat)',
  cliente_recordatorio: 'por el cliente (recordatorio)',
}

export const TIPO_MENSAJE = {
  texto: 'Mensaje',
  recordatorio: 'Recordatorio',
  oferta: 'Oferta',
  confirmacion: 'Confirmación',
  sistema: 'Aviso',
}

export const DIAS = [
  { n: 1, corto: 'Lun', largo: 'Lunes' },
  { n: 2, corto: 'Mar', largo: 'Martes' },
  { n: 3, corto: 'Mié', largo: 'Miércoles' },
  { n: 4, corto: 'Jue', largo: 'Jueves' },
  { n: 5, corto: 'Vie', largo: 'Viernes' },
  { n: 6, corto: 'Sáb', largo: 'Sábado' },
  { n: 7, corto: 'Dom', largo: 'Domingo' },
]

export const textoDias = (dias) =>
  !dias || dias.length === 0
    ? 'Cualquier día'
    : dias.map((d) => DIAS.find((x) => x.n === d)?.corto ?? d).join(', ')

// Tipo de entrada del registro de actividad en texto legible.
export const textoTipo = (tipo = '') => {
  const t = tipo.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// ---------------------------------------------------------------------
// Errores: las reglas de la base de datos llegan con su código (RN-xx).
// Dos restricciones llegan sin código y se traducen aquí (tarea T2.9).
// ---------------------------------------------------------------------
export function traducirError(error) {
  if (!error) return ''
  const m = typeof error === 'string' ? error : error.message || error.details || String(error)
  if (/^RN-\d{2}/.test(m)) return m
  if (m.includes('sin_cruce_de_citas')) return 'RN-02: ese horario se cruza con otra cita.'
  if (m.includes('lista_espera_unica_activa'))
    return 'RN-11: esa persona ya está inscrita en la lista de espera para ese servicio.'
  if (m.includes('clientes_telefono_key')) return 'Ya existe un cliente con ese teléfono.'
  if (m.includes('clientes_telefono_check')) return 'El teléfono debe tener formato internacional, por ejemplo +573001234567.'
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.'
  if (/Email not confirmed/i.test(m)) return 'El usuario no está confirmado en Supabase.'
  if (/Failed to fetch|NetworkError|network/i.test(m))
    return 'No hay conexión con Supabase. Revisa tu conexión a internet.'
  if (/JWT|permission denied|not authorized/i.test(m))
    return 'La sesión venció o no tiene permisos. Cierra sesión y vuelve a entrar.'
  return m
}
