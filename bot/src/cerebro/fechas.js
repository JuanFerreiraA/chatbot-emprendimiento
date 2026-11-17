// Fechas y horas en America/Bogota (UTC-5, sin horario de verano), en el
// formato que ven los clientes (RC-04): "martes 17 de noviembre a las 3:00 p. m."
const ZONA = 'America/Bogota'
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// Partes de una fecha vista en Bogotá.
export function partes(fecha) {
  const d = new Date(new Date(fecha).getTime() - 5 * 3600 * 1000)
  return { anio: d.getUTCFullYear(), mes: d.getUTCMonth(), dia: d.getUTCDate(), semana: d.getUTCDay(), h: d.getUTCHours(), m: d.getUTCMinutes() }
}

export function hora12(fecha) {
  const { h, m } = partes(fecha)
  const sufijo = h < 12 ? 'a. m.' : 'p. m.'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${sufijo}`
}

export function diaLargo(fecha) {
  const p = partes(fecha)
  return `${DIAS[p.semana]} ${p.dia} de ${MESES[p.mes]}`
}

export const fechaHora = (fecha) => `${diaLargo(fecha)} a las ${hora12(fecha)}`

// "2026-11-17" de una fecha vista en Bogotá.
export function isoDia(fecha) {
  const p = partes(fecha)
  return `${p.anio}-${String(p.mes + 1).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`
}

// "2026-11-17" + "15:00" -> instante (Bogotá es UTC-5 todo el año).
export const instante = (dia, hhmm) => new Date(`${dia}T${hhmm}:00-05:00`)

export function diaDeIso(dia) {
  return instante(dia, '12:00')
}

export function diaSemanaIso(dia) {
  const s = partes(diaDeIso(dia)).semana
  return s === 0 ? 7 : s // 1 = lunes ... 7 = domingo, como en la base de datos
}

// Calendario de los próximos días para que el intérprete resuelva fechas relativas (RC-16).
export function calendario(ahora, dias = 14) {
  const lineas = []
  for (let i = 0; i < dias; i++) {
    const f = new Date(ahora.getTime() + i * 86400000)
    const etiqueta = i === 0 ? ' (hoy)' : i === 1 ? ' (mañana)' : i === 2 ? ' (pasado mañana)' : ''
    lineas.push(`${isoDia(f)} = ${diaLargo(f)}${etiqueta}`)
  }
  return lineas.join('\n')
}

export const NOMBRES_DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
export const horaHHMM = (t) => (typeof t === 'string' ? t.slice(0, 5) : t)
export const hhmmA12 = (hhmm) => hora12(instante('2026-01-01', hhmm))
export { ZONA }
