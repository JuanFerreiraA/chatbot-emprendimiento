import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar, rpc } from '../lib/datos'
import {
  ESTADO_CITA,
  ESTADO_RECUPERACION,
  ORIGEN_CANCELACION,
  ORIGEN_CITA,
  fechaISO,
  finDia,
  fmtFechaLarga,
  fmtHora,
  inicioDia,
  instanteLocal,
  mayus,
  pesos,
  sumarDias,
} from '../lib/formato'
import { useDatos, useSistema } from '../estado/Sistema'
import { Avatar, Boton, BotonConfirmar, Campo, Cargando, Icono, Insignia, Tarjeta, Vacio, claseEntrada } from '../componentes/ui'
import { irA } from '../lib/ruta'

const ACTIVAS = ['agendada', 'confirmada', 'recuperada']

export default function Agenda() {
  const { ahora, accion } = useSistema()
  const [fecha, setFecha] = useState(null)
  const [formAbierto, setFormAbierto] = useState(false)

  // El día por defecto es el de la hora del sistema (reloj simulado).
  useEffect(() => {
    if (ahora && !fecha) setFecha(fechaISO(ahora))
  }, [ahora, fecha])

  const { datos, cargando } = useDatos(async () => {
    if (!fecha) return null
    const [citas, recuperaciones, catalogos] = await Promise.all([
      consultar(
        supabase
          .from('citas')
          .select('*, clientes(nombre, telefono), servicios(nombre, precio, duracion_minutos)')
          .gte('inicio', inicioDia(fecha))
          .lt('inicio', finDia(fecha))
          .order('inicio'),
      ),
      consultar(
        supabase
          .from('recuperaciones')
          .select('id, cita_cancelada_id, estado, nivel_actual')
          .gte('inicio', inicioDia(fecha))
          .lt('inicio', finDia(fecha)),
      ),
      Promise.all([
        consultar(supabase.from('clientes').select('id, nombre, telefono').order('nombre')),
        consultar(supabase.from('servicios').select('*').eq('activo', true).order('nombre')),
      ]),
    ])
    return { citas, recuperaciones, clientes: catalogos[0], servicios: catalogos[1] }
  }, [fecha])

  const confirmar = (cita) =>
    accion(() => rpc('confirmar_cita', { p_cita_id: cita.id }), {
      exito: (r) => (r?.ok ? `Cita de ${cita.clientes?.nombre} confirmada` : { tipo: 'atencion', titulo: 'No se confirmó', texto: r?.motivo }),
    })

  const cancelar = (cita) =>
    accion(() => rpc('cancelar_cita', { p_cita_id: cita.id, p_origen: 'personal' }), {
      exito: (r) => {
        if (!r?.ok) return { tipo: 'atencion', titulo: 'No se canceló', texto: r?.motivo }
        if (r.estado_recuperacion === 'en_curso')
          return { titulo: 'Cita cancelada: empieza la recuperación', texto: 'RN-14: el sistema buscará un reemplazo automáticamente.' }
        return { tipo: 'atencion', titulo: 'Cita cancelada: horario perdido', texto: 'RN-14: faltan menos de 60 minutos; no se contacta a nadie.' }
      },
    })

  if (!fecha || (cargando && !datos)) return <Cargando />

  const citas = datos?.citas ?? []
  const activas = citas.filter((c) => ACTIVAS.includes(c.estado))
  const recPorCita = Object.fromEntries((datos?.recuperaciones ?? []).map((r) => [r.cita_cancelada_id, r]))
  const ingresos = activas.reduce((s, c) => s + Number(c.servicios?.precio || 0), 0)
  const hoy = ahora ? fechaISO(ahora) : null

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Selector de día y resumen */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Boton variante="secundario" tamano="sm" onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior">
            <Icono nombre="izquierda" className="h-4 w-4" />
          </Boton>
          <input type="date" className={`${claseEntrada} w-44`} value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
          <Boton variante="secundario" tamano="sm" onClick={() => setFecha(sumarDias(fecha, 1))} aria-label="Día siguiente">
            <Icono nombre="derecha" className="h-4 w-4" />
          </Boton>
          {hoy && fecha !== hoy && (
            <Boton variante="fantasma" tamano="sm" onClick={() => setFecha(hoy)}>
              Volver a hoy
            </Boton>
          )}
          <span className="ml-2 whitespace-nowrap text-sm font-medium text-slate-600">{mayus(fmtFechaLarga(instanteLocal(fecha, '12:00')))}</span>
        </div>
        <Boton variante="primario" onClick={() => setFormAbierto((v) => !v)}>
          <Icono nombre="mas" className="h-4 w-4" /> Nueva cita
        </Boton>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Resumen titulo="Citas activas" valor={activas.length} />
        <Resumen titulo="Confirmadas" valor={citas.filter((c) => c.estado === 'confirmada').length} />
        <Resumen titulo="Por confirmar" valor={citas.filter((c) => c.estado === 'agendada').length} />
        <Resumen titulo="Ingresos del día" valor={pesos(ingresos)} />
      </div>

      {formAbierto && (
        <NuevaCita
          fecha={fecha}
          clientes={datos?.clientes ?? []}
          servicios={datos?.servicios ?? []}
          alCerrar={() => setFormAbierto(false)}
        />
      )}

      <Tarjeta titulo="Citas del día" subtitulo="Las cancelaciones con al menos 60 minutos de anticipación inician la recuperación (RN-14)." cuerpo="p-0">
        {citas.length === 0 ? (
          <div className="p-5">
            <Vacio titulo="No hay citas este día" texto="Usa «Nueva cita» para agendar una." />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {citas.map((c) => {
              const rec = recPorCita[c.id]
              const pasada = ahora && new Date(c.fin) <= new Date(ahora)
              const cancelada = c.estado === 'cancelada'
              return (
                <li key={c.id} className={`grid grid-cols-[5.5rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_14rem] items-center gap-4 px-5 py-3.5 ${pasada ? 'opacity-60' : ''} ${cancelada ? 'bg-slate-50/70' : ''}`}>
                  <div className="tabular-nums">
                    <p className={`text-sm font-semibold ${cancelada ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{fmtHora(c.inicio)}</p>
                    <p className="text-xs text-slate-400">hasta {fmtHora(c.fin)}</p>
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar nombre={c.clientes?.nombre} />
                    <div className="min-w-0">
                      <p className={`truncate text-sm font-medium ${cancelada ? 'text-slate-500' : 'text-slate-900'}`}>{c.clientes?.nombre}</p>
                      <p className="text-xs text-slate-500">{c.clientes?.telefono}</p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700">{c.servicios?.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {pesos(c.servicios?.precio)} · {c.servicios?.duracion_minutos} min
                    </p>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Insignia estado={c.estado} mapa={ESTADO_CITA} />
                    <p className="text-[11px] text-slate-500">
                      {ORIGEN_CITA[c.origen]}
                      {c.recordatorio_enviado_en && c.estado === 'agendada' && ' · recordatorio enviado'}
                      {cancelada && c.origen_cancelacion && ` · cancelada ${ORIGEN_CANCELACION[c.origen_cancelacion]}`}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    {rec && (
                      <button
                        type="button"
                        onClick={() => irA('recuperaciones', rec.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-violet-700 hover:bg-violet-50"
                      >
                        <Insignia estado={rec.estado} mapa={ESTADO_RECUPERACION} />
                        <Icono nombre="flecha" className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {c.estado === 'agendada' && !pasada && (
                      <Boton variante="exito" tamano="sm" onClick={() => confirmar(c)}>
                        Confirmar
                      </Boton>
                    )}
                    {ACTIVAS.includes(c.estado) && !pasada && (
                      <BotonConfirmar pregunta="¿Cancelar la cita?" textoSi="Cancelar" onConfirmar={() => cancelar(c)}>
                        Cancelar
                      </BotonConfirmar>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

function Resumen({ titulo, valor }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{titulo}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{valor}</p>
    </div>
  )
}

function NuevaCita({ fecha, clientes, servicios, alCerrar }) {
  const { accion } = useSistema()
  const [form, setForm] = useState({ cliente_id: '', servicio_id: '', fecha, hora: '10:00' })
  const cambiar = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const guardar = async () => {
    if (!form.cliente_id || !form.servicio_id || !form.fecha || !form.hora) return
    const ok = await accion(
      async () => {
        const datos = await consultar(
          supabase
            .from('citas')
            .insert({
              cliente_id: Number(form.cliente_id),
              servicio_id: Number(form.servicio_id),
              inicio: instanteLocal(form.fecha, form.hora),
              origen: 'panel',
            })
            .select('id')
            .single(),
        )
        return datos
      },
      { exito: { titulo: 'Cita agendada', texto: 'Si el horario estaba en recuperación, queda cubierto manualmente (RN-05).' } },
    )
    if (ok) alCerrar()
  }

  return (
    <Tarjeta titulo="Nueva cita" subtitulo="La base de datos calcula la hora de fin y valida el horario de atención y los cruces (RN-01, RN-02).">
      <div className="grid gap-4 md:grid-cols-5">
        <Campo etiqueta="Cliente" className="md:col-span-2">
          <select className={claseEntrada} value={form.cliente_id} onChange={cambiar('cliente_id')}>
            <option value="">Selecciona…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.telefono})
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Servicio">
          <select className={claseEntrada} value={form.servicio_id} onChange={cambiar('servicio_id')}>
            <option value="">Selecciona…</option>
            {servicios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre} · {s.duracion_minutos} min
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Fecha">
          <input type="date" className={claseEntrada} value={form.fecha} onChange={cambiar('fecha')} />
        </Campo>
        <Campo etiqueta="Hora">
          <input type="time" step="900" className={claseEntrada} value={form.hora} onChange={cambiar('hora')} />
        </Campo>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Boton variante="fantasma" onClick={alCerrar}>
          Cerrar
        </Boton>
        <Boton variante="primario" onClick={guardar} disabled={!form.cliente_id || !form.servicio_id}>
          Agendar cita
        </Boton>
      </div>
    </Tarjeta>
  )
}
