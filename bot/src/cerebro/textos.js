// Textos fijos del bot (RC-01 a RC-05): español, trato de "tú", mensajes
// cortos, sin códigos internos, un solo emoji al confirmar.
import { fechaHora, diaLargo, hora12, NOMBRES_DIAS } from './fechas.js'

export const OK = '✅'

export const franjaTexto = (f) => ({ manana: 'en la mañana', tarde: 'en la tarde', cualquiera: 'a cualquier hora' })[f ?? 'cualquiera']
export const diasTexto = (dias) => (dias?.length ? ` los ${dias.map((d) => NOMBRES_DIAS[d]).join(', ')}` : '')
export const listaServicios = (servicios) => {
  const n = servicios.map((s) => s.nombre)
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0]
}
// Cierra la frase sin duplicar el punto de "a. m." o "p. m.".
const conPunto = (t) => (t.endsWith('.') ? t : `${t}.`)
const primerNombre = (nombre) => String(nombre ?? '').split(' ')[0]

export const T = {
  queHago: 'Puedo ayudarte a confirmar o cancelar tus citas, consultar horarios, agendar y anotarte en la lista de espera.',
  bienvenida: (negocio) =>
    `Hola, soy el asistente virtual de ${negocio}. Puedo ayudarte a consultar horarios, agendar, anotarte en la lista de espera y confirmar o cancelar tus citas. ¿En qué te ayudo?\nSi ya eres cliente, escríbeme tu número de celular y por aquí te llegarán tus recordatorios.`,
  pedirTelefono: 'Para hacerlo necesito tu número de celular (10 dígitos, por ejemplo 3001234567). Así también te llegan por aquí los recordatorios de tus citas.',
  noVinculado: 'Este chat no está vinculado a ningún número.',
  vinculado: (cliente) => `Listo, ${primerNombre(cliente.nombre)}. Este chat quedó vinculado a tu número; por aquí te llegarán tus recordatorios y ofertas.`,
  registrado: (cliente) => `Gracias, ${primerNombre(cliente.nombre)}. Quedó tu registro con este número; por aquí te llegarán tus recordatorios.`,
  ayuda: `Puedo ayudarte a:\n• confirmar o cancelar una cita\n• consultar horarios y agendar\n• anotarte o sacarte de la lista de espera\n• no recibir más mensajes\nEscríbeme con tus palabras, por ejemplo: «¿tienen algo el viernes en la tarde para manicure?».\n/salir desvincula este chat.`,
  saludo: (nombre) => `Hola, ${primerNombre(nombre)}. ${'Puedo ayudarte a confirmar o cancelar tus citas, consultar horarios, agendar y anotarte en la lista de espera.'} ¿Qué necesitas?`,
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
  queServicio: (servicios) => `¿Qué servicio te interesa? Tenemos ${listaServicios(servicios)}.`,
  servicioNoExiste: (mencionado, servicios) => `No tenemos «${mencionado}». Nuestros servicios son ${listaServicios(servicios)}. ¿Cuál te interesa?`,
  queDia: (servicio) => `¿Para qué día quieres ${servicio.toLowerCase()}?`,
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
