// Motor y entrega de mensajes (fases 4 y 9 del plan).
// - Motor: procesar_recuperaciones y enviar_recordatorios cada minuto y después
//   de cada respuesta del cliente, para que el sistema avance aunque el panel
//   esté cerrado. Las funciones bloquean las filas que tocan: llamarlas a la vez
//   desde el panel y el bot no duplica ofertas.
// - Entrega: los mensajes salientes que genera la base de datos (recordatorios,
//   ofertas, confirmaciones y los que escribe el personal) se envían por el canal
//   a los clientes vinculados y se marca entregado_en.
import { log } from '../registro.js'

const VENTANA_HORAS = 12 // no se reenvía el historial viejo de la demostración

export function crearMotor({ repo, canal }) {
  let ocupadoMotor = false
  let ocupadoEntrega = false
  const avisados = new Set()

  async function ejecutarMotor() {
    if (ocupadoMotor) return
    ocupadoMotor = true
    try {
      const r = await repo.procesarRecuperaciones()
      const n = await repo.enviarRecordatorios()
      const ofertas = (r?.recuperaciones ?? []).filter((x) => x.resultado === 'oferta_enviada').length
      if (ofertas || n || r?.ofertas_vencidas) log.info(`Motor: ${ofertas} oferta(s) nueva(s), ${r?.ofertas_vencidas ?? 0} vencida(s), ${n} recordatorio(s).`)
    } catch (e) {
      log.error('Motor:', e)
    } finally {
      ocupadoMotor = false
    }
  }

  async function entregarPendientes() {
    if (ocupadoEntrega) return
    ocupadoEntrega = true
    try {
      const ahora = await repo.ahora()
      const desde = new Date(ahora.getTime() - VENTANA_HORAS * 3600 * 1000)
      const pendientes = await repo.porEntregar(desde)
      if (!pendientes.length) return
      const chats = new Map((await repo.vinculados()).map((x) => [x.telefono, x.chat_id]))
      for (const m of pendientes) {
        const chatId = chats.get(m.clientes?.telefono)
        if (!chatId) {
          // Cliente sin Telegram: queda pendiente sin error (T4.2).
          if (!avisados.has(m.id)) { avisados.add(m.id); log.info(`Mensaje ${m.id} para ${m.clientes?.telefono} queda pendiente: el cliente no tiene Telegram vinculado.`) }
          continue
        }
        if (!(await repo.reservarEntrega(m.id))) continue
        const r = await canal.enviar(chatId, m.contenido)
        if (r === 'ok') log.info(`Entregado (${m.tipo}) a ${m.clientes.telefono}.`)
        else if (r === 'bloqueado') {
          log.aviso(`El cliente ${m.clientes.telefono} bloqueó al bot; el mensaje ${m.id} no se pudo entregar.`)
          await repo.registrar('entrega_fallida', 'No se pudo entregar un mensaje por Telegram: el cliente bloqueó al bot', m.cliente_id)
          await repo.marcarBloqueo(chatId)
        }
        else await repo.noEntregado(m.id)
      }
    } catch (e) {
      log.error('Entrega de mensajes:', e)
    } finally {
      ocupadoEntrega = false
    }
  }

  return { ejecutarMotor, entregarPendientes }
}
