import { supabase } from '../lib/supabaseClient'
import { consultar, rpc } from '../lib/datos'
import {
  ESTADO_OFERTA,
  ESTADO_RECUPERACION,
  NIVEL,
  fmtFecha,
  fmtFechaHora,
  fmtHora,
  minutosEntre,
  mayus,
  pesos,
} from '../lib/formato'
import { useDatos, useSistema } from '../estado/Sistema'
import { Avatar, Boton, BotonConfirmar, Cargando, Icono, Insignia, Regla, Tarjeta, Vacio } from '../componentes/ui'
import { irA } from '../lib/ruta'

const ACTIVAS = ['en_curso', 'pausada']

export default function Recuperaciones({ parametro }) {
  const { datos: recuperaciones, cargando } = useDatos(() =>
    consultar(
      supabase
        .from('recuperaciones')
        .select(
          '*, servicios(nombre, precio, duracion_minutos), cancelada:citas!recuperaciones_cita_cancelada_id_fkey(id, origen_cancelacion, clientes(nombre)), nueva:citas!recuperaciones_cita_nueva_id_fkey(id, clientes(nombre)), ofertas(id, estado)',
        )
        .order('iniciada_en', { ascending: false }),
    ),
  )

  if (cargando && !recuperaciones) return <Cargando />

  const lista = recuperaciones ?? []
  const seleccionId =
    Number(parametro) || lista.find((r) => ACTIVAS.includes(r.estado))?.id || lista[0]?.id || null
  const seleccion = lista.find((r) => r.id === seleccionId)

  return (
    <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-[22rem_1fr]">
      <Tarjeta titulo="Horarios liberados" subtitulo="Una búsqueda por cada cita cancelada" cuerpo="p-2">
        {lista.length === 0 ? (
          <div className="p-3">
            <Vacio titulo="Aún no hay cancelaciones" texto="Cuando se cancele una cita aparecerá aquí." />
          </div>
        ) : (
          <ul className="space-y-1">
            {lista.map((r) => {
              const activo = r.id === seleccionId
              const enviadas = r.ofertas?.length ?? 0
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => irA('recuperaciones', r.id)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                      activo ? 'bg-violet-50 ring-1 ring-violet-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{r.servicios?.nombre}</p>
                      <Insignia estado={r.estado} mapa={ESTADO_RECUPERACION} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {mayus(fmtFecha(r.inicio))} · {fmtHora(r.inicio)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Canceló {r.cancelada?.clientes?.nombre} · {enviadas} {enviadas === 1 ? 'oferta' : 'ofertas'}
                    </p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Tarjeta>

      {seleccion ? <Detalle rec={seleccion} /> : <Vacio titulo="Selecciona un horario" />}
    </div>
  )
}

function Detalle({ rec }) {
  const { ahora, config, accion, ejecutarMotor } = useSistema()

  const { datos } = useDatos(async () => {
    const [ofertas, candidatos] = await Promise.all([
      consultar(
        supabase
          .from('ofertas')
          .select('*, clientes(nombre, telefono)')
          .eq('recuperacion_id', rec.id)
          .order('enviada_en'),
      ),
      rpc('candidatos', { p_recuperacion_id: rec.id }),
    ])
    return { ofertas, candidatos }
  }, [rec.id])

  const cambiar = (accionRec, texto) =>
    accion(() => rpc('cambiar_estado_recuperacion', { p_recuperacion_id: rec.id, p_accion: accionRec }), {
      exito: (r) => (r?.ok ? { titulo: texto, texto: 'RN-16: control del personal.' } : { tipo: 'atencion', titulo: 'No se pudo', texto: r?.motivo }),
    })

  const ofertas = datos?.ofertas ?? []
  const candidatos = datos?.candidatos ?? []
  const elegibles = candidatos.filter((c) => c.elegible).sort((a, b) => a.orden - b.orden)
  const descartados = candidatos.filter((c) => !c.elegible)
  const yaContactados = new Set(ofertas.map((o) => o.cliente_id))
  const activa = ACTIVAS.includes(rec.estado)
  const limite = new Date(new Date(rec.inicio).getTime() - (config?.minutos_minimos_recuperacion ?? 60) * 60000)

  return (
    <div className="space-y-5">
      {/* Encabezado del horario */}
      <Tarjeta>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{rec.servicios?.nombre}</h2>
              <Insignia estado={rec.estado} mapa={ESTADO_RECUPERACION} />
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {mayus(fmtFecha(rec.inicio))}, de {fmtHora(rec.inicio)} a {fmtHora(rec.fin)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Canceló {rec.cancelada?.clientes?.nombre} · valor del horario {pesos(rec.servicios?.precio)} · búsqueda iniciada{' '}
              {fmtFechaHora(rec.iniciada_en)}
            </p>
            {rec.motivo_fin && <p className="mt-2 text-sm text-slate-700">Resultado: {rec.motivo_fin}</p>}
            {rec.nueva && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-medium text-emerald-700">
                <Icono nombre="check" className="h-4 w-4" /> Horario ocupado por {rec.nueva.clientes?.nombre}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rec.estado === 'en_curso' && (
              <Boton variante="secundario" tamano="sm" onClick={() => cambiar('pausar', 'Búsqueda pausada')}>
                Pausar
              </Boton>
            )}
            {rec.estado === 'pausada' && (
              <Boton variante="primario" tamano="sm" onClick={() => cambiar('reanudar', 'Búsqueda reanudada')}>
                Reanudar
              </Boton>
            )}
            {activa && (
              <BotonConfirmar pregunta="¿Detener la búsqueda?" textoSi="Detener" onConfirmar={() => cambiar('detener', 'Búsqueda detenida')}>
                Detener
              </BotonConfirmar>
            )}
            {['agotada', 'detenida', 'perdida'].includes(rec.estado) && (
              <Boton variante="primario" tamano="sm" onClick={() => cambiar('iniciar', 'Búsqueda iniciada de nuevo')}>
                Iniciar búsqueda
              </Boton>
            )}
            {rec.estado === 'en_curso' && (
              <Boton variante="fantasma" tamano="sm" onClick={() => ejecutarMotor()}>
                <Icono nombre="rayo" className="h-4 w-4" /> Procesar ahora
              </Boton>
            )}
          </div>
        </div>
        {activa && ahora && (
          <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
            <Dato titulo="Nivel actual" valor={NIVEL[rec.nivel_actual] ?? '—'} />
            <Dato titulo="Ofertas nuevas hasta" valor={`${fmtHora(limite)} (RN-15)`} />
            <Dato titulo="Tiempo para la cita" valor={`${Math.max(0, minutosEntre(ahora, rec.inicio))} min`} />
          </div>
        )}
      </Tarjeta>

      {/* Ofertas enviadas */}
      <Tarjeta titulo="Ofertas enviadas" subtitulo="Una oferta a la vez (RN-21), con 15 minutos para responder (RN-22)" cuerpo="p-0">
        {ofertas.length === 0 ? (
          <div className="p-5">
            <Vacio
              titulo="Todavía no se ha enviado ninguna oferta"
              texto={activa ? 'El motor envía la primera oferta en su siguiente ciclo (o pulsa «Procesar ahora»).' : undefined}
            />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Cliente</th>
                <th className="px-3 py-2 font-medium">Nivel</th>
                <th className="px-3 py-2 font-medium">Enviada</th>
                <th className="px-3 py-2 font-medium">Plazo</th>
                <th className="px-3 py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ofertas.map((o, i) => {
                const restantes = ahora ? minutosEntre(ahora, o.vence_en) : null
                return (
                  <tr key={o.id}>
                    <td className="px-5 py-2.5 text-slate-400">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <button type="button" className="font-medium text-slate-900 hover:text-violet-700" onClick={() => irA('mensajes', o.cliente_id)}>
                        {o.clientes?.nombre}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{NIVEL[o.nivel]}</td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-600">{fmtHora(o.enviada_en)}</td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-600">
                      {fmtHora(o.vence_en)}
                      {o.estado === 'enviada' && restantes !== null && (
                        <span className={`ml-2 text-xs font-medium ${restantes > 0 ? 'text-sky-700' : 'text-amber-700'}`}>
                          {restantes > 0 ? `quedan ${restantes} min` : 'plazo cumplido'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Insignia estado={o.estado} mapa={ESTADO_OFERTA} />
                      {o.respuesta && <span className="ml-2 text-xs text-slate-500">respondió «{o.respuesta}»</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Tarjeta>

      {/* Candidatos */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Tarjeta
          titulo="Candidatos en orden"
          subtitulo="Primero lista de espera por antigüedad (RN-18), luego intereses previos recientes (RN-19)"
          cuerpo="p-0"
        >
          {elegibles.length === 0 ? (
            <div className="p-5">
              <Vacio titulo="No quedan candidatos compatibles" />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {elegibles.map((c) => {
                const contactado = yaContactados.has(c.cliente_id)
                return (
                  <li key={`${c.nivel}-${c.cliente_id}`} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-semibold text-violet-700">
                      {c.orden}
                    </span>
                    <Avatar nombre={c.cliente} className="h-8 w-8 text-[11px]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">{c.cliente}</p>
                      <p className="text-xs text-slate-500">
                        {NIVEL[c.nivel]} · desde {fmtFechaHora(c.referencia)}
                      </p>
                    </div>
                    {contactado && <span className="text-xs text-slate-400">ya contactada</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </Tarjeta>

        <Tarjeta titulo="Descartados" subtitulo="Personas evaluadas que no cumplen las condiciones (RN-17, RN-24, RN-31)" cuerpo="p-0">
          {descartados.length === 0 ? (
            <div className="p-5">
              <Vacio titulo="Nadie descartado" />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {descartados.map((c) => (
                <li key={`${c.nivel}-${c.cliente_id}`} className="flex items-start gap-3 px-5 py-2.5">
                  <Avatar nombre={c.cliente} className="h-8 w-8 text-[11px] opacity-60" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-700">
                      {c.cliente} <span className="font-normal text-slate-400">· {NIVEL[c.nivel]}</span>
                    </p>
                    <p className="text-xs text-slate-500">{c.motivo}</p>
                  </div>
                  <Regla codigo={c.regla} />
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </div>
  )
}

function Dato({ titulo, valor }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800">{valor}</p>
    </div>
  )
}
