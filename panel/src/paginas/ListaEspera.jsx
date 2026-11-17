import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar, rpc } from '../lib/datos'
import { DIAS, ESTADO_INTERES, FRANJA, fmtFecha, fmtFechaHora, textoDias } from '../lib/formato'
import { useDatos, useSistema } from '../estado/Sistema'
import { Avatar, Boton, BotonConfirmar, Campo, Cargando, Icono, Insignia, Tarjeta, Vacio, claseEntrada } from '../componentes/ui'

export default function ListaEspera() {
  const { accion } = useSistema()
  const [formAbierto, setFormAbierto] = useState(false)

  const { datos, cargando } = useDatos(async () => {
    const [lista, intereses, clientes, servicios] = await Promise.all([
      consultar(
        supabase
          .from('lista_espera')
          .select('*, clientes(nombre, telefono), servicios(nombre)')
          .eq('estado', 'activa')
          .order('inscrito_en'),
      ),
      consultar(
        supabase
          .from('intereses_previos')
          .select('*, clientes(nombre), servicios(nombre)')
          .order('preguntado_en', { ascending: false }),
      ),
      consultar(supabase.from('clientes').select('id, nombre, telefono').order('nombre')),
      consultar(supabase.from('servicios').select('id, nombre').eq('activo', true).order('nombre')),
    ])
    return { lista, intereses, clientes, servicios }
  })

  if (cargando && !datos) return <Cargando />

  const retirar = (fila) =>
    accion(() => rpc('retirar_de_lista_espera', { p_cliente_id: fila.cliente_id, p_servicio_id: fila.servicio_id }), {
      exito: { titulo: `${fila.clientes?.nombre} salió de la lista de espera`, texto: 'RN-13: deja de recibir ofertas de ese servicio.' },
    })

  // Agrupar por servicio, en orden de antigüedad (RN-18).
  const porServicio = {}
  for (const f of datos?.lista ?? []) (porServicio[f.servicios?.nombre] ??= []).push(f)

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Primer nivel de búsqueda: se ofrece el horario en orden de antigüedad de inscripción (RN-18). La inscripción dura 30 días (RN-12).
        </p>
        <Boton variante="primario" onClick={() => setFormAbierto((v) => !v)}>
          <Icono nombre="mas" className="h-4 w-4" /> Inscribir cliente
        </Boton>
      </div>

      {formAbierto && <Inscribir clientes={datos?.clientes ?? []} servicios={datos?.servicios ?? []} alCerrar={() => setFormAbierto(false)} />}

      <Tarjeta titulo="Lista de espera activa" subtitulo={`${datos?.lista?.length ?? 0} inscripciones`} cuerpo="p-0">
        {Object.keys(porServicio).length === 0 ? (
          <div className="p-5">
            <Vacio titulo="Nadie en lista de espera" />
          </div>
        ) : (
          Object.entries(porServicio).map(([servicio, filas]) => (
            <div key={servicio}>
              <p className="bg-slate-50 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{servicio}</p>
              <ul className="divide-y divide-slate-100">
                {filas.map((f, i) => (
                  <li key={f.id} className="grid grid-cols-[1.25rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_5rem_13rem] items-center gap-4 px-5 py-3">
                    <span className="text-xs font-semibold text-slate-400">{i + 1}</span>
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar nombre={f.clientes?.nombre} className="h-8 w-8 text-[11px]" />
                      <div>
                        <p className="text-sm font-medium text-slate-900">{f.clientes?.nombre}</p>
                        <p className="text-xs text-slate-500">{f.clientes?.telefono}</p>
                      </div>
                    </div>
                    <div className="text-sm text-slate-700">
                      {FRANJA[f.franja]}
                      <p className="text-xs text-slate-500">{textoDias(f.dias_preferidos)}</p>
                    </div>
                    <div className="text-xs text-slate-500">
                      <p>Inscrita {fmtFechaHora(f.inscrito_en)}</p>
                      <p>Vence {fmtFecha(f.vence_en)}</p>
                    </div>
                    <span className="text-xs text-slate-500">{f.origen === 'chatbot' ? 'WhatsApp' : 'Panel'}</span>
                    <div className="flex justify-end">
                      <BotonConfirmar pregunta="¿Retirar?" textoSi="Retirar" onConfirmar={() => retirar(f)}>
                        Retirar
                      </BotonConfirmar>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Intereses previos"
        subtitulo="Segundo nivel: personas que preguntaron por un horario y no quedaron inscritas; se usan los de los últimos 30 días (RN-19, RN-20)"
        cuerpo="p-0"
      >
        {(datos?.intereses ?? []).length === 0 ? (
          <div className="p-5">
            <Vacio titulo="No hay intereses previos" />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {datos.intereses.map((i) => (
              <li key={i.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_6rem] items-center gap-4 px-5 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar nombre={i.clientes?.nombre} className="h-8 w-8 text-[11px]" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{i.clientes?.nombre}</p>
                    <p className="truncate text-xs italic text-slate-500">«{i.texto_original}»</p>
                  </div>
                </div>
                <div className="text-sm text-slate-700">{i.servicios?.nombre}</div>
                <div className="text-sm text-slate-700">{FRANJA[i.franja]}</div>
                <div className="text-xs text-slate-500">Preguntó {fmtFechaHora(i.preguntado_en)}</div>
                <div className="text-right">
                  <Insignia estado={i.estado} mapa={ESTADO_INTERES} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

function Inscribir({ clientes, servicios, alCerrar }) {
  const { accion } = useSistema()
  const [form, setForm] = useState({ cliente_id: '', servicio_id: '', franja: 'cualquiera', dias: [] })

  const alternarDia = (n) =>
    setForm((f) => ({ ...f, dias: f.dias.includes(n) ? f.dias.filter((d) => d !== n) : [...f.dias, n].sort() }))

  const guardar = async () => {
    const r = await accion(
      () =>
        rpc('inscribir_lista_espera', {
          p_cliente_id: Number(form.cliente_id),
          p_servicio_id: Number(form.servicio_id),
          p_franja: form.franja,
          p_dias: form.dias.length ? form.dias : null,
          p_origen: 'panel',
        }),
      {
        exito: (res) =>
          res?.resultado === 'actualizada'
            ? { tipo: 'info', titulo: 'Inscripción actualizada', texto: 'RN-11: ya estaba inscrita; se actualizó su franja y días.' }
            : { titulo: 'Cliente inscrito en la lista de espera', texto: 'RN-09: recibirá ofertas compatibles con su franja.' },
      },
    )
    if (r) alCerrar()
  }

  return (
    <Tarjeta titulo="Inscribir en la lista de espera" subtitulo="Mínimo: cliente, servicio y franja preferida. Los días son opcionales (RN-10).">
      <div className="grid gap-4 md:grid-cols-3">
        <Campo etiqueta="Cliente">
          <select className={claseEntrada} value={form.cliente_id} onChange={(e) => setForm({ ...form, cliente_id: e.target.value })}>
            <option value="">Selecciona…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.telefono})
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Servicio">
          <select className={claseEntrada} value={form.servicio_id} onChange={(e) => setForm({ ...form, servicio_id: e.target.value })}>
            <option value="">Selecciona…</option>
            {servicios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Franja preferida">
          <select className={claseEntrada} value={form.franja} onChange={(e) => setForm({ ...form, franja: e.target.value })}>
            {Object.entries(FRANJA).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <div className="mt-4">
        <span className="mb-1 block text-xs font-medium text-slate-600">Días preferidos (vacío = cualquier día)</span>
        <div className="flex flex-wrap gap-2">
          {DIAS.map((d) => (
            <button
              key={d.n}
              type="button"
              onClick={() => alternarDia(d.n)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${
                form.dias.includes(d.n) ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {d.corto}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Boton variante="fantasma" onClick={alCerrar}>
          Cerrar
        </Boton>
        <Boton variante="primario" onClick={guardar} disabled={!form.cliente_id || !form.servicio_id}>
          Inscribir
        </Boton>
      </div>
    </Tarjeta>
  )
}
