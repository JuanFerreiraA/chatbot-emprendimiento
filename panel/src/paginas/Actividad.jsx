import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar } from '../lib/datos'
import { fmtFecha, fmtHora, mayus, textoTipo } from '../lib/formato'
import { useDatos } from '../estado/Sistema'
import { Cargando, Regla, Tarjeta, Vacio, claseEntrada } from '../componentes/ui'
import { irA } from '../lib/ruta'

// Registro de actividad: cada decisión del sistema con su motivo y la
// regla que la justifica (RN-32).
export default function Actividad() {
  const [tipo, setTipo] = useState('')
  const [texto, setTexto] = useState('')

  const { datos, cargando } = useDatos(() =>
    consultar(supabase.from('registro_actividad').select('*').order('id', { ascending: false }).limit(100)),
  )

  if (cargando && !datos) return <Cargando />
  const registros = datos ?? []
  const tipos = [...new Set(registros.map((r) => r.tipo))].sort()
  const filtrados = registros.filter(
    (r) => (!tipo || r.tipo === tipo) && (!texto || r.descripcion.toLowerCase().includes(texto.toLowerCase())),
  )

  return (
    <div className="mx-auto max-w-5xl">
      <Tarjeta
        titulo="Decisiones del sistema"
        subtitulo="Últimas 100 entradas, la más reciente primero (RN-32)"
        acciones={
          <>
            <input className={`${claseEntrada} w-52`} placeholder="Buscar…" value={texto} onChange={(e) => setTexto(e.target.value)} />
            <select className={`${claseEntrada} w-56`} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Todos los tipos</option>
              {tipos.map((t) => (
                <option key={t} value={t}>
                  {textoTipo(t)}
                </option>
              ))}
            </select>
          </>
        }
        cuerpo="p-0"
      >
        {filtrados.length === 0 ? (
          <div className="p-5">
            <Vacio titulo="Sin registros" />
          </div>
        ) : (
          <ol className="divide-y divide-slate-100">
            {filtrados.map((r) => (
              <li key={r.id} className="flex gap-4 px-5 py-3">
                <div className="w-28 shrink-0 text-xs tabular-nums text-slate-500">
                  <p className="font-semibold text-slate-700">{fmtHora(r.ocurrido_en)}</p>
                  <p>{mayus(fmtFecha(r.ocurrido_en))}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{textoTipo(r.tipo)}</span>
                    <Regla codigo={r.regla} />
                  </div>
                  <p className="mt-0.5 text-sm text-slate-800">{r.descripcion}</p>
                </div>
                {r.recuperacion_id && (
                  <button type="button" onClick={() => irA('recuperaciones', r.recuperacion_id)} className="self-center text-xs font-medium text-violet-700 hover:underline">
                    Ver horario
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </Tarjeta>
    </div>
  )
}
