// Punto de entrada del bot: pnpm start
import { cargarConfiguracion, VARIABLES } from './config.js'
import { configurarRegistro, log } from './registro.js'
import { crearRepositorio } from './datos/repositorio.js'
import { crearInterpreteGemini } from './interprete/gemini.js'
import { crearCerebro } from './cerebro/cerebro.js'
import { crearConectorTelegram } from './canal/telegram.js'
import { crearMotor } from './motor/motor.js'

const { config, avisos, errores } = cargarConfiguracion()
configurarRegistro(config.secretos)

if (errores.length) {
  log.error('El bot no puede arrancar:')
  for (const e of errores) console.error('  - ' + e)
  console.error('\nVariables de bot/.env:')
  for (const [k, d] of Object.entries(VARIABLES)) console.error(`  ${k}: ${d}`)
  process.exit(1)
}
for (const a of avisos) log.aviso(a)

const repo = crearRepositorio(config)
const interprete = crearInterpreteGemini(config)
const canal = crearConectorTelegram(config)
const cerebro = crearCerebro({ repo, interprete, config })
const motor = crearMotor({ repo, canal })

// Los mensajes de un mismo chat se atienden en orden, uno a la vez.
const colas = new Map()
function enCola(chatId, tarea) {
  const previa = colas.get(chatId) ?? Promise.resolve()
  const siguiente = previa.then(tarea, tarea)
  colas.set(chatId, siguiente.finally(() => colas.get(chatId) === siguiente && colas.delete(chatId)))
  return siguiente
}

canal.escuchar((m) =>
  enCola(m.chatId, async () => {
    try {
      const inicio = Date.now()
      const r = await cerebro.procesar(m)
      for (const s of r.salientes ?? []) {
        const estado = await canal.enviar(m.chatId, s.texto)
        if (estado !== 'ok' && s.id) await repo.noEntregado(s.id)
      }
      if (r.salientes?.length) log.info(`Respuesta enviada en ${((Date.now() - inicio) / 1000).toFixed(1)} s.`)
      if (r.motor) await motor.ejecutarMotor()
      await motor.entregarPendientes()
    } catch (e) {
      log.error(`Error con el chat ${m.chatId}:`, e)
      await canal.enviar(m.chatId, 'Tuve un problema para hacer eso; intenta de nuevo en un momento.')
    }
  }),
)

async function arrancar() {
  try {
    const cfg = await repo.configuracion()
    const ahora = await repo.ahora()
    log.info(`Base de datos conectada: ${cfg.nombre_negocio}. Hora del sistema: ${ahora.toLocaleString('es-CO', { timeZone: 'America/Bogota' })}${cfg.reloj_simulado ? ' (reloj de la demostración)' : ''}.`)
  } catch (e) {
    log.error('No se pudo conectar con Supabase. Revisa SUPABASE_URL y SUPABASE_SECRET_KEY en bot/.env.', e)
    process.exit(1)
  }
  let yo
  try {
    yo = await canal.iniciar()
  } catch (e) {
    log.error('Telegram rechazó la conexión. Revisa TELEGRAM_BOT_TOKEN en bot/.env.', e)
    process.exit(1)
  }
  log.info(`Bot @${yo.username} escuchando en Telegram. Cualquier persona puede escribirle; se identifica con su celular. Intérprete: ${interprete ? interprete.nombre : 'respaldo mínimo (sin Gemini)'}.`)
  log.info('Para detenerlo: Ctrl+C')

  await motor.ejecutarMotor()
  await motor.entregarPendientes()
  setInterval(() => motor.entregarPendientes(), config.intervaloEntregaMs)
  setInterval(() => motor.ejecutarMotor().then(() => motor.entregarPendientes()), config.intervaloMotorMs)
}

const salir = async () => {
  log.info('Deteniendo el bot...')
  await canal.detener()
  process.exit(0)
}
process.on('SIGINT', salir)
process.on('SIGTERM', salir)

arrancar()
