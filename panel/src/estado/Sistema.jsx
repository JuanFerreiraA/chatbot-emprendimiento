// Estado compartido del panel: hora del sistema, configuración, motor de
// recuperación, tiempo real y avisos en pantalla.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { rpc, TABLAS_TIEMPO_REAL } from '../lib/datos'
import { fmtFechaHora, traducirError } from '../lib/formato'

const SistemaContexto = createContext(null)

export const useSistema = () => useContext(SistemaContexto)

const INTERVALO_MOTOR_MS = 60000

export function SistemaProvider({ usuario, children }) {
  const [ahora, setAhora] = useState(null)
  const [config, setConfig] = useState(null)
  const [version, setVersion] = useState(0)
  const [estadoTiempoReal, setEstadoTiempoReal] = useState('conectando')
  const [avisos, setAvisos] = useState([])
  const [ultimoMotor, setUltimoMotor] = useState(null)

  const motorOcupado = useRef(false)
  const temporizadorRecarga = useRef(null)
  const citasAnunciadas = useRef(new Set())
  const contadorAvisos = useRef(0)

  // ------------------------------------------------------------------
  // Avisos en pantalla
  // ------------------------------------------------------------------
  const cerrarAviso = useCallback((id) => setAvisos((a) => a.filter((x) => x.id !== id)), [])

  const avisar = useCallback(
    (tipo, titulo, texto = '') => {
      contadorAvisos.current += 1
      const id = contadorAvisos.current
      setAvisos((a) => [...a.slice(-4), { id, tipo, titulo, texto }])
      setTimeout(() => cerrarAviso(id), tipo === 'error' ? 9000 : 6000)
    },
    [cerrarAviso],
  )

  // ------------------------------------------------------------------
  // Recarga de datos: las pantallas vuelven a leer cuando cambia "version"
  // ------------------------------------------------------------------
  const recargar = useCallback(() => setVersion((v) => v + 1), [])

  const recargarPronto = useCallback(() => {
    clearTimeout(temporizadorRecarga.current)
    temporizadorRecarga.current = setTimeout(recargar, 250)
  }, [recargar])

  const leerReloj = useCallback(async () => {
    const [hora, conf] = await Promise.all([
      rpc('ahora'),
      supabase.from('configuracion').select('*').single(),
    ])
    setAhora(hora)
    if (!conf.error) setConfig(conf.data)
    return hora
  }, [])

  // ------------------------------------------------------------------
  // Motor: procesar_recuperaciones + enviar_recordatorios (cada minuto y
  // justo después de cada acción del personal o de avanzar el reloj).
  // ------------------------------------------------------------------
  const ejecutarMotor = useCallback(
    async ({ silencioso = false } = {}) => {
      if (motorOcupado.current) return null
      motorOcupado.current = true
      try {
        const resultado = await rpc('procesar_recuperaciones')
        const recordatorios = await rpc('enviar_recordatorios')
        setUltimoMotor(new Date())
        if (resultado?.ofertas_vencidas > 0) {
          avisar(
            'atencion',
            resultado.ofertas_vencidas === 1 ? 'Una oferta venció sin respuesta' : `${resultado.ofertas_vencidas} ofertas vencieron`,
            'RN-22: pasó el plazo de respuesta; se contacta al siguiente candidato.',
          )
        }
        for (const r of resultado?.recuperaciones ?? []) {
          if (r.resultado === 'oferta_enviada') {
            avisar(
              'info',
              `Oferta enviada a ${r.cliente}`,
              r.nivel === 'interes_previo'
                ? 'RN-19: segundo nivel, interés previo.'
                : 'RN-18: primer nivel, lista de espera.',
            )
          } else if (r.resultado === 'agotada') {
            avisar(
              'atencion',
              'Búsqueda terminada sin reemplazo',
              r.motivo === 'limite_de_tiempo'
                ? 'RN-15: se alcanzó el límite de anticipación.'
                : 'RN-15: no quedan candidatos compatibles.',
            )
          }
        }
        if (recordatorios > 0) {
          avisar(
            'info',
            recordatorios === 1 ? 'Recordatorio enviado' : `${recordatorios} recordatorios enviados`,
            'RN-06: el cliente puede confirmar o cancelar desde el chat.',
          )
        }
        await leerReloj()
        recargar()
        return resultado
      } catch (e) {
        if (!silencioso) avisar('error', 'El motor no pudo ejecutarse', e.message)
        return null
      } finally {
        motorOcupado.current = false
      }
    },
    [avisar, leerReloj, recargar],
  )

  // Ejecuta una acción del personal con avisos y motor al final.
  const accion = useCallback(
    async (fn, { exito, motor = true } = {}) => {
      try {
        const res = await fn()
        if (exito) {
          const msg = typeof exito === 'function' ? exito(res) : exito
          if (msg) avisar(msg.tipo || 'exito', msg.titulo || msg, msg.texto || '')
        }
        if (motor) await ejecutarMotor()
        else {
          await leerReloj()
          recargar()
        }
        return res
      } catch (e) {
        avisar('error', 'No se pudo completar', traducirError(e))
        recargar()
        return undefined
      }
    },
    [avisar, ejecutarMotor, leerReloj, recargar],
  )

  const anunciarCitaRecuperada = useCallback(
    async (citaId) => {
      if (citasAnunciadas.current.has(citaId)) return
      citasAnunciadas.current.add(citaId)
      const { data } = await supabase
        .from('citas')
        .select('inicio, clientes(nombre), servicios(nombre, precio)')
        .eq('id', citaId)
        .single()
      if (data) {
        avisar(
          'exito',
          `Cita recuperada: ${data.clientes?.nombre}`,
          `RN-26: ${data.servicios?.nombre}, ${fmtFechaHora(data.inicio)}. Se creó automáticamente.`,
        )
      }
    },
    [avisar],
  )

  // ------------------------------------------------------------------
  // Arranque: hora del sistema, motor periódico y tiempo real
  // ------------------------------------------------------------------
  useEffect(() => {
    leerReloj().catch((e) => avisar('error', 'No se pudo leer la hora del sistema', e.message))
    ejecutarMotor({ silencioso: true })
    const intervalo = setInterval(() => ejecutarMotor({ silencioso: true }), INTERVALO_MOTOR_MS)
    return () => clearInterval(intervalo)
  }, [leerReloj, ejecutarMotor, avisar])

  useEffect(() => {
    let canal = supabase.channel('panel-control')
    for (const tabla of TABLAS_TIEMPO_REAL) {
      canal = canal.on('postgres_changes', { event: '*', schema: 'public', table: tabla }, (cambio) => {
        if (
          cambio.table === 'citas' &&
          cambio.eventType === 'INSERT' &&
          cambio.new?.estado === 'recuperada'
        ) {
          anunciarCitaRecuperada(cambio.new.id)
        }
        recargarPronto()
      })
    }
    canal.subscribe((estado) => setEstadoTiempoReal(estado))
    return () => {
      supabase.removeChannel(canal)
    }
  }, [anunciarCitaRecuperada, recargarPronto])

  const valor = useMemo(
    () => ({
      usuario,
      ahora,
      config,
      version,
      estadoTiempoReal,
      ultimoMotor,
      avisos,
      avisar,
      cerrarAviso,
      recargar,
      leerReloj,
      ejecutarMotor,
      accion,
      anunciarCitaRecuperada,
    }),
    [usuario, ahora, config, version, estadoTiempoReal, ultimoMotor, avisos, avisar, cerrarAviso, recargar, leerReloj, ejecutarMotor, accion, anunciarCitaRecuperada],
  )

  return <SistemaContexto.Provider value={valor}>{children}</SistemaContexto.Provider>
}

// Hook para cargar datos de una pantalla: se vuelve a ejecutar cuando hay
// cambios en tiempo real o después de una acción.
export function useDatos(cargar, dependencias = []) {
  const { version, avisar } = useSistema()
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let vigente = true
    setCargando(true)
    cargar()
      .then((d) => {
        if (vigente) {
          setDatos(d)
          setError(null)
        }
      })
      .catch((e) => {
        if (vigente) {
          setError(e.message)
          avisar('error', 'No se pudieron cargar los datos', e.message)
        }
      })
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...dependencias])

  return { datos, cargando, error }
}
