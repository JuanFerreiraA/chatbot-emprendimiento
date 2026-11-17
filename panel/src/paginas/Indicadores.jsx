import { supabase } from '../lib/supabaseClient'
import { consultar } from '../lib/datos'
import { ESTADO_OFERTA, ESTADO_RECUPERACION, fmtFecha, fmtHora, mayus, pesos } from '../lib/formato'
import { useDatos } from '../estado/Sistema'
import { Cargando, Insignia, Regla, Tarjeta, Vacio } from '../componentes/ui'
import { irA } from '../lib/ruta'

export default function Indicadores() {
  const { datos, cargando } = useDatos(async () => {
    const [ind, recuperaciones, ofertas] = await Promise.all([
      consultar(supabase.from('indicadores').select('*').single()),
      consultar(
        supabase
          .from('recuperaciones')
          .select('id, estado, inicio, motivo_fin, servicios(nombre, precio)')
          .order('inicio', { ascending: false }),
      ),
      consultar(supabase.from('ofertas').select('estado')),
    ])
    return { ind, recuperaciones, ofertas }
  })

  if (cargando && !datos) return <Cargando />
  const ind = datos?.ind ?? {}
  const recuperaciones = datos?.recuperaciones ?? []
  const ofertas = datos?.ofertas ?? []

  const contar = (lista, estado) => lista.filter((x) => x.estado === estado).length
  const tasa = ind.tasa_recuperacion_pct === null || ind.tasa_recuperacion_pct === undefined ? '—' : `${Number(ind.tasa_recuperacion_pct).toLocaleString('es-CO')} %`

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Indicadores principales */}
      <div className="grid gap-4 md:grid-cols-3">
        <Principal titulo="Citas recuperadas" valor={ind.citas_recuperadas ?? 0} regla="RN-33" texto="Creadas por el sistema en horarios liberados por una cancelación." destacado />
        <Principal titulo="Ingreso recuperado" valor={pesos(ind.ingreso_recuperado)} regla="RN-35" texto="Suma del precio de los servicios de las citas recuperadas." destacado />
        <Principal titulo="Tasa de recuperación" valor={tasa} regla="RN-36" texto="Citas recuperadas sobre cancelaciones con al menos 60 minutos de anticipación." destacado />
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Principal titulo="Horas recuperadas" valor={`${Number(ind.horas_recuperadas ?? 0).toLocaleString('es-CO')} h`} regla="RN-34" />
        <Principal titulo="Cancelaciones elegibles" valor={ind.cancelaciones_elegibles ?? 0} regla="RN-36" />
        <Principal titulo="Cubiertos manualmente" valor={ind.cubiertos_manualmente ?? 0} regla="RN-33" />
        <Principal titulo="Cancelaciones anticipadas" valor={ind.cancelaciones_anticipadas ?? 0} regla="RN-37" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <Tarjeta titulo="Horarios liberados" subtitulo="Resultado de cada búsqueda de reemplazo" cuerpo="p-0">
          {recuperaciones.length === 0 ? (
            <div className="p-5">
              <Vacio titulo="Aún no hay cancelaciones" />
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-2 font-medium">Horario</th>
                  <th className="px-3 py-2 font-medium">Servicio</th>
                  <th className="px-3 py-2 font-medium">Valor</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2 font-medium">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recuperaciones.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => irA('recuperaciones', r.id)}>
                    <td className="px-5 py-2.5 text-slate-700">
                      {mayus(fmtFecha(r.inicio))}, {fmtHora(r.inicio)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{r.servicios?.nombre}</td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-700">{pesos(r.servicios?.precio)}</td>
                    <td className="px-3 py-2.5">
                      <Insignia estado={r.estado} mapa={ESTADO_RECUPERACION} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{r.motivo_fin ?? 'En proceso'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Tarjeta>

        <Tarjeta titulo="Ofertas enviadas" subtitulo={`${ofertas.length} en total`}>
          <ul className="space-y-3">
            {Object.keys(ESTADO_OFERTA).map((estado) => {
              const n = contar(ofertas, estado)
              const ancho = ofertas.length ? Math.round((n / ofertas.length) * 100) : 0
              return (
                <li key={estado}>
                  <div className="mb-1 flex items-center justify-between">
                    <Insignia estado={estado} mapa={ESTADO_OFERTA} />
                    <span className="text-sm font-semibold tabular-nums text-slate-700">{n}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100">
                    <div className="h-1.5 rounded-full bg-violet-500" style={{ width: `${ancho}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </Tarjeta>
      </div>
    </div>
  )
}

function Principal({ titulo, valor, regla, texto, destacado }) {
  return (
    <div className={`rounded-xl border px-5 py-4 shadow-sm ${destacado ? 'border-violet-200 bg-gradient-to-br from-white to-violet-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500">{titulo}</p>
        <Regla codigo={regla} />
      </div>
      <p className={`mt-2 font-semibold tabular-nums text-slate-900 ${destacado ? 'text-3xl' : 'text-2xl'}`}>{valor}</p>
      {texto && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{texto}</p>}
    </div>
  )
}
