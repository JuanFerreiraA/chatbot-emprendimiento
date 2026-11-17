import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar, rpc } from '../lib/datos'
import { TIPO_MENSAJE, fmtFecha, fmtFechaCorta, fmtHora, mayus, minutosEntre } from '../lib/formato'
import { useDatos, useSistema } from '../estado/Sistema'
import { Avatar, Boton, Cargando, Icono, Vacio } from '../componentes/ui'
import { irA } from '../lib/ruta'

// Conversaciones: muestra los mensajes de la tabla "mensajes". Con el bot de
// Telegram (etapa 3), los clientes vinculados responden desde Telegram y el
// personal puede escribirles desde aquí; para los clientes sin Telegram se
// mantiene el simulador de respuestas.
export default function Mensajes({ parametro }) {
  const { ahora } = useSistema()

  const { datos, cargando } = useDatos(async () => {
    const [mensajes, recordatorios, ofertas, conversaciones, vinculos] = await Promise.all([
      consultar(supabase.from('mensajes').select('*, clientes(nombre, telefono)').order('enviado_en').order('id')),
      consultar(
        supabase
          .from('citas')
          .select('id, cliente_id, inicio, servicios(nombre)')
          .eq('estado', 'agendada')
          .not('recordatorio_enviado_en', 'is', null),
      ),
      consultar(
        supabase
          .from('ofertas')
          .select('id, cliente_id, estado, vence_en, respuesta, recuperaciones(estado, inicio, servicios(nombre))')
          .in('estado', ['enviada', 'vencida']),
      ),
      consultar(supabase.from('conversaciones').select('*').eq('requiere_personal', true)),
      consultar(supabase.from('vinculos_telegram').select('telefono').eq('etapa', 'vinculado')),
    ])
    return { mensajes, recordatorios, ofertas, conversaciones, vinculos }
  })

  if (cargando && !datos) return <Cargando />

  // Respuestas pendientes por cliente (recordatorios y ofertas).
  const pendientes = {}
  const agregar = (id, p) => (pendientes[id] = [...(pendientes[id] ?? []), p])
  for (const c of datos?.recordatorios ?? []) agregar(c.cliente_id, { tipo: 'recordatorio', ...c })
  for (const o of datos?.ofertas ?? []) {
    const recActiva = ['en_curso', 'pausada'].includes(o.recuperaciones?.estado)
    if (o.estado === 'enviada') agregar(o.cliente_id, { tipo: 'oferta', ...o })
    else if (o.estado === 'vencida' && recActiva && !o.respuesta) agregar(o.cliente_id, { tipo: 'tardia', ...o })
  }
  const derivadas = new Map((datos?.conversaciones ?? []).map((c) => [c.cliente_id, c]))
  const derivados = new Set(derivadas.keys())
  const conTelegram = new Set((datos?.vinculos ?? []).map((v) => v.telefono))

  // Conversaciones agrupadas por cliente, la más reciente primero.
  const porCliente = new Map()
  for (const m of datos?.mensajes ?? []) {
    const actual = porCliente.get(m.cliente_id) ?? { id: m.cliente_id, cliente: m.clientes, mensajes: [] }
    actual.mensajes.push(m)
    porCliente.set(m.cliente_id, actual)
  }
  const conversaciones = [...porCliente.values()].sort((a, b) => {
    const pa = pendientes[a.id] ? 1 : 0
    const pb = pendientes[b.id] ? 1 : 0
    if (pa !== pb) return pb - pa
    return new Date(b.mensajes.at(-1).enviado_en) - new Date(a.mensajes.at(-1).enviado_en)
  })

  const seleccionId = Number(parametro) || conversaciones[0]?.id
  const seleccion = porCliente.get(seleccionId)

  return (
    <div className="mx-auto grid h-[calc(100vh-8.5rem)] max-w-7xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[20rem_1fr]">
      {/* Lista de conversaciones */}
      <div className="flex min-h-0 flex-col border-r border-slate-200">
        <div className="border-b border-slate-100 px-4 py-3">
          <p className="text-sm font-semibold text-slate-900">Conversaciones</p>
          <p className="text-xs text-slate-500">Mensajes del asistente por Telegram</p>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {conversaciones.length === 0 && (
            <li className="p-4">
              <Vacio titulo="Sin mensajes todavía" />
            </li>
          )}
          {conversaciones.map((c) => {
            const ultimo = c.mensajes.at(-1)
            const activo = c.id === seleccionId
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => irA('mensajes', c.id)}
                  className={`flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left ${activo ? 'bg-violet-50' : 'hover:bg-slate-50'}`}
                >
                  <Avatar nombre={c.cliente?.nombre} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-slate-900">{c.cliente?.nombre}</p>
                      <span className="shrink-0 text-[11px] text-slate-400">{fmtHora(ultimo.enviado_en)}</span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {ultimo.direccion === 'entrante' ? '' : 'Tú: '}
                      {ultimo.contenido}
                    </p>
                    <div className="mt-1 flex gap-1.5">
                      {pendientes[c.id] && (
                        <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-700">Esperando respuesta</span>
                      )}
                      {derivados.has(c.id) && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Requiere personal</span>
                      )}
                      {conTelegram.has(c.cliente?.telefono) && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700">Telegram</span>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {/* Conversación seleccionada */}
      {seleccion ? (
        <Conversacion
          conv={seleccion}
          pendientes={pendientes[seleccion.id] ?? []}
          ahora={ahora}
          derivada={derivadas.get(seleccion.id)}
          telegram={conTelegram.has(seleccion.cliente?.telefono)}
        />
      ) : (
        <div className="flex items-center justify-center p-8">
          <Vacio titulo="Selecciona una conversación" />
        </div>
      )}
    </div>
  )
}

function Conversacion({ conv, pendientes, ahora, derivada, telegram }) {
  const { accion, anunciarCitaRecuperada, avisar } = useSistema()
  const final = useRef(null)
  const [borrador, setBorrador] = useState('')

  // El personal escribe al cliente: queda como saliente y el bot lo entrega por Telegram.
  const escribir = async (e) => {
    e.preventDefault()
    const contenido = borrador.trim()
    if (!contenido) return
    const r = await accion(
      () => consultar(supabase.from('mensajes').insert({ cliente_id: conv.id, direccion: 'saliente', tipo: 'texto', contenido })),
      { exito: { titulo: 'Mensaje enviado', texto: telegram ? 'El bot lo entrega por Telegram en unos segundos.' : 'El cliente no tiene Telegram vinculado: queda pendiente.' }, motor: false },
    )
    if (r !== undefined) setBorrador('')
  }
  const atender = () =>
    accion(() => rpc('atender_conversacion', { p_cliente_id: conv.id }), {
      exito: { titulo: 'Conversación atendida', texto: 'RN-30: el asistente vuelve a responder a este cliente.' },
      motor: false,
    })

  useEffect(() => {
    final.current?.scrollIntoView({ block: 'end' })
  }, [conv.id, conv.mensajes.length])

  // Guarda la respuesta del cliente como mensaje entrante y luego llama a la
  // función correspondiente (ninguna función la guarda por sí sola).
  const responder = (contenido, referencia, funcion, exito) =>
    accion(
      async () => {
        await consultar(
          supabase.from('mensajes').insert({
            cliente_id: conv.id,
            direccion: 'entrante',
            tipo: 'texto',
            contenido,
            ...referencia,
          }),
        )
        return funcion()
      },
      { exito },
    )

  const nombre = conv.cliente?.nombre ?? ''

  const aceptar = async (oferta) => {
    const r = await responder('1', { oferta_id: oferta.id }, () => rpc('aceptar_oferta', { p_oferta_id: oferta.id }))
    if (r?.aceptada) anunciarCitaRecuperada(r.cita_id)
    else if (r) avisar('atencion', 'El horario ya no estaba disponible', `RN-27: ${r.motivo}. ${nombre} conserva su lugar en la lista de espera.`)
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
        <Avatar nombre={nombre} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">{nombre}</p>
          <p className="text-xs text-slate-500">{conv.cliente?.telefono}</p>
        </div>
        {telegram ? (
          <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-medium text-sky-700">Vinculado a Telegram</span>
        ) : (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-500">Sin Telegram · simulador</span>
        )}
      </div>

      {derivada && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5">
          <p className="text-sm text-amber-800">
            <span className="font-semibold">Requiere personal (RN-29):</span> {derivada.motivo_derivacion ?? 'sin motivo'}
          </p>
          <Boton variante="primario" tamano="sm" onClick={atender}>
            Marcar como atendida
          </Boton>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-6 py-4">
        {conv.mensajes.map((m, i) => {
          const dia = fmtFecha(m.enviado_en)
          const separador = i === 0 || dia !== fmtFecha(conv.mensajes[i - 1].enviado_en)
          const saliente = m.direccion === 'saliente'
          return (
            <div key={m.id}>
              {separador && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-lg bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-sm">{mayus(dia)}</span>
                </div>
              )}
              <div className={`flex ${saliente ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[75%] rounded-xl px-3 py-2 text-sm shadow-sm ${saliente ? 'rounded-tr-sm bg-[#d9fdd3]' : 'rounded-tl-sm bg-white'}`}>
                  {saliente && m.tipo !== 'texto' && (
                    <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">{TIPO_MENSAJE[m.tipo]}</p>
                  )}
                  <p className="whitespace-pre-wrap text-slate-800">{m.contenido}</p>
                  <p className="mt-0.5 text-right text-[10px] text-slate-500">
                    {fmtHora(m.enviado_en)}
                    {saliente && telegram && m.entregado_en && <span className="ml-1">· entregado</span>}
                    {saliente && telegram && !m.entregado_en && ahora && new Date(ahora) - new Date(m.enviado_en) < 12 * 3600000 && (
                      <span className="ml-1">· pendiente</span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )
        })}
        <div ref={final} />
      </div>

      {/* El personal escribe al cliente */}
      <form onSubmit={escribir} className="flex items-center gap-2 border-t border-slate-200 bg-white px-5 py-2.5">
        <input
          value={borrador}
          onChange={(e) => setBorrador(e.target.value)}
          maxLength={1000}
          placeholder={`Escribir a ${nombre.split(' ')[0]}${telegram ? ' por Telegram' : ''}…`}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-violet-500 focus:outline-none"
        />
        <Boton variante="primario" tamano="sm" type="submit" disabled={!borrador.trim()}>
          Enviar
        </Boton>
      </form>

      {/* Simulación de respuestas del cliente (solo para clientes sin Telegram) */}
      {telegram ? (
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-xs text-slate-500">
          {pendientes.length
            ? 'Esperando la respuesta del cliente por Telegram.'
            : 'El cliente responde por Telegram; el asistente atiende sus mensajes.'}
        </div>
      ) : (
      <div className="border-t border-slate-200 bg-slate-50 px-5 py-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Icono nombre="usuario" className="h-3.5 w-3.5" /> Simular respuesta de {nombre.split(' ')[0]}
        </p>
        {pendientes.length === 0 ? (
          <p className="text-sm text-slate-500">No hay recordatorios ni ofertas esperando respuesta de este cliente.</p>
        ) : (
          <div className="space-y-2">
            {pendientes.map((p) => {
              if (p.tipo === 'recordatorio')
                return (
                  <Opcion key={`r${p.id}`} texto={`Recordatorio de ${p.servicios?.nombre}, ${fmtFechaCorta(p.inicio)} a las ${fmtHora(p.inicio)}`}>
                    <Boton
                      variante="exito"
                      tamano="sm"
                      onClick={() =>
                        responder('1', { cita_id: p.id }, () => rpc('confirmar_cita', { p_cita_id: p.id }), {
                          titulo: `${nombre} confirmó su cita`,
                          texto: 'RN-07: la cita pasa a confirmada.',
                        })
                      }
                    >
                      Responde 1 · Confirmar
                    </Boton>
                    <Boton
                      variante="peligro"
                      tamano="sm"
                      onClick={() =>
                        responder('2', { cita_id: p.id }, () => rpc('cancelar_cita', { p_cita_id: p.id, p_origen: 'cliente_recordatorio' }), (r) =>
                          r?.estado_recuperacion === 'en_curso'
                            ? { titulo: `${nombre} canceló desde el recordatorio`, texto: 'RN-07 y RN-14: empieza la búsqueda de reemplazo.' }
                            : { tipo: 'atencion', titulo: `${nombre} canceló`, texto: 'RN-14: faltan menos de 60 minutos, el horario se pierde.' },
                        )
                      }
                    >
                      Responde 2 · Cancelar
                    </Boton>
                  </Opcion>
                )
              if (p.tipo === 'oferta') {
                const quedan = ahora ? minutosEntre(ahora, p.vence_en) : null
                return (
                  <Opcion
                    key={`o${p.id}`}
                    texto={`Oferta de ${p.recuperaciones?.servicios?.nombre}, ${fmtFechaCorta(p.recuperaciones?.inicio)} a las ${fmtHora(p.recuperaciones?.inicio)}`}
                    detalle={quedan !== null ? (quedan > 0 ? `vence a las ${fmtHora(p.vence_en)} (quedan ${quedan} min)` : 'plazo cumplido; el motor la cerrará') : ''}
                  >
                    <Boton variante="exito" tamano="sm" onClick={() => aceptar(p)}>
                      Responde 1 · Aceptar
                    </Boton>
                    <Boton
                      variante="peligro"
                      tamano="sm"
                      onClick={() =>
                        responder('2', { oferta_id: p.id }, () => rpc('rechazar_oferta', { p_oferta_id: p.id }), {
                          titulo: `${nombre} rechazó la oferta`,
                          texto: 'RN-13: conserva su lugar en la lista de espera; se ofrece al siguiente.',
                        })
                      }
                    >
                      Responde 2 · Rechazar
                    </Boton>
                  </Opcion>
                )
              }
              return (
                <Opcion key={`t${p.id}`} texto={`Oferta vencida de ${p.recuperaciones?.servicios?.nombre}`} detalle="respuesta fuera de plazo (RN-27)">
                  <Boton variante="secundario" tamano="sm" onClick={() => aceptar(p)}>
                    Responde 1 tarde
                  </Boton>
                </Opcion>
              )
            })}
          </div>
        )}
      </div>
      )}
    </div>
  )
}

function Opcion({ texto, detalle, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
      <div className="min-w-0">
        <p className="text-sm text-slate-800">{texto}</p>
        {detalle && <p className="text-xs text-slate-500">{detalle}</p>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}
