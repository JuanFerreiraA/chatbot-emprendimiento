// Entender el mensaje sin depender solo de Gemini. Aquí están los atajos
// (saludos, cortesía), las palabras clave de las preguntas más comunes y los
// datos que se leen directamente del texto (teléfono, nombre, fechas). El
// cerebro y la herramienta "pnpm probar-frases" usan exactamente estas
// funciones, así lo que se prueba es lo mismo que hace el bot.
import { normalizar, RANGOS } from '../interprete/esquema.js'
import { fechaLeida, isoDia, diaSemanaIso } from './fechas.js'

// Texto sin tildes, en minúsculas y solo con letras, números y espacios.
export const limpio = (t) => normalizar(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

// ---------------------------------------------------------------------
// Saludos y cortesía: se responden de una vez, sin Gemini.
// ---------------------------------------------------------------------
const SALUDO_CLAVE = new Set(['hola', 'holaa', 'holaaa', 'holi', 'holis', 'ola', 'buenas', 'buenos', 'buena', 'buen', 'saludos', 'hey', 'alo', 'quiubo', 'quihubo'])
const SALUDO_RELLENO = new Set(['dias', 'dia', 'tardes', 'tarde', 'noches', 'noche', 'que', 'tal', 'mas', 'hubo', 'como', 'estas', 'esta', 'estan', 'va', 'todo', 'bien', 'muy', 'senorita', 'senor', 'amiga', 'vecina', 'q'])
export function esSaludo(texto) {
  const p = limpio(texto).split(' ').filter(Boolean)
  if (!p.length || p.length > 7) return false
  if (p.join(' ') === 'que tal' || p.join(' ') === 'que mas') return true
  return p.some((w) => SALUDO_CLAVE.has(w)) && p.every((w) => SALUDO_CLAVE.has(w) || SALUDO_RELLENO.has(w))
}

const CORTESIA_CLAVE = new Set(['gracias', 'grax', 'chao', 'chau', 'adios', 'bendiciones', 'luego', 'vemos', 'igualmente', 'amable'])
const CORTESIA_RELLENO = new Set(['muchas', 'mil', 'muy', 'ok', 'okey', 'listo', 'bueno', 'vale', 'perfecto', 'feliz', 'dia', 'tarde', 'noche', 'buen', 'buena',
  'hasta', 'pronto', 'nos', 'super', 'genial', 'excelente', 'entendido', 'de', 'nada', 'que', 'este', 'estes', 'igual', 'por', 'todo', 'tan', 'eres', 'usted', 'es', 'muchisimas', 'y', 'a', 'ti', 'te', 'listo'])
export function esCortesia(texto) {
  const p = limpio(texto).split(' ').filter(Boolean)
  if (!p.length || p.length > 8) return false
  if (/^(que )?(tenga|tengas|tengan|feliz|lindo|linda|buen|buena)( (un|muy))?( (buen|lindo|linda|feliz|buena))? (dia|tarde|noche|fin de semana|semana)( (para (usted|ti|ustedes)))?$/.test(p.join(' '))) return true
  return p.some((w) => CORTESIA_CLAVE.has(w)) && p.every((w) => CORTESIA_CLAVE.has(w) || CORTESIA_RELLENO.has(w))
}

// Mensajes sin palabras: emojis, signos o risas.
export function sinPalabras(texto) {
  const t = String(texto ?? '').trim()
  const l = limpio(t)
  if (/^(ja|je|ji|js|ha)+[jas]*$/.test(l.replace(/ /g, '')) && l.length >= 3) return 'risa'
  if (l) return null
  if (!t) return null
  if (/[👍👌✅🙌🫡]/u.test(t)) return 'si'
  if (/^[?¿\s]+$/.test(t)) return 'pregunta'
  return 'emoji' // ❤️ 🙏 😊 y similares: cortesía
}

// Atajo antes de Gemini. Devuelve la intención o null.
export function rapido(texto) {
  if (esSaludo(texto)) return { intencion: 'saludo' }
  if (esCortesia(texto)) return { intencion: 'agradecimiento' }
  const sp = sinPalabras(texto)
  if (sp === 'emoji') return { intencion: 'agradecimiento' }
  if (sp === 'risa') return { intencion: 'risa' }
  return null
}

// ---------------------------------------------------------------------
// Servicios nombrados en el texto.
// ---------------------------------------------------------------------
const SINONIMOS = [
  [/\b(unas|unitas|manos|manicur[ea]?|manicura|esmaltad[oa]|semipermanente)\b/, 'manicure'],
  [/\b(cejas?|cejitas|ceja)\b/, 'cejas'],
  [/\b(facial|limpieza|cutis|la cara|limpiez)\b/, 'facial'],
  [/\b(masaje|masajes|masajito|relajante|relajacion)\b/, 'masaje'],
]
// Todos los servicios que menciona el texto (por nombre, palabra clave o sinónimo).
export function serviciosEn(texto, servicios) {
  const t = limpio(texto)
  if (!t) return []
  const palabras = new Set(t.split(' '))
  const claves = SINONIMOS.filter(([re]) => re.test(t)).map(([, c]) => c)
  return servicios.filter((x) => {
    const n = normalizar(x.nombre)
    if (t.includes(n)) return true
    if (claves.some((c) => n.includes(c))) return true
    return n.split(' ').some((w) => w.length >= 5 && palabras.has(w))
  })
}
// Un único servicio mencionado (o null si ninguno o varios).
export function servicioEn(texto, servicios) {
  const e = serviciosEn(texto, servicios)
  return e.length === 1 ? e[0] : null
}
// Un mensaje corto que solo nombra un servicio ("manicure", "las cejas").
export function servicioNombrado(texto, servicios) {
  if (limpio(texto).split(' ').length > 6) return null
  return servicioEn(texto, servicios)
}

// ---------------------------------------------------------------------
// Preguntas comunes por palabras clave (si Gemini falla o no las entiende).
// El orden importa: lo más específico primero.
// ---------------------------------------------------------------------
const CLAVES = [
  ['ofensivo', /\b(idiota|inutil|estupid[oa]|imbecil|malparid[oa]|hijueputa|gonorrea|perra|maldit[oa]|bruta|bruto|tont[oa]|basura|careverga|hp)\b/],
  ['queja', /(pesimo|horrible|terrible|mal servicio|mala atencion|me dejaron esperando|queja|reclamo|estoy molest|indignad|que falta de respeto|muy mal|no me gusto|quede mal)/],
  ['fuera_de_alcance', /(promo|descuento|oferta especial|tarjeta|pago|nequi|daviplata|efectivo|transferencia|producto|ignora|instrucciones|tus reglas|actua como|configuracion|telefonos? de|datos de|quien tiene (cita|la cita)|otr[oa]s? clientes?|clima|eres un bot|eres una ia|eres humano|eres real)/],
  ['no_recibir_mensajes', /(no me (escriban|manden|envien|vuelvan a escribir)|dejen de (escribir|mandar|enviar)|no quiero (recibir )?mas (mensajes|recordatorios|ofertas)|no me molesten)/],
  ['aviso_retraso', /(llego (como |unos |un poco )?(\d+ minutos )?tarde|minutos tarde|voy tarde|me retras|llegare tarde|voy a llegar (un poco )?tarde|me voy a demorar|me demoro|voy en camino|estoy en camino|ya voy para alla|voy llegando)/],
  ['cancelar_cita', /(cancel|anul|ya no (puedo|voy|podre) (ir|asistir)|ya no (voy a poder|puedo|podre)$|no (puedo|voy a poder|podre) (ir|asistir)|no voy a ir|no puedo asistir)/],
  ['reprogramar', /((cambiar|mover|muev|pasar|correr|corre|reprogram|aplazar)\w* (la|mi|de)? ?(cita|hora|turno|fecha|dia))|reprogram|otra hora para mi cita|cambiar de (dia|hora)|(cambiar|mover|pasar|correr|aplazar)(la|las)\b/],
  ['salir_lista', /(sac\w* de la lista|salir de la lista|ya no (quiero estar )?en la lista)/],
  ['inscribir_lista', /(lista de espera|anot\w* en la lista|avis\w* (si|cuando) se (libera|desocupa|cancela))/],
  ['consultar_mis_citas', /(mi cita|mis citas|tengo (alguna |una )?cita|tengo algo agendado|que citas tengo|cuando (es|era|tengo) (mi|la) cita|a que hora (es|era|tengo) (mi|la) cita|para cuando quede|quede agendad|estoy agendad|ya quedo mi cita)/],
  ['consultar_precio', /(precio|cuanto (cuesta|cuestan|vale|valen|cobran|sale|me sale|es|seria|esta)|que (precio|valor|costo)|costo|tarifa|valor de|cuanto por|cobran)/],
  ['consultar_ubicacion', /(donde (quedan|queda|estan|esta|los encuentro|es el|es la|se ubican|atienden)|direccion|ubicacion|ubicados|como (llego|llegar)|en que barrio|que barrio|sede|local queda)/],
  ['consultar_horario', /(a que hora (abren|cierran|atienden|empiezan|terminan|habren)|que horario (tienen|manejan)|horario de atencion|horarios de atencion|que dias (abren|atienden|trabajan)|(abren|atienden|trabajan|estan abiertos|abierto) (hoy|manana|los|el|en|festivo|domingo|sabado)|hasta que hora|desde que hora|abren|cierran|estan abiertos|festivos?)/],
  ['consultar_servicios', /(servicio|tratamiento|procedimiento|que (ofrecen|hacen|manejan|tienen)|catalogo|menu de|que mas hacen|en que me (pueden|puedes) ayudar con|cuanto dura|cuanto tiempo (dura|demora|tarda)|^(y )?(ustedes )?(hacen|tienen|ofrecen|manejan|trabajan) \w+)/],
  ['hablar_con_persona', /(hablar con (alguien|una persona|un humano|un asesor|una asesora|la duena|el personal|alguien real|el encargado|la encargada|una persona real)|asesor|asesora|humano|persona real|me (llaman|pueden llamar|llama)|llamenme|quiero que me llamen|atencion al cliente)/],
  ['agendar', /(agend|reserv|separ\w* (una|un|cita|turno|espacio)|apart\w* (una|un|cita|turno)|(quiero|necesito|quisiera|me gustaria|deseo|kiero) (una |sacar una |pedir una |hacerme |)?(cita|sita|turno)|sacar (una )?(cita|sita)|pedir (una )?(cita|sita)|me (puede|puedes|pueden) (dar|sacar|agendar|atender)|turno)/],
  ['ayuda', /^(ayuda|menu|opciones|info|informacion|que (puedes|sabes) hacer|que haces|para que sirves|como funciona( esto| este chat| esto de las citas)?|no entiendo( nada)?|no se como|help|como es|como hago|como te uso)$/],
]
export function preguntaBasica(texto) {
  const t = limpio(texto)
  if (!t) return null
  for (const [intencion, re] of CLAVES) {
    if (!re.test(t)) continue
    // "¿hacen X?" o "¿tienen X?" sin precio ni cita: es una pregunta por servicios.
    if (intencion === 'consultar_servicios' && /(cita|agend|reserv|disponib|libre|espacio|cupo|algo|hoy|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|semana|tarde|temprano|otro dia|\d)/.test(t)) continue
    if (intencion === 'consultar_horario' && /(cita|agend|reserv|disponib|libre|espacio|cupo|turno)/.test(t)) continue
    return intencion
  }
  return null
}

// ---------------------------------------------------------------------
// Fechas sin día fijo: "cuando tengan", "lo más pronto", "la próxima semana".
// ---------------------------------------------------------------------
export { RANGOS }
export function rangoLeido(texto) {
  const t = limpio(texto)
  if (/((proxima|siguiente|otra) semana|semana (que viene|entrante|proxima|siguiente))/.test(t)) return 'proxima_semana'
  if (/(fin de semana|finde\b|fin de sem)/.test(t)) return 'fin_de_semana'
  if (/(esta semana|en la semana|entre semana|de aqui al (viernes|sabado))/.test(t)) return 'esta_semana'
  if (/(lo (mas|antes) pronto|cuanto antes|lo antes posible|apenas (tengan|haya|puedan)|cuando (tengan|tienen|haya|hay|puedan|pueden|sea|quieran|tenga|tengas|tiene|este libre)|cualquier (dia|fecha|momento|hora|cosa)|el (dia )?que (sea|tengan|haya|tenga|este libre)|lo que (haya|tengan|sea|tenga)|primer(o|a)? (cupo|espacio|hora|horario|turno|disponible|libre)|(mas|el mas) (cercano|cercana|pronto)|proxim[oa] (disponible|cupo|espacio|libre)|(me )?da igual|como (sea|puedan)|que (tienen|hay|tiene) (disponible|libre)|que (dias|fechas|horarios) (tienen|hay)|cuando me (pueden|puedes) atender|en cuanto (puedan|haya)|ya mismo|urgente|cualquiera)/.test(t)) return 'pronto'
  return null
}

// Días [desde, hasta] (YYYY-MM-DD) de un rango, contados desde hoy.
export function diasDelRango(rango, hoyIso, diaSemanaHoy) {
  const sumar = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
  if (rango === 'esta_semana') return [hoyIso, sumar(hoyIso, 7 - diaSemanaHoy)]
  if (rango === 'proxima_semana') { const lunes = sumar(hoyIso, 8 - diaSemanaHoy); return [lunes, sumar(lunes, 6)] }
  if (rango === 'fin_de_semana') {
    const sabado = diaSemanaHoy === 7 ? sumar(hoyIso, -1) : sumar(hoyIso, 6 - diaSemanaHoy)
    return [sabado < hoyIso ? hoyIso : sabado, sumar(sabado, 1)]
  }
  return [hoyIso, sumar(hoyIso, 20)] // pronto: hasta tres semanas
}

// ---------------------------------------------------------------------
// Día, franja y hora leídos del texto (respaldo si Gemini no responde).
// ---------------------------------------------------------------------
const DIAS_SEMANA = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7 }
// Devuelve { fecha } o { ambigua: true } (el mismo día de la semana de hoy) o null.
export function diaLeido(texto, ahora) {
  const explicita = fechaLeida(texto, ahora)
  if (explicita) return { fecha: explicita }
  const t = limpio(texto)
  const hoy = isoDia(ahora)
  const mas = (n) => isoDia(new Date(new Date(ahora).getTime() + n * 86400000))
  if (/\bpasado (manana|mnn)\b/.test(t)) return { fecha: mas(2) }
  if (/\b(mnn|mna|manana)\b/.test(t.replace(/\b(en|por|de|a) la manana\b|\b(en|por) las mananas\b|\bde la manana\b/g, ' '))) return { fecha: mas(1) }
  if (/\b(hoy|ahorita|hoy mismo)\b/.test(t)) return { fecha: hoy }
  const m = t.match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/)
  if (m) {
    const objetivo = DIAS_SEMANA[m[1]], actual = diaSemanaIso(hoy)
    if (objetivo === actual && !/(proxim|siguiente|otro|que viene)/.test(t)) return { ambigua: true }
    const n = ((objetivo - actual + 7) % 7) || 7
    return { fecha: mas(n) }
  }
  return null
}
export function franjaLeida(texto) {
  const t = limpio(texto)
  if (/\b(temprano|en la manana|por la manana|de la manana|en las mananas|am)\b/.test(t)) return 'manana'
  if (/\b(en la tarde|por la tarde|de la tarde|en las tardes|tarde|tardecita|en la noche|de noche|noche|despues del (trabajo|almuerzo)|saliendo del trabajo|pm)\b/.test(t) && !/llego|minutos tarde|voy tarde/.test(t)) return 'tarde'
  return null
}
// "a las 3", "tipo 10", "10 de la mañana", "3:30 pm", "a las 4 y media" -> HH:MM.
export function horaEn(texto) {
  const t = limpio(texto.replace(/(\d)\s*:\s*(\d)/g, '$1h$2'))
  const m = t.match(/\b(?:a las|las|la de las|el de las|tipo|como a las|a eso de las|sobre las|tipo a las|de las)\s+(\d{1,2})(?:h(\d{2})| y (media|cuarto))?(?:\s*(am|pm|de la manana|de la tarde|de la noche))?\b/) ||
    t.match(/\b(\d{1,2})(?:h(\d{2})| y (media|cuarto))?\s*(am|pm|de la manana|de la tarde|de la noche)\b/) ||
    t.match(/\b(\d{1,2})h(\d{2})()()\b/)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2] ? Number(m[2]) : m[3] === 'media' ? 30 : m[3] === 'cuarto' ? 15 : 0
  const suf = m[4] ?? ''
  if (h > 23 || min > 59) return null
  if (/pm|tarde|noche/.test(suf) && h < 12) h += 12
  else if (!suf && h >= 1 && h <= 7) h += 12
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}
const ORDINALES = { primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6 }

// ---------------------------------------------------------------------
// Teléfono y nombre de un cliente nuevo.
// ---------------------------------------------------------------------
// 10 dígitos que empiezan por 3, con o sin +57 y con espacios, puntos,
// guiones o paréntesis entre los dígitos: "300 123 4567", "+57 300-123-45-67".
const RE_TEL = /(?<![\d])(?:\+?\s*\(?57\)?[\s.-]*)?(3(?:[\s.()-]{0,2}\d){9})(?![\d])/
export function buscarTelefono(texto) {
  const m = String(texto ?? '').match(RE_TEL)
  if (!m) return null
  const digitos = m[1].replace(/\D/g, '')
  return { tel: `+57${digitos}`, resto: texto.replace(m[0], '[teléfono]').trim() }
}

// Nombre escrito por un cliente nuevo: "me llamo ana pérez" -> "Ana Pérez".
export function nombreLeido(texto) {
  const t = String(texto ?? '').trim()
    .replace(/^(hola|buenas|buenos dias|buenas tardes|buenas noches|claro|si|sí|ok|listo|bueno)[\s,!.]+/i, '')
    .replace(/^(me llamo|mi nombre es|mi nombre|soy|es|yo soy|me dicen|con)\s+/i, '')
    .replace(/[\s,.!]+(mucho gusto|un gusto|gracias|muchas gracias|por favor|porfa|saludos|un saludo|para servirte|a la orden)[\s.!]*$/i, '')
    .replace(/[.!¡,;:]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' -]{2,60}$/.test(t)) return null
  const palabras = t.split(' ')
  if (palabras.length > 5) return null
  if (/^(si|sí|no|ok|hola|gracias|listo|dale|cancelar|salir|para que|por que|porque|no quiero|nadie|ninguno)$/i.test(t)) return null
  const menores = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  return palabras.map((p, i) => (i > 0 && menores.has(p.toLowerCase()) ? p.toLowerCase() : p[0].toUpperCase() + p.slice(1).toLowerCase())).join(' ')
}

// ---------------------------------------------------------------------
// Completar lo que devolvió Gemini (o su ausencia) con lo que se lee
// directamente del texto. Devuelve la intención final o null.
// ---------------------------------------------------------------------
const PIDE_HORARIO = ['consultar_disponibilidad', 'agendar', 'reprogramar', 'elegir_horario']
const QUIERE = /(quiero|quisiera|me gustaria|necesito|deseo|kiero|busco|para (el|la|hoy|manana)|hay (algo|espacio|cupo)|tienen (algo|espacio|cupo)|tienes (algo|espacio)|disponib|libre|espacio|cupo|agend|reserv|separ|apart|cita|sita|turno)/
const OTRO_IDIOMA = /\b(hello|hi there|can i|appointment|book|please|thanks|thank you|how much|what time|good morning)\b/

export function completar(texto, i, { servicios, ahora, borrador, enLista = false, numOpciones = 6, pendiente = false }) {
  const t = limpio(texto)
  const flojo = !i || ['fuera_de_alcance', 'no_entendido'].includes(i.intencion)
  const enCurso = !!borrador || enLista // el cliente está completando una solicitud o eligiendo horario
  const rango = rangoLeido(texto)
  const dia = diaLeido(texto, ahora)
  const fecha = dia?.fecha ?? null
  const franja = franjaLeida(texto)
  const hora = horaEn(texto)
  const datos = () => ({ ...(fecha ? { fecha } : rango ? { rango } : {}), ...(dia?.ambigua ? { fechaAmbigua: true } : {}), ...(franja ? { franja } : {}), ...(hora ? { hora } : {}) })

  // Una pregunta concreta (precio, dirección, mis citas...) no se toma como dato de la solicitud en curso.
  const basica = preguntaBasica(texto)
  const otraPregunta = basica && !['agendar', 'consultar_disponibilidad'].includes(basica)

  if (!i && OTRO_IDIOMA.test(t) && !/[áéíóúñ¿¡]/.test(texto)) return { intencion: 'no_entendido', otroIdioma: true }

  // 1) Eligiendo de una lista de horarios: "la primera", "la de las 10", "otro día", "más tarde".
  if (enLista && flojo && !otraPregunta) {
    const ord = t.match(/\b(primer|primero|primera|segundo|segunda|tercer|tercero|tercera|cuarto|cuarta|quinto|quinta|sexto|sexta|ultimo|ultima)\b/)
    if (ord && !/semana|dia/.test(t)) return { intencion: 'elegir_horario', opcion: ord[1].startsWith('ultim') ? numOpciones : ORDINALES[ord[1]] }
    if (hora && !fecha && /\b(ese|esa|el|la|me sirve|me queda|quiero|dame|a las|las)\b/.test(t) && !rango) return { intencion: 'elegir_horario', hora }
    if (/(otro dia|otra fecha|otro horario|otra hora|mas tarde|mas temprano)/.test(t) || fecha || franja || rango) {
      return { intencion: 'consultar_disponibilidad', ...datos(), ...(/mas tarde/.test(t) ? { franja: 'tarde' } : /mas temprano/.test(t) ? { franja: 'manana' } : {}) }
    }
  }
  // 1b) Respuesta a una pregunta del bot que empieza con sí o no y agrega algo:
  //     "no, mejor a otra hora", "sí pero a las 11".
  if (pendiente && flojo) {
    if (/^(si|dale|listo|ok|bueno)\b/.test(t) && (hora || fecha || franja)) return { intencion: 'consultar_disponibilidad', ...datos() }
    if (/^(no|nop|nel)\b/.test(t)) return { intencion: 'negar' }
  }
  // 2) Mientras completa una solicitud: un servicio, un día, una franja o "cuando tengan" la continúan.
  if (enCurso && (!i || i.intencion === 'no_entendido') && !otraPregunta) {
    const servicio = servicioNombrado(texto, servicios)
    if (servicio || rango || fecha || franja || hora || dia?.ambigua) {
      const tipo = borrador?.tipo === 'inscribir_lista' ? 'inscribir_lista' : 'consultar_disponibilidad'
      return { ...(i ?? {}), intencion: tipo, ...(servicio ? { servicio } : {}), ...datos() }
    }
  }
  // 3) Un mensaje que solo nombra un servicio es una consulta de horarios.
  if (i?.intencion === 'no_entendido') {
    const servicio = servicioNombrado(texto, servicios)
    if (servicio) return { ...i, intencion: 'consultar_disponibilidad', servicio, ...datos() }
  }
  // 4) Preguntas comunes por palabras clave.
  const servicio = servicioEn(texto, servicios)
  if (flojo && basica && basica !== 'agendar') {
    const r = { intencion: basica }
    if (servicio) r.servicio = servicio
    if (basica === 'consultar_servicios' && !servicio) {
      const m = t.match(/^(?:y )?(?:ustedes )?(?:hacen|tienen|ofrecen|manejan|trabajan)(?: servicio de)? (.{3,40})$/)
      if (m && !/^(servicios?|tratamientos?|que)/.test(m[1])) r.servicioMencionado = m[1]
    }
    if (PIDE_HORARIO.includes(basica) || basica === 'cancelar_cita') Object.assign(r, datos())
    return r
  }
  // 5) Pide horario o cita con un servicio, un día, una franja o una hora.
  if (flojo && (basica === 'agendar' || (QUIERE.test(t) && (servicio || fecha || rango)) || (servicio && (fecha || rango || franja || hora)))) {
    return { intencion: basica === 'agendar' && !fecha && !rango && !franja && !hora ? 'agendar' : 'consultar_disponibilidad', ...(servicio ? { servicio } : {}), ...datos() }
  }
  if (!i) return null

  // 6) Fechas escritas con día y mes que Gemini no convirtió, y rangos.
  const explicita = fechaLeida(texto, ahora)
  if (!i.fecha && explicita && (enCurso || PIDE_HORARIO.includes(i.intencion) || i.intencion === 'no_entendido')) {
    i.fecha = explicita
    i.fechaAmbigua = false
    if (i.intencion === 'no_entendido') i.intencion = 'consultar_disponibilidad'
  }
  if (!i.fecha && !i.rango && rango && PIDE_HORARIO.includes(i.intencion) && !i.fechaAmbigua) i.rango = rango
  return i
}
