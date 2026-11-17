import { fmtFechaLarga, fmtHora, mayus } from '../lib/formato'
import { useSistema } from '../estado/Sistema'

// Encabezado de cada pantalla: título y, discretamente, la fecha y hora
// del sistema. Los controles de la demostración están en PanelDemo.
export default function BarraDemo({ titulo }) {
  const { ahora } = useSistema()
  return (
    <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
      <h1 className="text-lg font-semibold text-slate-900">{titulo}</h1>
      {ahora && (
        <p className="text-sm text-slate-500">
          {mayus(fmtFechaLarga(ahora))} · <span className="tabular-nums">{fmtHora(ahora)}</span>
        </p>
      )}
    </header>
  )
}
