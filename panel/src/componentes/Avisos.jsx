import { useSistema } from '../estado/Sistema'
import { Icono } from './ui'

const ESTILO = {
  exito: { icono: 'check', borde: 'border-emerald-400', color: 'text-emerald-600' },
  error: { icono: 'alerta', borde: 'border-rose-400', color: 'text-rose-600' },
  atencion: { icono: 'alerta', borde: 'border-amber-400', color: 'text-amber-600' },
  info: { icono: 'info', borde: 'border-sky-400', color: 'text-sky-600' },
}

// Avisos en la esquina inferior derecha (desaparecen solos).
export default function Avisos() {
  const { avisos, cerrarAviso } = useSistema()
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {avisos.map((a) => {
        const e = ESTILO[a.tipo] ?? ESTILO.info
        return (
          <div
            key={a.id}
            className={`animar-entrada pointer-events-auto flex gap-3 rounded-xl border-l-4 bg-white px-4 py-3 shadow-lg ring-1 ring-slate-200 ${e.borde}`}
          >
            <Icono nombre={e.icono} className={`mt-0.5 h-5 w-5 shrink-0 ${e.color}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{a.titulo}</p>
              {a.texto && <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{a.texto}</p>}
            </div>
            <button type="button" onClick={() => cerrarAviso(a.id)} className="self-start text-slate-400 hover:text-slate-600" aria-label="Cerrar">
              <Icono nombre="x" className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
