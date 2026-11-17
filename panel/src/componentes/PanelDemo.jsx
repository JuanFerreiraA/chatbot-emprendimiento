import { useEffect } from 'react'
import { rpc } from '../lib/datos'
import { fmtFechaLarga, fmtHora, mayus } from '../lib/formato'
import { useSistema } from '../estado/Sistema'
import { Boton, BotonConfirmar, Icono } from './ui'

// Controles de la demostración (reloj simulado). Quedan ocultos: se abren
// con el enlace del pie del menú o con Ctrl + Alt + D, y se cierran con Esc.
export default function PanelDemo({ abierto, alCerrar }) {
  const { ahora, config, accion, ejecutarMotor } = useSistema()
  const simulado = Boolean(config?.reloj_simulado)

  useEffect(() => {
    if (!abierto) return
    const tecla = (e) => e.key === 'Escape' && alCerrar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto, alCerrar])

  if (!abierto) return null

  const avanzar = (min) =>
    accion(() => rpc('avanzar_reloj', { p_minutos: min }), {
      exito: { tipo: 'info', titulo: `Reloj adelantado ${min} min`, texto: 'El sistema revisó plazos y ofertas.' },
    })

  const reiniciar = () =>
    accion(() => rpc('reiniciar_demo'), {
      exito: { titulo: 'Demostración reiniciada', texto: 'Martes 17/11/2026, 9:30. Datos de partida restaurados.' },
      motor: false,
    })

  return (
    <div className="animar-entrada fixed bottom-4 left-64 z-50 w-80 rounded-xl bg-white p-4 shadow-2xl ring-1 ring-slate-200" role="dialog" aria-label="Controles de la demostración">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">Controles de la demostración</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {simulado ? 'Reloj simulado' : 'Hora real'}: {ahora ? `${mayus(fmtFechaLarga(ahora))}, ${fmtHora(ahora)}` : '…'}
          </p>
        </div>
        <button type="button" onClick={alCerrar} className="text-slate-400 hover:text-slate-600" aria-label="Cerrar">
          <Icono nombre="x" className="h-4 w-4" />
        </button>
      </div>

      {simulado && (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">Adelantar el reloj</p>
          <div className="grid grid-cols-3 gap-2">
            {[1, 5, 16].map((m) => (
              <Boton key={m} variante="secundario" tamano="sm" onClick={() => avanzar(m)}>
                +{m} min
              </Boton>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <Boton variante="fantasma" tamano="sm" onClick={() => ejecutarMotor()}>
          <Icono nombre="rayo" className="h-4 w-4" /> Ejecutar motor
        </Boton>
        {simulado && (
          <BotonConfirmar pregunta="¿Reiniciar?" onConfirmar={reiniciar} variante="secundario" textoSi="Reiniciar">
            <Icono nombre="reiniciar" className="h-4 w-4" /> Reiniciar demo
          </BotonConfirmar>
        )}
      </div>
      <p className="mt-3 text-[11px] text-slate-400">Atajo: Ctrl + Alt + D · Esc para cerrar</p>
    </div>
  )
}
