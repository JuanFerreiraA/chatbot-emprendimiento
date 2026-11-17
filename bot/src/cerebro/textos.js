// Textos fijos del bot (RC-01 a RC-05): español, trato de "tú", mensajes
// cortos, sin códigos internos, un solo emoji al confirmar.
import { fechaHora, diaLargo, hora12, hhmmA12, NOMBRES_DIAS } from './fechas.js'

export const OK = '✅'

export const franjaTexto = (f) => ({ manana: 'en la mañana', tarde: 'en la tarde', cualquiera: 'a cualquier hora' })[f ?? 'cualquiera']
export const diasTexto = (dias) => (dias?.length ? ` los ${dias.map((d) => NOMBRES_DIAS[d]).join(', ')}` : '')
export const listaServicios = (servicios) => {
  const n = servicios.map((s) => s.nombre)
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0]
}
// Cierra la frase sin duplicar el punto de "a. m." o "p. m.".
const conPunto = (t) => (t.endsWith('.') ? t : `${t}.`)
const duracionTexto = (min) => (min % 60 === 0 ? `${min / 60} ${min === 60 ? 'hora' : 'horas'}` : min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`)
// "de lunes a sábado" si los días son seguidos; si no, "lunes, miércoles y viernes".
export function diasAtencionTexto(dias) {
  const d = [...dias].sort((a, b) => a - b)
  const seguidos = d.every((x, i) => i === 0 || x === d[i - 1] + 1)
  if (d.length > 2 && seguidos) return `de ${NOMBRES_DIAS[d[0]]} a ${NOMBRES_DIAS[d.at(-1)]}`
  const n = d.map((x) => NOMBRES_DIAS[x])
  return `los ${n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0]}`
}
export const pesos = (v) => `$${Math.round(Number(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
export const rangoTexto = (r) => ({ pronto: '', esta_semana: ' esta semana', proxima_semana: ' la próxima semana', fin_de_semana: ' este fin de semana' })[r] ?? ''
const primerNombre = (nombre) => String(nombre ?? '').split(' ')[0]

export const T = {
  queHago: 'Puedo ayudarte a confirmar o cancelar tus citas, consultar horarios, agendar y anotarte en la lista de espera.',
  bienvenida: (negocio) =>
    `Hola, soy el asistente virtual de ${negocio}. Puedo contarte nuestros servicios y precios, mostrarte horarios libres, agendar, y confirmar, cambiar o cancelar tus citas. ¿En qué te ayudo?\nSi ya eres cliente, escríbeme tu número de celular y por aquí te llegarán tus recordatorios.`,
  sinAsistenteSinCliente: 'En este momento no pude entender tu mensaje. Si quieres, una persona del equipo te escribe por aquí: envíame tu número de celular (10 dígitos, por ejemplo 3001234567). También puedes intentarlo de nuevo en un momento.',
  pedirTelefono: 'Para hacerlo necesito tu número de celular (10 dígitos, por ejemplo 3001234567). Así también te llegan por aquí los recordatorios de tus citas.',
  noVinculado: 'Este chat no está vinculado a ningún número.',
  vinculado: (cliente) => `Listo, ${primerNombre(cliente.nombre)}. Este chat quedó vinculado a tu número; por aquí te llegarán tus recordatorios y ofertas.`,
  pedirNombre: 'Gracias. Ese número todavía no está registrado con nosotros. ¿Cómo te llamas? Escríbeme tu nombre y apellido.',
  nombreNoValido: 'No alcancé a tomar tu nombre. Escríbelo solo con letras, por ejemplo: María Gómez.',
  registrado: (cliente) => `Gracias, ${primerNombre(cliente.nombre)}. Quedó tu registro con este número; por aquí te llegarán tus recordatorios.`,
  ayuda: `Puedo ayudarte a:\n• ver nuestros servicios, precios y horario\n• consultar horarios libres y agendar\n• ver, cambiar, confirmar o cancelar tus citas\n• anotarte o sacarte de la lista de espera\n• no recibir más mensajes\nEscríbeme con tus palabras, por ejemplo: «¿tienen algo el viernes en la tarde para manicure?».\n/salir desvincula este chat.`,
  saludo: (nombre) => `Hola, ${primerNombre(nombre)}. Puedo mostrarte horarios libres, agendar, y confirmar, cambiar o cancelar tus citas. ¿Qué necesitas?`,
  gracias: 'Con gusto. Aquí estoy si necesitas algo más.',
  queNecesitas: '¿En qué te puedo ayudar?',
  soloTexto: 'Por ahora solo entiendo mensajes de texto. ¿Me lo escribes, por favor?',
  soloEspanol: 'Por ahora solo puedo atenderte en español. ¿Me escribes en español, por favor?',
  noEntendi: 'No te entendí bien. ¿Me lo dices de otra forma? Por ejemplo: «quiero una limpieza facial el viernes en la tarde».',
  ofensivo: 'Estoy para ayudarte con tus citas. ¿En qué te puedo ayudar?',
  fueraAlcance: 'Para eso te ayuda mejor una persona del equipo. ¿Quieres que le pase tu mensaje?',
  derivado: 'Le paso tu mensaje a una persona del equipo; te escribirán por aquí.',
  derivadaEspera: 'Una persona del equipo ya tiene tu mensaje y te escribirá por aquí.',
  sinGemini: 'Le paso tu mensaje a una persona del equipo; te escribirán por aquí.',
  errorSistema: 'Tuve un problema para hacer eso; ya le avisé al equipo.',
  noCambio: 'Entendido, no hice ningún cambio.',
  ningunCambioMas: 'Entendido. ¿Te ayudo con algo de tus citas?',
  confirmarSiNo: 'Responde sí o no, por favor.',
  segunda: (txt) => `También mencionaste: «${txt}». Cuando terminemos con esto, escríbemelo y te ayudo.`,

  // Servicios y fechas
  servicios: (negocio, servicios) =>
    `En ${negocio} ofrecemos:\n${servicios.map((x) => `• ${x.nombre} (${duracionTexto(x.duracion_minutos)})`).join('\n')}\n¿Te muestro los horarios disponibles para alguno?`,
  horarioAtencion: (cfg) => {
    const h = (t) => hhmmA12(String(t).slice(0, 5))
    const descanso = cfg.inicio_descanso && cfg.fin_descanso ? `, con descanso de ${h(cfg.inicio_descanso)} a ${h(cfg.fin_descanso)}` : ''
    return `${conPunto(`Atendemos ${diasAtencionTexto(cfg.dias_atencion)}, de ${h(cfg.hora_apertura)} a ${h(cfg.hora_cierre)}${descanso}`)} ¿Quieres que te ayude a agendar una cita?`
  },
  queServicio: (servicios) => `¿Qué servicio te interesa? Tenemos ${listaServicios(servicios)}.`,
  servicioNoExiste: (mencionado, servicios) => `Por ahora no ofrecemos ${mencionado.toLowerCase()}. Nuestros servicios son ${listaServicios(servicios)}. ¿Te interesa alguno?`,
  queDia: (servicio) => `¿Para qué día quieres ${servicio.toLowerCase()}? Si te da igual el día, escríbeme «lo más pronto» y te muestro los primeros horarios libres.`,
  horariosProximos: (servicio, lista, rango, hayMas) =>
    `Estos son los primeros horarios libres para ${servicio.toLowerCase()}${rangoTexto(rango)}:\n${lista.map((h, i) => `${i + 1}) ${diaLargo(h)}, ${hora12(h)}`).join('\n')}\nEscribe el número del que prefieras.${hayMas ? ' Si buscas otro día o franja, dímelo.' : ''}`,
  sinCupoRango: (servicio, rango, franja) =>
    `No encontré cupo para ${servicio.toLowerCase()}${rangoTexto(rango) || ' en las próximas tres semanas'}${franja && franja !== 'cualquiera' ? ` ${franjaTexto(franja)}` : ''}. ¿Quieres que te anote en la lista de espera para ${servicio.toLowerCase()} ${franjaTexto(franja)}? Te escribo apenas se libere un espacio.`,
  servicioSi: (x) => `Sí, hacemos ${x.nombre.toLowerCase()}: cuesta ${pesos(x.precio)} y dura ${duracionTexto(x.duracion_minutos)}. ¿Te muestro los horarios disponibles?`,
  precio: (x) => `${x.nombre} cuesta ${pesos(x.precio)} y dura ${duracionTexto(x.duracion_minutos)}. ¿Te muestro los horarios disponibles?`,
  precios: (servicios) => `Estos son nuestros precios:\n${servicios.map((x) => `• ${x.nombre}: ${pesos(x.precio)} (${duracionTexto(x.duracion_minutos)})`).join('\n')}\n¿Te muestro los horarios disponibles para alguno?`,
  ubicacion: (direccion) => `Estamos en ${conPunto(direccion.trim())} ¿Te ayudo a agendar una cita?`,
  ubicacionSinDato: 'La dirección exacta te la comparte una persona del equipo. ¿Quieres que le pase tu mensaje para que te escriban?',
  tusCitas: (citas) => citas.length === 1
    ? `Tu próxima cita es ${citas[0].servicios?.nombre.toLowerCase()} el ${conPunto(fechaHora(citas[0].inicio))} Si quieres cambiarla o cancelarla, dímelo.`
    : `Estas son tus próximas citas:\n${citas.map((c) => `• ${c.servicios?.nombre} el ${fechaHora(c.inicio)}`).join('\n')}\nSi quieres cambiar o cancelar alguna, dímelo.`,
  sinCitasAgendar: 'No tienes citas próximas. ¿Quieres que te ayude a agendar una?',
  retraso: 'Gracias por avisar. Ya le pasé el aviso al equipo; te escribirán por aquí si hace falta.',
  deAcuerdo: 'Listo. Aquí estoy si necesitas algo más.',
  risa: '😊 ¿Te ayudo con algo de tus citas?',
  pregunta: '¿En qué te puedo ayudar? Puedo mostrarte horarios, agendar, cambiar o cancelar tus citas.',
  fechaAmbigua: (hoy) => `¿Te refieres a hoy, ${diaLargo(hoy)}, o al de la próxima semana?`,
  fechaPasada: 'Esa fecha ya pasó. ¿Para qué día lo quieres?',
  noAtendemos: (dia, diasAtencion) => `El ${dia} no atendemos (atendemos ${diasAtencion}). ¿Qué otro día te sirve?`,
  fueraHorario: (apertura, cierre) => `Atendemos de ${apertura} a ${cierre}.`,
  enDescanso: (inicio, fin) => `De ${inicio} a ${fin} el centro está cerrado por descanso.`,
  horaOcupada: (hhmm) => `A las ${hhmm} no hay espacio.`,
  horarios: (servicio, dia, lista, hayMas) =>
    `Para ${servicio.toLowerCase()} el ${dia} tengo estos horarios:\n${lista.map((h, i) => `${i + 1}) ${hora12(h)}`).join('\n')}\nEscribe el número del que prefieras.${hayMas ? '\nHay más horarios; si prefieres otra franja, dímelo.' : ''}`,
  sinCupo: (servicio, dia, franja) =>
    `No tengo cupo para ${servicio.toLowerCase()} el ${dia} ${franjaTexto(franja)}. ¿Quieres que te anote en la lista de espera para ${servicio.toLowerCase()} ${franjaTexto(franja)}? Te escribo apenas se libere un espacio.`,
  sinCupoReprogramar: (dia) => `No tengo espacio el ${dia}. ¿Qué otro día te sirve?`,
  opcionInvalida: (n) => `Escribe un número del 1 al ${n}, por favor.`,
  preguntaAgendar: (servicio, inicio) => `¿Te agendo ${servicio.toLowerCase()} el ${fechaHora(inicio)}?`,
  preguntaReprogramar: (servicio, viejo, nuevo) => `¿Cambio tu cita de ${servicio.toLowerCase()} del ${fechaHora(viejo)} al ${fechaHora(nuevo)}?`,
  agendada: (servicio, inicio) => `¡Listo! ${OK} Te agendé ${servicio.toLowerCase()} el ${conPunto(fechaHora(inicio))}`,
  reprogramada: (servicio, nuevo, viejo) => `¡Listo! ${OK} Tu cita de ${servicio.toLowerCase()} quedó para el ${conPunto(fechaHora(nuevo))} Cancelé la del ${conPunto(fechaHora(viejo))}`,
  horarioSeOcupo: 'Ese horario se acaba de ocupar.',
  fueraDeHorarioBD: 'Ese horario queda fuera de nuestro horario de atención.',
  noAgende: 'Entendido, no agendé nada. Si quieres, te busco otro horario u otro día.',

  // Citas
  sinCitas: 'No tienes citas próximas.',
  cualCita: (accion, citas) =>
    `¿Cuál cita quieres ${accion}?\n${citas.map((c, i) => `${i + 1}) ${c.servicios?.nombre} el ${fechaHora(c.inicio)}`).join('\n')}`,
  preguntaCancelar: (servicio, inicio) => `¿Cancelo tu cita de ${servicio.toLowerCase()} del ${fechaHora(inicio)}?`,
  cancelada: (servicio, inicio) => `Listo, cancelé tu cita de ${servicio.toLowerCase()} del ${conPunto(fechaHora(inicio))} ¿Quieres que te busque otro día?`,
  canceladaRecordatorio: (servicio, inicio) => `Gracias por avisarnos. Cancelé tu cita de ${servicio.toLowerCase()} del ${conPunto(fechaHora(inicio))} ¿Quieres que te busque otro día?`,
  diaParaCambiar: (servicio, inicio) => `¿Para qué día quieres pasar tu cita de ${servicio.toLowerCase()} del ${fechaHora(inicio)}?`,
  confirmada: (servicio, inicio) => `¡Listo! ${OK} Tu cita de ${servicio.toLowerCase()} del ${fechaHora(inicio)} queda confirmada.`,
  yaNoPendiente: 'Esa cita ya no está pendiente; no hice cambios.',
  yaRegistrado: (txt) => `Eso ya quedó registrado: ${txt}`,

  // Ofertas
  ofertaRechazada: 'Entendido, conservas tu lugar en la lista de espera.',
  tardiaNo: 'Entendido.',
  ofertaYaNo: 'Esa oferta ya no está pendiente.',

  // Lista de espera
  queFranja: (servicio) => `¿En qué franja te sirve ${servicio.toLowerCase()}: en la mañana, en la tarde o a cualquier hora?`,
  preguntaInscribir: (servicio, franja, dias) => `¿Te anoto en la lista de espera de ${servicio.toLowerCase()} ${franjaTexto(franja)}${diasTexto(dias)}?`,
  preguntaCambiarFranja: (servicio, franja, dias) => `¿Cambio tu inscripción de ${servicio.toLowerCase()} a ${franjaTexto(franja)}${diasTexto(dias)}?`,
  inscrito: (servicio, franja, dias, vigencia) =>
    `Listo, te anoté en la lista de espera de ${servicio.toLowerCase()} ${franjaTexto(franja)}${diasTexto(dias)}. Te escribo apenas se libere un espacio. La inscripción dura ${vigencia} días y puedes salir cuando quieras.`,
  inscripcionActualizada: (servicio, franja, dias) => `Listo, actualicé tu inscripción de ${servicio.toLowerCase()}: ahora ${franjaTexto(franja)}${diasTexto(dias)}.`,
  noInscribo: 'Entendido, no te anoto. Si quieres, te busco otro día u otra franja.',
  noEstasEnLista: 'No estás en la lista de espera.',
  preguntaSalir: (servicios) => `¿Te saco de la lista de espera de ${servicios}?`,
  salioLista: (servicios) => `Listo, te saqué de la lista de espera de ${servicios}.`,

  // Exclusión y vínculo
  preguntaExcluir: 'Si confirmas, no volverás a recibir recordatorios ni ofertas de nuestra parte. ¿Confirmas?',
  excluido: 'Listo. No volverás a recibir recordatorios ni ofertas de nuestra parte. Si necesitas algo, puedes escribirnos cuando quieras.',
  yaExcluido: 'Ya estás en la lista de exclusión: no te enviamos recordatorios ni ofertas.',
  preguntaSalirChat: 'Si desvinculo este chat, dejarás de recibir recordatorios y ofertas por Telegram. ¿Lo desvinculo?',
  desvinculado: 'Listo, desvinculé este chat. Ya no recibirás recordatorios ni ofertas por aquí. Escribe /start si quieres volver a vincularlo.',
}
