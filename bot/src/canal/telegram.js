// Conector de Telegram (capa de canal). Solo recibe y envía texto; no conoce
// las reglas. Usa long polling: el bot pregunta a Telegram si hay mensajes,
// así que no necesita dirección pública.
import { Bot, GrammyError, HttpError } from 'grammy'
import { log } from '../registro.js'

export function crearConectorTelegram({ telegramToken, telegramApiRaiz }) {
  const bot = new Bot(telegramToken, telegramApiRaiz ? { client: { apiRoot: telegramApiRaiz } } : undefined)

  return {
    nombre: 'Telegram',
    // manejador({ chatId, texto, nombreTelegram, esTexto }) -> Promise
    escuchar(manejador) {
      bot.on('message', async (ctx) => {
        if (ctx.chat?.type !== 'private') return // solo chats uno a uno
        const texto = ctx.message.text
        // Muestra "escribiendo..." en el chat mientras el bot prepara la respuesta.
        ctx.api.sendChatAction(ctx.chat.id, 'typing').catch(() => {})
        await manejador({
          chatId: ctx.chat.id,
          texto: texto ?? '',
          esTexto: typeof texto === 'string',
          nombreTelegram: [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ') || null,
        })
      })
      bot.catch((err) => log.error('Error del conector de Telegram:', err.error ?? err))
    },
    // Devuelve 'ok', 'bloqueado' (el cliente bloqueó al bot) o 'error' (se reintenta).
    async enviar(chatId, texto) {
      try {
        await bot.api.sendMessage(chatId, texto, { link_preview_options: { is_disabled: true } })
        return 'ok'
      } catch (e) {
        if (e instanceof GrammyError && (e.error_code === 403 || /blocked|deactivated|chat not found/i.test(e.description))) return 'bloqueado'
        log.aviso(`No se pudo enviar a Telegram (${e instanceof HttpError ? 'red' : e.description ?? e.message}); se reintentará.`)
        return 'error'
      }
    },
    async iniciar() {
      const yo = await bot.api.getMe()
      await bot.api.setMyCommands([
        { command: 'start', description: 'Empezar o vincular este chat' },
        { command: 'ayuda', description: 'Qué puede hacer el asistente' },
        { command: 'salir', description: 'Desvincular este chat' },
      ]).catch(() => {})
      bot.start({ drop_pending_updates: false, allowed_updates: ['message'] }).catch((e) => {
        log.error('Telegram dejó de responder:', e)
        process.exitCode = 1
      })
      return yo
    },
    detener: () => bot.stop(),
  }
}
