// Acceso a la base de datos (Supabase) con la clave secreta del bot.
// Toda regla de negocio la sigue aplicando la base de datos; aquí solo se
// consulta y se llaman sus funciones.
import { createClient } from '@supabase/supabase-js'

export class ErrorBD extends Error {}

// canal: por dónde conversa este bot ('telegram'; más adelante 'whatsapp').
export function crearRepositorio({ supabaseUrl, supabaseClave, canal = 'telegram' }) {
  const sb = createClient(supabaseUrl, supabaseClave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })

  const q = async (consulta) => {
    const { data, error } = await consulta
    if (error) throw new ErrorBD(error.message)
    return data
  }
  const rpc = (nombre, args = {}) => q(sb.rpc(nombre, args))

  return {
    // ----- sistema -----
    ahora: async () => new Date(await rpc('ahora')),
    configuracion: () => q(sb.from('configuracion').select('*').single()),
    servicios: () => q(sb.from('servicios').select('id, nombre, duracion_minutos, precio').eq('activo', true).order('id')),
    procesarRecuperaciones: () => rpc('procesar_recuperaciones'),
    registrar: (tipo, descripcion, clienteId) =>
      rpc('registrar', { p_tipo: tipo, p_regla: null, p_descripcion: descripcion, p_cliente_id: clienteId ?? null }),
    marcarBloqueo: (chatId) => q(sb.from('vinculos_telegram').update({ bloqueo_bot_en: new Date().toISOString() }).eq('chat_id', chatId)),
    enviarRecordatorios: () => rpc('enviar_recordatorios'),

    // ----- vínculos con Telegram -----
    async vinculo(chatId) {
      const v = await q(sb.from('vinculos_telegram').select('*').eq('chat_id', chatId).maybeSingle())
      if (v) return v
      return q(sb.from('vinculos_telegram').insert({ chat_id: chatId }).select('*').single())
    },
    guardarVinculo: (chatId, cambios) => q(sb.from('vinculos_telegram').update(cambios).eq('chat_id', chatId).select('*').single()),
    // Un teléfono solo queda vinculado a un chat: se desvinculan los demás.
    liberarTelefono: (telefono, chatId) =>
      q(sb.from('vinculos_telegram')
        .update({ etapa: 'nuevo', telefono: null, vinculado_en: null, contexto: {} })
        .eq('telefono', telefono).neq('chat_id', chatId)),
    vinculados: () => q(sb.from('vinculos_telegram').select('chat_id, telefono').eq('etapa', 'vinculado')),

    // ----- clientes -----
    clientePorTelefono: (telefono) => q(sb.from('clientes').select('*').eq('telefono', telefono).maybeSingle()),
    clientes: () => q(sb.from('clientes').select('id, nombre, telefono').order('id')),
    crearCliente: (nombre, telefono) => q(sb.from('clientes').insert({ nombre, telefono }).select('*').single()),

    // ----- mensajes y conversación -----
    async guardarEntrante(clienteId, contenido) {
      const m = await q(sb.from('mensajes').insert({ cliente_id: clienteId, direccion: 'entrante', tipo: 'texto', contenido, autor: 'cliente', canal }).select('id').single())
      await q(sb.from('conversaciones').upsert({ cliente_id: clienteId, ultimo_mensaje_en: new Date().toISOString() }, { onConflict: 'cliente_id', ignoreDuplicates: false }))
      return m.id
    },
    referenciarEntrante: (mensajeId, ref) => q(sb.from('mensajes').update(ref).eq('id', mensajeId)),
    async guardarSaliente(clienteId, contenido, ref = {}) {
      const m = await q(sb.from('mensajes')
        .insert({ cliente_id: clienteId, direccion: 'saliente', tipo: 'texto', contenido, autor: 'asistente', canal, entregado_en: new Date().toISOString(), ...ref })
        .select('id').single())
      return m.id
    },
    noEntregado: (mensajeId) => q(sb.from('mensajes').update({ entregado_en: null, canal: null }).eq('id', mensajeId)),
    conversacion: (clienteId) => q(sb.from('conversaciones').select('*').eq('cliente_id', clienteId).maybeSingle()),
    contarNoEntendido: async (clienteId, valor) =>
      q(sb.from('conversaciones').upsert({ cliente_id: clienteId, intentos_no_entendidos: valor }, { onConflict: 'cliente_id' })),
    derivar: (clienteId, motivo) => rpc('derivar_conversacion', { p_cliente_id: clienteId, p_motivo: motivo }),

    // Mensajes salientes del sistema que aún no se entregan (recientes, para no
    // reenviar el historial de la demostración).
    async porEntregar(desde) {
      return q(sb.from('mensajes')
        .select('id, cliente_id, contenido, tipo, enviado_en, clientes(telefono)')
        .eq('direccion', 'saliente').is('entregado_en', null).gte('enviado_en', desde.toISOString())
        .order('id').limit(50))
    },
    // Marca como entregado solo si nadie lo marcó antes (evita envíos dobles).
    async reservarEntrega(mensajeId) {
      const filas = await q(sb.from('mensajes').update({ entregado_en: new Date().toISOString(), canal })
        .eq('id', mensajeId).is('entregado_en', null).select('id'))
      return filas.length === 1
    },

    // ----- lo que el cliente tiene pendiente de responder -----
    async pendientes(clienteId, ahora) {
      const [recordatorios, ofertas] = await Promise.all([
        q(sb.from('citas').select('id, inicio, servicio_id, servicios(nombre), mensajes(id, tipo)')
          .eq('cliente_id', clienteId).eq('estado', 'agendada').not('recordatorio_enviado_en', 'is', null)
          .gt('inicio', ahora.toISOString())),
        q(sb.from('ofertas').select('id, estado, vence_en, respuesta, recuperaciones(estado, inicio, servicio_id, servicios(nombre)), mensajes(id, tipo)')
          .eq('cliente_id', clienteId).in('estado', ['enviada', 'vencida'])),
      ])
      const lista = []
      for (const c of recordatorios) {
        const msj = Math.max(0, ...c.mensajes.filter((m) => m.tipo === 'recordatorio').map((m) => m.id))
        lista.push({ tipo: 'recordatorio', citaId: c.id, inicio: c.inicio, servicio: c.servicios?.nombre, mensajeId: msj })
      }
      for (const o of ofertas) {
        const activa = ['en_curso', 'pausada'].includes(o.recuperaciones?.estado)
        const msj = Math.max(0, ...o.mensajes.filter((m) => m.tipo === 'oferta').map((m) => m.id))
        const base = { ofertaId: o.id, inicio: o.recuperaciones?.inicio, servicio: o.recuperaciones?.servicios?.nombre, mensajeId: msj }
        if (o.estado === 'enviada') lista.push({ tipo: 'oferta', ...base })
        else if (activa && !o.respuesta) lista.push({ tipo: 'tardia', ...base })
      }
      return lista
    },

    // ----- citas, disponibilidad y lista de espera -----
    citasActivas: (clienteId, ahora) =>
      q(sb.from('citas').select('id, inicio, estado, servicio_id, servicios(nombre)')
        .eq('cliente_id', clienteId).in('estado', ['agendada', 'confirmada', 'recuperada'])
        .gt('inicio', ahora.toISOString()).order('inicio')),
    horarios: (servicioId, fecha, franja) =>
      rpc('horarios_disponibles', { p_servicio_id: servicioId, p_fecha: fecha, p_franja: franja ?? 'cualquiera' }),
    crearCita: (clienteId, servicioId, inicio) =>
      q(sb.from('citas').insert({ cliente_id: clienteId, servicio_id: servicioId, inicio, origen: 'chatbot' }).select('id, inicio').single()),
    confirmarCita: (citaId) => rpc('confirmar_cita', { p_cita_id: citaId }),
    cancelarCita: (citaId, origen) => rpc('cancelar_cita', { p_cita_id: citaId, p_origen: origen }),
    aceptarOferta: (ofertaId) => rpc('aceptar_oferta', { p_oferta_id: ofertaId }),
    rechazarOferta: (ofertaId) => rpc('rechazar_oferta', { p_oferta_id: ofertaId }),
    inscripciones: (clienteId) =>
      q(sb.from('lista_espera').select('id, servicio_id, franja, dias_preferidos, vence_en, servicios(nombre)')
        .eq('cliente_id', clienteId).eq('estado', 'activa').order('id')),
    inscribir: (clienteId, servicioId, franja, dias) =>
      rpc('inscribir_lista_espera', { p_cliente_id: clienteId, p_servicio_id: servicioId, p_franja: franja, p_dias: dias?.length ? dias : null, p_origen: 'chatbot' }),
    retirar: (clienteId, servicioId) => rpc('retirar_de_lista_espera', { p_cliente_id: clienteId, p_servicio_id: servicioId ?? null }),
    excluir: (clienteId) => rpc('excluir_cliente', { p_cliente_id: clienteId }),
    async registrarInteres(clienteId, servicioId, franja, dias, texto, mensajeId, ahora) {
      const r = await q(sb.from('intereses_previos').insert({
        cliente_id: clienteId, servicio_id: servicioId, franja: franja ?? 'cualquiera', dias_preferidos: dias?.length ? dias : null,
        texto_original: texto.slice(0, 500), mensaje_id: mensajeId, preguntado_en: ahora.toISOString(),
      }).select('id').single())
      return r.id
    },
    descartarInteres: (interesId) => q(sb.from('intereses_previos').update({ estado: 'descartado' }).eq('id', interesId)),
  }
}
