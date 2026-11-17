// Cerebro del bot: entiende el mensaje, aplica las Reglas de conversación
// (RC) y llama a la base de datos. No sabe nada de Telegram: recibe texto y
// devuelve los textos a responder. Así, pasar a WhatsApp solo cambia el conector.
import { T, franjaTexto, diasTexto } from './textos.js'
import { fechaHora, diaLargo, isoDia, instante, diaDeIso, diaSemanaIso, hhmmA12, horaHHMM, NOMBRES_DIAS, partes } from './fechas.js'
import { leerCorto, horaLeida } from '../interprete/respaldo.js'
import { normalizar } from '../interprete/esquema.js'
import { log } from '../registro.js'

const MIN = 60 * 1000
const VIGENCIA_ESPERA = 10 * MIN            // RC-20: una pregunta del bot vale 10 minutos
const VIGENCIA_RESUELTO = 30 * MIN           // RC-31: recordar lo ya resuelto
const AVISO_DERIVADA = 60 * MIN              // RC-42: máximo un aviso por hora
const MAX_HORARIOS = 6                       // RC-33
const PENDIENTE = Number.MAX_SAFE_INTEGER    // la pregunta del bot aún no tiene número de mensaje

const vigente = (x, ms) => x && Date.now() - new Date(x.en).getTime() < ms

export function crearCerebro({ repo, interprete }) {
  // =====================================================================
  // Entrada principal: un mensaje de un chat. No se pide ningún código: el
  // asistente responde de una vez y solo pide el celular cuando necesita saber
  // quién es el cliente (agendar, cancelar, lista de espera, pasar al personal).
  // =====================================================================
  async function procesar({ chatId, texto, nombreTelegram, esTexto = true }) {
    const v = await repo.vinculo(chatId)
    const cmd = (texto ?? '').trim().toLowerCase().split(/\s+/)[0]
    let ctx = v.contexto ?? {}
    let cliente = null
    if (v.etapa === 'vinculado') {
      cliente = await repo.clientePorTelefono(v.telefono)
      if (!cliente) {
        // El cliente ya no existe (por ejemplo, se cambió la demo): el chat queda sin vincular.
        await repo.guardarVinculo(chatId, { etapa: 'nuevo', telefono: null, vinculado_en: null, contexto: {} })
        ctx = {}
      } else if (ctx.huella !== cliente.creado_en) ctx = { huella: cliente.creado_en } // la demo se reinició
    }

    const s = { v, chatId, cliente, ctx, texto: texto ?? '', original: texto ?? '', entranteId: null, respuestas: [], motor: false, nombreTelegram }
    if (cliente) s.entranteId = await repo.guardarEntrante(cliente.id, esTexto ? texto : '[mensaje sin texto]')

    try {
      if (!esTexto) s.respuestas.push(T.soloTexto) // RC-47
      else if (cmd === '/start') s.respuestas.push(cliente ? T.saludo(cliente.nombre) : T.bienvenida((await repo.configuracion()).nombre_negocio))
      else if (cmd === '/ayuda' || cmd === '/help') s.respuestas.push(T.ayuda)
      else if (cmd === '/salir') cliente ? preguntar(s, T.preguntaSalirChat, { tipo: 'desvincular' }) : s.respuestas.push(T.noVinculado)
      else {
        // Un celular dentro del mensaje identifica al cliente; el número no se envía a Gemini.
        const t = buscarTelefono(s.texto)
        if (t) {
          // Solo identifica a quien aún no está vinculado: un cliente que menciona otro
          // número (por ejemplo, el de un familiar) no cambia de identidad (/salir para cambiar).
          if (!s.cliente) await identificar(s, t.tel)
          s.texto = t.resto
          if (s.ctx.pendiente && vigente(s.ctx.pendiente, VIGENCIA_ESPERA)) await retomar(s)
          else if (tieneContenido(t.resto)) await conversar(s)
        } else await conversar(s)
      }
    } catch (e) {
      log.error(`Error atendiendo el chat ${chatId}:`, e)
      s.respuestas = [T.errorSistema] // RC-49
      if (s.cliente) try { await repo.derivar(s.cliente.id, 'Error del sistema al atender un mensaje del cliente') } catch {}
    }

    // Con cliente identificado, cada respuesta queda en "mensajes" (RC-50) y la
    // pregunta pendiente del bot toma el número real de su mensaje (RC-30).
    const salientes = s.cliente ? await guardarSalientes(s.cliente.id, s.respuestas) : s.respuestas.map((t) => ({ id: null, texto: t }))
    if (s.ctx.espera && s.ctx.espera.mensajeId === PENDIENTE) s.ctx.espera.mensajeId = salientes.at(-1)?.id ?? 0

    if (s.desvincular) {
      await repo.guardarVinculo(chatId, { etapa: 'nuevo', telefono: null, vinculado_en: null, contexto: {} })
    } else {
      await repo.guardarVinculo(chatId, { contexto: s.ctx, ...(nombreTelegram ? { nombre_telegram: nombreTelegram.slice(0, 80) } : {}) })
    }
    return { clienteId: s.cliente?.id ?? null, salientes, motor: s.motor }
  }

  async function guardarSalientes(clienteId, textos) {
    const lista = []
    for (const texto of textos) lista.push({ id: await repo.guardarSaliente(clienteId, texto), texto })
    return lista
  }

  // =====================================================================
  // Identificación por celular (RC-10 a RC-13, versión sin código)
  // =====================================================================
  // 10 dígitos que empiezan por 3, con o sin +57, espacios, puntos o guiones.
  const RE_TEL = /(?:\+?\s*57[\s.-]*)?(?<!\d)(3\d{2})[\s.-]*(\d{3})[\s.-]*(\d{4})(?!\d)/
  function buscarTelefono(texto) {
    const m = String(texto ?? '').match(RE_TEL)
    return m ? { tel: `+57${m[1]}${m[2]}${m[3]}`, resto: texto.replace(m[0], '[teléfono]').trim() } : null
  }
  const tieneContenido = (t) => normalizar(t.replace('[teléfono]', '')).replace(/[^a-z0-9]/g, '').length >= 4 &&
    !/^(mi )?(numero|celular|cel|telefono)( es)?$/.test(normalizar(t.replace('[teléfono]', '')).replace(/[^a-z ]/g, '').trim())

  async function identificar(s, tel) {
    let cliente = await repo.clientePorTelefono(tel)
    let nuevo = false
    if (!cliente) {
      const nombre = (s.v.nombre_telegram || s.nombreTelegram || 'Cliente de Telegram').slice(0, 80)
      await repo.crearCliente(nombre, tel)
      cliente = await repo.clientePorTelefono(tel)
      nuevo = true
    }
    await repo.liberarTelefono(tel, s.chatId) // un número, un chat: el más reciente
    s.ctx = { ...s.ctx, huella: cliente.creado_en }
    await repo.guardarVinculo(s.chatId, { etapa: 'vinculado', telefono: tel, vinculado_en: new Date().toISOString(), contexto: s.ctx })
    s.cliente = cliente
    if (s.ctx.pendiente?.texto) await repo.guardarEntrante(cliente.id, s.ctx.pendiente.texto)
    s.entranteId = await repo.guardarEntrante(cliente.id, s.original)
    s.respuestas.push(nuevo ? T.registrado(cliente) : T.vinculado(cliente))
    s.motor = true // para entregar de una vez sus recordatorios u ofertas pendientes
    log.info(`Chat ${s.chatId} identificado como ${cliente.nombre} (${cliente.telefono})${nuevo ? ', cliente nuevo' : ''}.`)
  }

  // Si falta saber quién es el cliente, se guarda lo que pidió y se le pide el celular.
  function necesitaCliente(s, pendiente) {
    if (s.cliente) return true
    s.ctx.pendiente = { ...pendiente, texto: s.texto, en: new Date().toISOString() }
    s.respuestas.push(T.pedirTelefono)
    return false
  }

  async function retomar(s) {
    const p = s.ctx.pendiente
    s.ctx.pendiente = null
    await cargar(s)
    if (p.tipo === 'accion') return ejecutar(s, p.accion)
    return despachar(s, p.i)
  }

  // =====================================================================
  // Conversación con un cliente vinculado
  // =====================================================================
  // Datos que necesita la conversación. Sin cliente identificado no hay
  // recordatorios, ofertas ni derivación que consultar.
  async function cargar(s) {
    const { ctx, cliente } = s
    if (ctx.espera && !vigente(ctx.espera, VIGENCIA_ESPERA)) ctx.espera = null
    if (ctx.borrador && !vigente(ctx.borrador, VIGENCIA_ESPERA)) ctx.borrador = null
    if (ctx.pendiente && !vigente(ctx.pendiente, VIGENCIA_ESPERA)) ctx.pendiente = null
    const ahora = await repo.ahora()
    const [cfg, servicios, pend, conv] = await Promise.all([
      repo.configuracion(), repo.servicios(),
      cliente ? repo.pendientes(cliente.id, ahora) : [], cliente ? repo.conversacion(cliente.id) : null,
    ])
    // Lo que el cliente puede estar respondiendo, el más reciente primero (RC-30).
    const esperas = [...pend, ...(ctx.espera ? [ctx.espera] : [])].sort((a, b) => b.mensajeId - a.mensajeId)
    Object.assign(s, { ahora, cfg, servicios, conv, esperas })
  }

  async function conversar(s) {
    await cargar(s)
    const { ctx, cliente, esperas, cfg, servicios, ahora, conv } = s
    const quien = cliente?.telefono ?? `chat ${s.chatId}`
    const derivada = conv?.requiere_personal === true

    // 1) Respuestas cortas: se leen sin LLM.
    let corto = leerCorto(s.texto)
    // "1" o "2" frente a una lista numerada del bot (si es lo más reciente) es un número de opción.
    if (corto?.directo && esperas[0]?.tipo === 'opciones') corto = { tipo: 'numero', n: corto.tipo === 'si' ? 1 : 2 }
    if (corto) {
      if ((corto.tipo === 'numero' || corto.tipo === 'hora') && ctx.espera?.tipo === 'opciones' && !derivada) {
        return elegirOpcion(s, corto.tipo === 'numero' ? { opcion: corto.n } : { hora: horaLeida(corto) })
      }
      if (corto.tipo === 'si' || corto.tipo === 'no') {
        const objetivo = derivada ? esperas.find((e) => ['recordatorio', 'oferta', 'tardia'].includes(e.tipo)) : esperas[0]
        if (objetivo) return responderA(s, objetivo, corto.tipo === 'si')
        if (vigente(ctx.resuelto, VIGENCIA_RESUELTO)) return s.respuestas.push(T.yaRegistrado(ctx.resuelto.texto)) // RC-31
        if (!derivada) return s.respuestas.push(T.queNecesitas)
      }
    }

    // 2) Conversación derivada: el bot no responde texto libre (RC-42).
    if (derivada) {
      if (!s.v.aviso_derivada_en || Date.now() - new Date(s.v.aviso_derivada_en).getTime() > AVISO_DERIVADA) {
        s.respuestas.push(T.derivadaEspera)
        await repo.guardarVinculo(s.chatId, { aviso_derivada_en: new Date().toISOString() })
      }
      return
    }

    // 3) Texto libre: lo interpreta Gemini (o se deriva si no está disponible).
    const i = interprete
      ? await interprete.interpretar(s.texto, { negocio: cfg.nombre_negocio, servicios, ahora, cfg, esperas, borrador: ctx.borrador })
      : null
    if (!i) {
      log.info(`Sin interpretación para ${quien}; se deriva al personal.`)
      return derivar(s, interprete ? 'El asistente no pudo interpretar el mensaje' : 'El asistente automático (Gemini) no está disponible')
    }
    log.info(`${quien} -> ${i.intencion}${i.servicio ? ` · ${i.servicio.nombre}` : ''}${i.fecha ? ` · ${i.fecha}` : ''}${i.hora ? ` ${i.hora}` : ''}${i.franja ? ` · ${i.franja}` : ''}`)

    if (i.otroIdioma) return s.respuestas.push(T.soloEspanol) // RC-02
    if (i.intencion !== 'no_entendido') {
      ctx.noEntendidos = 0
      if (cliente && (conv?.intentos_no_entendidos ?? 0) > 0) await repo.contarNoEntendido(cliente.id, 0)
    }
    if (i.intencion !== 'ofensivo') ctx.ofensas = 0

    await despachar(s, i)
    if (i.segundaIntencion && s.respuestas.length) s.respuestas.push(T.segunda(i.segundaIntencion)) // RC-14
  }

  async function despachar(s, i) {
    const { ctx, esperas, cliente } = s
    switch (i.intencion) {
      case 'afirmar':
      case 'negar': {
        const objetivo = i.referencia ? esperas.find((e) => e.tipo === i.referencia || (i.referencia === 'oferta' && e.tipo === 'tardia')) : esperas[0]
        if (objetivo) return responderA(s, objetivo, i.intencion === 'afirmar')
        if (vigente(ctx.resuelto, VIGENCIA_RESUELTO)) return s.respuestas.push(T.yaRegistrado(ctx.resuelto.texto))
        return s.respuestas.push(T.queNecesitas)
      }
      case 'elegir_horario':
        if (ctx.espera?.tipo === 'opciones') return elegirOpcion(s, i)
        return disponibilidad(s, i, { agendar: true })
      case 'consultar_disponibilidad':
        return disponibilidad(s, i, {})
      case 'agendar':
        return disponibilidad(s, i, { agendar: true })
      case 'reprogramar':
        if (!necesitaCliente(s, { tipo: 'intencion', i })) return
        return elegirCita(s, i, 'reprogramar')
      case 'cancelar_cita': {
        // Respuesta a un recordatorio pendiente: no necesita otra confirmación (RC-21).
        const r = esperas[0]
        if (r?.tipo === 'recordatorio' && (!i.servicio || i.servicio.nombre === r.servicio)) return responderA(s, r, false)
        if (!necesitaCliente(s, { tipo: 'intencion', i })) return
        return elegirCita(s, i, 'cancelar')
      }
      case 'inscribir_lista':
        return inscribir(s, i)
      case 'cambiar_franja':
        if (!necesitaCliente(s, { tipo: 'intencion', i })) return
        return cambiarFranja(s, i)
      case 'salir_lista':
        if (!necesitaCliente(s, { tipo: 'intencion', i })) return
        return salirLista(s, i)
      case 'no_recibir_mensajes':
        if (!necesitaCliente(s, { tipo: 'intencion', i })) return
        if (s.cliente.excluido_en) return s.respuestas.push(T.yaExcluido)
        return preguntar(s, T.preguntaExcluir, { tipo: 'excluir' })
      case 'hablar_con_persona':
        return derivar(s, 'El cliente pidió hablar con una persona')
      case 'queja':
        return derivar(s, 'El cliente tiene una queja o está molesto')
      case 'fuera_de_alcance':
        return preguntar(s, T.fueraAlcance, { tipo: 'derivar', motivo: `Pregunta fuera del alcance del asistente: «${s.texto.slice(0, 200)}»` })
      case 'ofensivo':
        ctx.ofensas = (ctx.ofensas ?? 0) + 1
        if (ctx.ofensas >= 2) return derivar(s, 'Mensajes ofensivos') // RC-46
        return s.respuestas.push(T.ofensivo)
      case 'saludo':
        return s.respuestas.push(s.cliente ? T.saludo(s.cliente.nombre) : T.bienvenida(s.cfg.nombre_negocio))
      case 'agradecimiento':
        return s.respuestas.push(T.gracias)
      default: {
        // RC-18: dos mensajes seguidos sin entender -> personal (RN-29).
        const intentos = (s.cliente ? s.conv?.intentos_no_entendidos ?? 0 : ctx.noEntendidos ?? 0) + 1
        if (intentos >= 2) { ctx.noEntendidos = 0; return derivar(s, 'No se entendieron dos mensajes seguidos') }
        if (s.cliente) await repo.contarNoEntendido(s.cliente.id, intentos)
        else ctx.noEntendidos = intentos
        return s.respuestas.push(T.noEntendi)
      }
    }
  }

  // =====================================================================
  // Respuestas a recordatorios, ofertas y preguntas del bot
  // =====================================================================
  async function responderA(s, e, si) {
    const { cliente } = s
    if (e.tipo === 'recordatorio') {
      await repo.referenciarEntrante(s.entranteId, { cita_id: e.citaId })
      s.motor = true
      if (si) {
        const r = await repo.confirmarCita(e.citaId)
        if (!r?.ok) return s.respuestas.push(T.yaNoPendiente)
        resolver(s, `tu cita de ${e.servicio.toLowerCase()} del ${fechaHora(e.inicio)} está confirmada.`)
        return s.respuestas.push(T.confirmada(e.servicio, e.inicio))
      }
      const r = await repo.cancelarCita(e.citaId, 'cliente_recordatorio')
      if (!r?.ok) return s.respuestas.push(T.yaNoPendiente)
      resolver(s, `tu cita de ${e.servicio.toLowerCase()} del ${fechaHora(e.inicio)} está cancelada.`)
      const servicio = s.servicios.find((x) => x.nombre === e.servicio)
      return preguntar(s, T.canceladaRecordatorio(e.servicio, e.inicio), { tipo: 'buscar_otro_dia', servicioId: servicio?.id })
    }

    if (e.tipo === 'oferta' || e.tipo === 'tardia') {
      await repo.referenciarEntrante(s.entranteId, { oferta_id: e.ofertaId })
      s.motor = true
      if (si) {
        // La base de datos decide y escribe el mensaje de resultado (RC-27, RC-29): no se duplica.
        const r = await repo.aceptarOferta(e.ofertaId)
        resolver(s, r?.aceptada ? `aceptaste el espacio de ${e.servicio.toLowerCase()} del ${fechaHora(e.inicio)}.` : 'ese espacio ya no estaba disponible.')
        s.entregarYa = true
        return
      }
      if (e.tipo === 'tardia') return s.respuestas.push(T.tardiaNo)
      const r = await repo.rechazarOferta(e.ofertaId)
      if (!r?.rechazada) return s.respuestas.push(T.ofertaYaNo)
      resolver(s, 'rechazaste la oferta y conservas tu lugar en la lista de espera.')
      return s.respuestas.push(T.ofertaRechazada)
    }

    if (e.tipo === 'opciones') {
      s.ctx.espera = null
      if (!si) return s.respuestas.push(e.clase === 'horarios' ? T.noAgende : T.noCambio)
      return s.respuestas.push(T.opcionInvalida(e.opciones.length)) // "sí" a una lista: falta el número
    }

    // Pregunta del propio bot (RC-19).
    s.ctx.espera = null
    return si ? ejecutar(s, e.accion) : noEjecutar(s, e.accion)
  }

  function resolver(s, texto) {
    s.ctx.resuelto = { texto, en: new Date().toISOString() }
  }

  async function preguntar(s, texto, accion) {
    s.respuestas.push(texto)
    s.ctx.espera = { tipo: 'confirmacion', accion, pregunta: texto, mensajeId: PENDIENTE, en: new Date().toISOString() }
  }

  async function ejecutar(s, a) {
    // Todo lo que cambia datos necesita saber quién es el cliente.
    if (a.tipo !== 'buscar_otro_dia' && !necesitaCliente(s, { tipo: 'accion', accion: a })) return
    const { cliente } = s
    switch (a.tipo) {
      case 'agendar':
      case 'reprogramar': {
        const servicio = s.servicios.find((x) => x.id === a.servicioId)
        const libres = await repo.horarios(a.servicioId, isoDia(a.inicio), 'cualquiera')
        if (!libres.some((h) => new Date(h.inicio).getTime() === new Date(a.inicio).getTime())) { // RC-34
          s.respuestas.push(T.horarioSeOcupo)
          return disponibilidad(s, { servicio, fecha: isoDia(a.inicio) }, { agendar: true, citaId: a.citaId })
        }
        try {
          await repo.crearCita(cliente.id, a.servicioId, new Date(a.inicio).toISOString())
        } catch (e) {
          const m = String(e.message)
          if (m.includes('sin_cruce_de_citas')) s.respuestas.push(T.horarioSeOcupo)
          else if (m.startsWith('RN-01')) s.respuestas.push(T.fueraDeHorarioBD)
          else throw e
          return
        }
        s.motor = true
        if (a.tipo === 'reprogramar') {
          await repo.cancelarCita(a.citaId, 'cliente_chat')
          return s.respuestas.push(T.reprogramada(servicio.nombre, a.inicio, a.inicioAnterior))
        }
        return s.respuestas.push(T.agendada(servicio.nombre, a.inicio))
      }
      case 'cancelar': {
        const r = await repo.cancelarCita(a.citaId, 'cliente_chat')
        if (!r?.ok) return s.respuestas.push(T.yaNoPendiente)
        s.motor = true
        return preguntar(s, T.cancelada(a.servicio, a.inicio), { tipo: 'buscar_otro_dia', servicioId: a.servicioId })
      }
      case 'buscar_otro_dia': {
        const servicio = s.servicios.find((x) => x.id === a.servicioId)
        if (!servicio) return s.respuestas.push(T.queServicio(s.servicios))
        s.ctx.borrador = { tipo: 'disponibilidad', datos: { servicioId: servicio.id }, en: new Date().toISOString() }
        return s.respuestas.push(T.queDia(servicio.nombre))
      }
      case 'inscribir': {
        const servicio = s.servicios.find((x) => x.id === a.servicioId)
        const r = await repo.inscribir(cliente.id, a.servicioId, a.franja, a.dias)
        if (a.interesId) await repo.descartarInteres(a.interesId) // RC-38: ya quedó inscrito
        s.motor = true
        if (r?.resultado === 'actualizada') return s.respuestas.push(T.inscripcionActualizada(servicio.nombre, a.franja, a.dias))
        return s.respuestas.push(T.inscrito(servicio.nombre, a.franja, a.dias, s.cfg.dias_vigencia_lista))
      }
      case 'retirar': {
        await repo.retirar(cliente.id, a.servicioId ?? null)
        return s.respuestas.push(T.salioLista(a.nombres))
      }
      case 'excluir': {
        await repo.excluir(cliente.id)
        return s.respuestas.push(T.excluido)
      }
      case 'derivar':
        return derivar(s, a.motivo)
      case 'desvincular':
        s.desvincular = true
        return s.respuestas.push(T.desvinculado)
      default:
        return s.respuestas.push(T.noCambio)
    }
  }

  async function noEjecutar(s, a) {
    if (a.tipo === 'inscribir') {
      if (a.interesId) await repo.descartarInteres(a.interesId) // RC-38 / RN-19: rechazó expresamente
      return s.respuestas.push(T.noInscribo)
    }
    if (a.tipo === 'agendar' || a.tipo === 'reprogramar') return s.respuestas.push(T.noAgende)
    if (a.tipo === 'derivar' || a.tipo === 'buscar_otro_dia') return s.respuestas.push(T.ningunCambioMas)
    return s.respuestas.push(T.noCambio)
  }

  async function derivar(s, motivo) {
    if (!necesitaCliente(s, { tipo: 'accion', accion: { tipo: 'derivar', motivo } })) return
    await repo.derivar(s.cliente.id, motivo) // RN-29
    s.ctx.espera = null
    s.ctx.borrador = null
    await repo.guardarVinculo(s.chatId, { aviso_derivada_en: new Date().toISOString() })
    s.respuestas.push(T.derivado) // RC-41
  }

  // =====================================================================
  // Disponibilidad y agendamiento (RC-15 a RC-17, RC-32 a RC-36)
  // =====================================================================
  async function disponibilidad(s, i, { agendar = false, citaId = null } = {}) {
    const { ctx, servicios, cfg, ahora } = s
    const previo = ctx.borrador?.tipo === 'disponibilidad' ? ctx.borrador.datos : {}
    const d = {
      servicioId: i.servicio?.id ?? previo.servicioId,
      fecha: i.fecha ?? previo.fecha,
      franja: i.franja ?? previo.franja,
      hora: i.hora ?? previo.hora,
      citaId: citaId ?? previo.citaId ?? null,
    }
    const guardarBorrador = () => (ctx.borrador = { tipo: 'disponibilidad', datos: d, en: new Date().toISOString() })
    const servicio = servicios.find((x) => x.id === d.servicioId)

    if (!servicio) {
      guardarBorrador()
      return s.respuestas.push(i.servicioMencionado ? T.servicioNoExiste(i.servicioMencionado, servicios) : T.queServicio(servicios))
    }
    if (i.fechaAmbigua && !i.fecha) { guardarBorrador(); return s.respuestas.push(T.fechaAmbigua(ahora)) }
    if (!d.fecha) { guardarBorrador(); return s.respuestas.push(T.queDia(servicio.nombre)) }
    if (d.fecha < isoDia(ahora)) { d.fecha = null; guardarBorrador(); return s.respuestas.push(T.fechaPasada) }

    const notas = []
    const apertura = horaHHMM(cfg.hora_apertura), cierre = horaHHMM(cfg.hora_cierre)
    if (d.hora && (d.hora < apertura || d.hora >= cierre)) { // RC-17
      notas.push(`${T.fueraHorario(hhmmA12(apertura), hhmmA12(cierre))} Te busco ${franjaTexto(d.hora >= cierre ? 'tarde' : 'manana')}.`)
      d.franja = d.hora >= cierre ? 'tarde' : 'manana'
      d.hora = null
    }
    // RN-01 (migración 08): una hora dentro del descanso del negocio.
    const iniDescanso = horaHHMM(cfg.inicio_descanso ?? null), finDescanso = horaHHMM(cfg.fin_descanso ?? null)
    if (d.hora && iniDescanso && finDescanso && d.hora >= iniDescanso && d.hora < finDescanso) {
      // Se busca en la franja donde termina el descanso (normalmente la tarde).
      const franjaDespues = finDescanso >= horaHHMM(cfg.fin_franja_manana) ? 'tarde' : 'manana'
      notas.push(`${T.enDescanso(hhmmA12(iniDescanso), hhmmA12(finDescanso))} Te busco ${franjaTexto(franjaDespues)}.`)
      d.franja = franjaDespues
      d.hora = null
    }
    const dia = diaLargo(diaDeIso(d.fecha))
    if (!cfg.dias_atencion.includes(diaSemanaIso(d.fecha))) {
      d.fecha = null; guardarBorrador()
      return s.respuestas.push(T.noAtendemos(dia, `de ${NOMBRES_DIAS[Math.min(...cfg.dias_atencion)]} a ${NOMBRES_DIAS[Math.max(...cfg.dias_atencion)]}`))
    }

    const libres = (await repo.horarios(servicio.id, d.fecha, d.franja ?? 'cualquiera')).map((h) => h.inicio)
    ctx.borrador = null
    const cita = d.citaId ? (await repo.citasActivas(s.cliente.id, ahora)).find((c) => c.id === d.citaId) : null

    if (d.hora) {
      const exacto = libres.find((h) => horaHHMM(partesHHMM(h)) === d.hora)
      if (exacto) {
        if (notas.length) s.respuestas.push(notas.join(' '))
        return cita
          ? preguntar(s, T.preguntaReprogramar(servicio.nombre, cita.inicio, exacto), { tipo: 'reprogramar', servicioId: servicio.id, inicio: exacto, citaId: cita.id, inicioAnterior: cita.inicio })
          : preguntar(s, T.preguntaAgendar(servicio.nombre, exacto), { tipo: 'agendar', servicioId: servicio.id, inicio: exacto })
      }
      notas.push(T.horaOcupada(hhmmA12(d.hora)))
    }

    if (!libres.length) {
      if (notas.length) s.respuestas.push(notas.join(' '))
      if (cita) { ctx.borrador = { tipo: 'disponibilidad', datos: { servicioId: servicio.id, citaId: cita.id }, en: new Date().toISOString() }; return s.respuestas.push(T.sinCupoReprogramar(dia)) }
      // RC-36 y RC-38: se propone la lista de espera y se registra el interés previo.
      const franja = d.franja ?? 'cualquiera'
      // Sin cliente identificado aún no hay a quién anotar el interés previo.
      const interesId = s.cliente ? await repo.registrarInteres(s.cliente.id, servicio.id, franja, null, s.texto, s.entranteId, ahora) : null
      return preguntar(s, T.sinCupo(servicio.nombre, dia, franja), { tipo: 'inscribir', servicioId: servicio.id, franja, dias: null, interesId })
    }

    const lista = libres.slice(0, MAX_HORARIOS)
    if (notas.length) s.respuestas.push(notas.join(' '))
    s.respuestas.push(T.horarios(servicio.nombre, dia, lista, libres.length > MAX_HORARIOS))
    ctx.espera = {
      tipo: 'opciones', clase: 'horarios', mensajeId: PENDIENTE, en: new Date().toISOString(),
      opciones: lista.map((h) => ({ texto: hhmmA12(partesHHMM(h)), valor: h })),
      proposito: { servicioId: servicio.id, cita: cita ? { id: cita.id, inicio: cita.inicio } : null },
    }
  }

  const partesHHMM = (h) => { const p = partes(h); return `${String(p.h).padStart(2, '0')}:${String(p.m).padStart(2, '0')}` }

  async function elegirOpcion(s, { opcion, hora }) {
    const e = s.ctx.espera
    let idx = opcion ? opcion - 1 : -1
    if (idx < 0 && hora && e.clase === 'horarios') idx = e.opciones.findIndex((o) => partesHHMM(o.valor) === hora)
    const elegida = e.opciones[idx]
    if (!elegida) return s.respuestas.push(T.opcionInvalida(e.opciones.length))
    s.ctx.espera = null

    if (e.clase === 'horarios') {
      const servicio = s.servicios.find((x) => x.id === e.proposito.servicioId)
      const cita = e.proposito.cita
      return cita
        ? preguntar(s, T.preguntaReprogramar(servicio.nombre, cita.inicio, elegida.valor), { tipo: 'reprogramar', servicioId: servicio.id, inicio: elegida.valor, citaId: cita.id, inicioAnterior: cita.inicio })
        : preguntar(s, T.preguntaAgendar(servicio.nombre, elegida.valor), { tipo: 'agendar', servicioId: servicio.id, inicio: elegida.valor })
    }
    // Lista de citas.
    const c = elegida.valor
    if (e.proposito === 'cancelar') return preguntar(s, T.preguntaCancelar(c.servicio, c.inicio), { tipo: 'cancelar', citaId: c.id, servicio: c.servicio, servicioId: c.servicioId, inicio: c.inicio })
    s.ctx.borrador = { tipo: 'disponibilidad', datos: { servicioId: c.servicioId, citaId: c.id }, en: new Date().toISOString() }
    return s.respuestas.push(T.diaParaCambiar(c.servicio, c.inicio))
  }

  // Cancelar o reprogramar: identificar la cita (RC-19, RC-09).
  async function elegirCita(s, i, accion) {
    let citas = await repo.citasActivas(s.cliente.id, s.ahora)
    if (i.servicio) citas = citas.filter((c) => c.servicio_id === i.servicio.id)
    if (i.fecha && accion === 'cancelar') {
      const delDia = citas.filter((c) => isoDia(c.inicio) === i.fecha)
      if (delDia.length) citas = delDia
    }
    if (!citas.length) return s.respuestas.push(T.sinCitas)
    const v = (c) => ({ id: c.id, inicio: c.inicio, servicio: c.servicios?.nombre, servicioId: c.servicio_id })
    if (citas.length > 1) {
      s.ctx.espera = {
        tipo: 'opciones', clase: 'citas', proposito: accion, mensajeId: PENDIENTE, en: new Date().toISOString(),
        opciones: citas.slice(0, 6).map((c) => ({ texto: `${c.servicios?.nombre} el ${fechaHora(c.inicio)}`, valor: v(c) })),
      }
      return s.respuestas.push(T.cualCita(accion === 'cancelar' ? 'cancelar' : 'cambiar', citas.slice(0, 6)))
    }
    const c = v(citas[0])
    if (accion === 'cancelar') return preguntar(s, T.preguntaCancelar(c.servicio, c.inicio), { tipo: 'cancelar', citaId: c.id, servicio: c.servicio, servicioId: c.servicioId, inicio: c.inicio })
    // Reprogramar: si ya dijo el nuevo día, se buscan horarios de una vez.
    const servicio = s.servicios.find((x) => x.id === c.servicioId)
    if (i.fecha) return disponibilidad(s, { ...i, servicio }, { agendar: true, citaId: c.id })
    s.ctx.borrador = { tipo: 'disponibilidad', datos: { servicioId: c.servicioId, citaId: c.id }, en: new Date().toISOString() }
    return s.respuestas.push(T.diaParaCambiar(c.servicio, c.inicio))
  }

  // =====================================================================
  // Lista de espera (RC-36 a RC-39)
  // =====================================================================
  async function inscribir(s, i) {
    const { ctx, servicios } = s
    const previo = ctx.borrador?.tipo === 'inscribir_lista' ? ctx.borrador.datos : {}
    const d = { servicioId: i.servicio?.id ?? previo.servicioId, franja: i.franja ?? previo.franja, dias: i.dias ?? previo.dias }
    const servicio = servicios.find((x) => x.id === d.servicioId)
    const guardar = () => (ctx.borrador = { tipo: 'inscribir_lista', datos: d, en: new Date().toISOString() })
    if (!servicio) { guardar(); return s.respuestas.push(i.servicioMencionado ? T.servicioNoExiste(i.servicioMencionado, servicios) : T.queServicio(servicios)) }
    if (!d.franja) { guardar(); return s.respuestas.push(T.queFranja(servicio.nombre)) }
    ctx.borrador = null
    return preguntar(s, T.preguntaInscribir(servicio.nombre, d.franja, d.dias), { tipo: 'inscribir', servicioId: servicio.id, franja: d.franja, dias: d.dias ?? null })
  }

  async function cambiarFranja(s, i) {
    const ins = await repo.inscripciones(s.cliente.id)
    if (!ins.length) return s.respuestas.push(T.noEstasEnLista)
    const elegida = i.servicio ? ins.find((x) => x.servicio_id === i.servicio.id) : ins.length === 1 ? ins[0] : null
    if (!elegida) return s.respuestas.push(T.queServicio(ins.map((x) => ({ nombre: x.servicios?.nombre }))))
    if (!i.franja && !i.dias) { s.ctx.borrador = { tipo: 'inscribir_lista', datos: { servicioId: elegida.servicio_id }, en: new Date().toISOString() }; return s.respuestas.push(T.queFranja(elegida.servicios.nombre)) }
    const franja = i.franja ?? elegida.franja
    return preguntar(s, T.preguntaCambiarFranja(elegida.servicios.nombre, franja, i.dias), { tipo: 'inscribir', servicioId: elegida.servicio_id, franja, dias: i.dias ?? null })
  }

  async function salirLista(s, i) {
    const ins = await repo.inscripciones(s.cliente.id)
    const objetivo = i.servicio ? ins.filter((x) => x.servicio_id === i.servicio.id) : ins
    if (!objetivo.length) return s.respuestas.push(T.noEstasEnLista)
    const nombres = objetivo.map((x) => x.servicios?.nombre.toLowerCase()).join(' y ')
    return preguntar(s, T.preguntaSalir(nombres), { tipo: 'retirar', servicioId: objetivo.length === 1 ? objetivo[0].servicio_id : null, nombres })
  }

  return { procesar }
}

export { diasTexto, instante }
