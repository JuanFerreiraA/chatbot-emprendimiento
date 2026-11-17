import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar, rpc } from '../lib/datos'
import { TIPO_MENSAJE, fmtFecha, fmtFechaCorta, fmtHora, mayus, minutosEntre } from '../lib/formato'
import { useDatos, useSistema } from '../estado/Sistema'
import { Avatar, Boton, Cargando, Icono, Vacio } from '../componentes/ui'
import { irA } from '../lib/ruta'

// Conversaciones: muestra los mensajes de la tabla "mensajes" con el estilo del
// panel. Cada conversación y cada mensaje indican el canal (Telegram, WhatsApp
// o simulador) y quién escribió (cliente, asistente o personal). Para los
// clientes sin canal se mantiene el simulador de respuestas de la demostración.
const CANALES = {
  telegram: { nombre: 'Telegram', icono: 'avion', clase: 'bg-sky-50 text-sky-700 ring-sky-200' },
  whatsapp: { nombre: 'WhatsApp', icono: 'chatTel', clase: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  simulador: { nombre: 'Simulador', icono: 'pantalla', clase: 'bg-slate-100 text-slate-600 ring-slate-200' },
}
const AUTORES = { cliente: 'Cliente', asistente: 'Asistente', personal: 'Personal' }
const autorDe = (m) => m.autor ?? (m.direccion === 'entrante' ? 'cliente' : 'asistente')

// Canal de una conversación: el del último mensaje que viajó por un canal real;
// si no hay, Telegram cuando el cliente tiene el chat vinculado.
function canalDe(conv, conTelegram) {
  const ultimo = [...conv.mensajes].reverse().find((m) => m.canal === 'telegram' || m.canal === 'whatsapp')
  return ultimo?.canal ?? (conTelegram.has(conv.cliente?.telefono) ? 'telegram' : null)
}

function CanalChip({ canal, prefijo = '', chico = false }) {
  const c = CANALES[canal]
  const tam = chico ? 'gap-1 px-1.5 py-0.5 text-[10px]' : 'gap-1.5 px-2.5 py-1 text-[11px]'
  if (!c)
    return <span className={`inline-flex items-center rounded-full bg-slate-100 font-medium text-slate-500 ring-1 ring-inset ring-slate-200 ${tam}`}>Sin canal</span>
  return (
    <span className={`inline-flex items-center rounded-full font-medium ring-1 ring-inset ${c.clase} ${tam}`}>
      <Icono nombre={c.icono} className={chico ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {prefijo}
      {c.nombre}
    </span>
  )
}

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
          <p className="text-xs text-slate-500">Mensajes de clientes por cada canal</p>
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
            const canal = canalDe(c, conTelegram)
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
                      {autorDe(ultimo) === 'cliente' ? '' : `${AUTORES[autorDe(ultimo)]}: `}
                      {ultimo.contenido}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <CanalChip canal={canal} chico />
                      {pendientes[c.id] && (
                        <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-700">Esperando respuesta</span>
                      )}
                      {derivados.has(c.id) && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Requiere personal</span>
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
          canal={canalDe(seleccion, conTelegram)}
        />
      ) : (
        <div className="flex items-center justify-center p-8">
          <Vacio titulo="Selecciona una conversación" />
        </div>
      )}
    </div>
  )
}

function Conversacion({ conv, pendientes, ahora, derivada, canal }) {
  const { accion, anunciarCitaRecuperada, avisar } = useSistema()
  const final = useRef(null)
  const [borrador, setBorrador] = useState('')

  const nombreCanal = CANALES[canal]?.nombre
  // El personal escribe al cliente: queda como saliente del personal y el bot lo entrega por el canal del cliente.
  const escribir = async (e) => {
    e.preventDefault()
    const contenido = borrador.trim()
    if (!contenido) return
    const r = await accion(
      () => consultar(supabase.from('mensajes').insert({ cliente_id: conv.id, direccion: 'saliente', tipo: 'texto', contenido, autor: 'personal' })),
      { exito: { titulo: 'Mensaje enviado', texto: nombreCanal ? `El asistente lo entrega por ${nombreCanal} en unos segundos.` : 'El cliente no tiene un canal vinculado: queda pendiente.' }, motor: false },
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
            autor: 'cliente',
            canal: 'simulador',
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
        {canal ? (
          <CanalChip canal={canal} prefijo="Conversación por " />
        ) : (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-500 ring-1 ring-inset ring-slate-200">Sin canal · simulador</span>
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

      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-6 py-5">
        {conv.mensajes.map((m, i) => {
          const dia = fmtFecha(m.enviado_en)
          const separador = i === 0 || dia !== fmtFecha(conv.mensajes[i - 1].enviado_en)
          const autor = autorDe(m)
          const delCliente = autor === 'cliente'
          const pendiente = !delCliente && !m.entregado_en && canal && ahora && new Date(ahora) - new Date(m.enviado_en) < 12 * 3600000
          const estilo = {
            cliente: 'bg-white ring-slate-200',
            asistente: 'bg-violet-50 ring-violet-200',
            personal: 'bg-white ring-violet-300 border-l-4 border-l-violet-600',
          }[autor]
          return (
            <div key={m.id}>
              {separador && (
                <div className="my-2 flex items-center gap-3">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{mayus(dia)}</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
              )}
              <div className={`flex ${delCliente ? 'justify-start' : 'justify-end'}`}>
                <div className={`max-w-[75%] rounded-lg px-3.5 py-2.5 ring-1 ring-inset ${estilo}`}>
                  <div className="mb-1 flex items-center gap-2">
                    <span className={`text-[11px] font-semibold ${autor === 'cliente' ? 'text-slate-600' : 'text-violet-700'}`}>
                      {autor === 'cliente' ? nombre.split(' ')[0] : AUTORES[autor]}
                    </span>
                    {m.tipo !== 'texto' && (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                        {TIPO_MENSAJE[m.tipo]}
                      </span>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-800">{m.contenido}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    <span>{fmtHora(m.enviado_en)}</span>
                    {m.canal ? (
                      <CanalChip canal={m.canal} chico />
                    ) : pendiente ? (
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700 ring-1 ring-inset ring-amber-200">Pendiente de entrega</span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-500 ring-1 ring-inset ring-slate-200">Demo</span>
                    )}
                    {!delCliente && m.canal && m.canal !== 'simulador' && m.entregado_en && <span>· entregado</span>}
                  </div>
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
          placeholder={`Escribir a ${nombre.split(' ')[0]}${nombreCanal ? ` por ${nombreCanal}` : ''} (como personal)…`}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-violet-500 focus:outline-none"
        />
        <Boton variante="primario" tamano="sm" type="submit" disabled={!borrador.trim()}>
          Enviar
        </Boton>
      </form>

      {/* Simulación de respuestas del cliente (solo para clientes sin canal) */}
      {canal ? (
        <div className="border-t border-slate-200 bg-white px-5 py-2.5 text-xs text-slate-500">
          {pendientes.length
            ? `Esperando la respuesta del cliente por ${nombreCanal}.`
            : `El cliente responde por ${nombreCanal}; el asistente atiende sus mensajes.`}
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
