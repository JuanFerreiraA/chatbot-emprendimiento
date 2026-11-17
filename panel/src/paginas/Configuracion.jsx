import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar, rpc } from '../lib/datos'
import { DIAS, fmtFechaHora } from '../lib/formato'
import { useSistema } from '../estado/Sistema'
import { Boton, Campo, Cargando, Icono, Regla, Tarjeta, claseEntrada } from '../componentes/ui'

const NUMEROS = [
  { k: 'horas_recordatorio', t: 'Anticipación del recordatorio', u: 'horas', r: 'RN-06' },
  { k: 'dias_vigencia_lista', t: 'Vigencia de la inscripción en lista de espera', u: 'días', r: 'RN-12' },
  { k: 'minutos_minimos_recuperacion', t: 'Anticipación mínima para buscar reemplazo', u: 'minutos', r: 'RN-14' },
  { k: 'dias_max_interes_previo', t: 'Antigüedad máxima de intereses previos', u: 'días', r: 'RN-19' },
  { k: 'minutos_plazo_oferta', t: 'Plazo de respuesta a una oferta', u: 'minutos', r: 'RN-22' },
  { k: 'max_ofertas_por_dia', t: 'Máximo de ofertas por persona al día', u: 'ofertas', r: 'RN-24' },
]

const HORAS = ['hora_apertura', 'hora_cierre', 'hora_inicio_contacto', 'hora_fin_contacto', 'fin_franja_manana']
// Migración 08: descanso opcional (vacío = el negocio no cierra al mediodía).
const DESCANSO = ['inicio_descanso', 'fin_descanso']

// Revisa el descanso antes de guardar, con un mensaje claro (la base de datos
// tiene la misma regla y rechazaría el cambio de todas formas).
function errorDescanso(f) {
  const ini = f.inicio_descanso, fin = f.fin_descanso
  if (!ini && !fin) return null
  if (!ini || !fin) return 'Escribe el inicio y el fin del descanso, o deja los dos vacíos.'
  if (fin <= ini) return 'El fin del descanso debe ser después del inicio.'
  if (ini <= f.hora_apertura || fin >= f.hora_cierre) return 'El descanso debe quedar entre la apertura y el cierre.'
  return null
}

// Migración 10: dirección opcional que el bot le da al cliente (5 a 200 caracteres).
function errorDireccion(d) {
  const t = (d ?? '').trim()
  if (!t) return null
  if (t.length < 5) return 'La dirección es muy corta. Escríbela completa o déjala vacía.'
  if (t.length > 200) return 'La dirección puede tener máximo 200 caracteres.'
  return null
}

export default function Configuracion() {
  const { config, accion } = useSistema()
  const [form, setForm] = useState(null)

  useEffect(() => {
    if (config && !form) {
      const f = { ...config }
      for (const h of [...HORAS, ...DESCANSO]) f[h] = (config[h] ?? '').slice(0, 5)
      f.direccion = config.direccion ?? ''
      setForm(f)
    }
  }, [config, form])

  if (!form) return <Cargando />

  const cambiar = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const alternarDia = (n) =>
    setForm((f) => ({
      ...f,
      dias_atencion: f.dias_atencion.includes(n) ? f.dias_atencion.filter((d) => d !== n) : [...f.dias_atencion, n].sort(),
    }))

  const guardar = async () => {
    const ok = await accion(
      async () => {
        const problema = errorDescanso(form)
        if (problema) throw new Error(problema)
        const problemaDireccion = errorDireccion(form.direccion)
        if (problemaDireccion) throw new Error(problemaDireccion)
        const cambios = {
          nombre_negocio: form.nombre_negocio,
          direccion: form.direccion.trim() || null,
          dias_atencion: form.dias_atencion,
          ...Object.fromEntries(HORAS.map((h) => [h, form[h]])),
          ...Object.fromEntries(DESCANSO.map((h) => [h, form[h] || null])),
          ...Object.fromEntries(NUMEROS.map(({ k }) => [k, Number(form[k])])),
        }
        // Los update a configuracion llevan "where id" (fila única).
        await consultar(supabase.from('configuracion').update(cambios).eq('id', true))
        return true
      },
      { exito: 'Configuración guardada', motor: false },
    )
    if (ok) setForm(null)
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-5">
        <Tarjeta titulo="Negocio y horarios" subtitulo="Valores configurables de la sección 13 de las reglas de negocio">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre del negocio" className="sm:col-span-2">
              <input className={claseEntrada} value={form.nombre_negocio} onChange={cambiar('nombre_negocio')} />
            </Campo>
            <Campo
              etiqueta="Dirección del centro"
              ayuda="El asistente se la da al cliente que pregunta dónde quedan. Si la dejas vacía, le ofrece pasar la pregunta al personal."
              className="sm:col-span-2"
            >
              <input
                className={claseEntrada}
                value={form.direccion}
                maxLength={200}
                placeholder="Por ejemplo: Calle 10 # 5-20, barrio El Poblado, Medellín"
                onChange={cambiar('direccion')}
              />
            </Campo>
            <div className="sm:col-span-2">
              <span className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-600">
                Días de atención y de contacto <Regla codigo="RN-01" />
              </span>
              <div className="flex flex-wrap gap-2">
                {DIAS.map((d) => (
                  <button
                    key={d.n}
                    type="button"
                    onClick={() => alternarDia(d.n)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${
                      form.dias_atencion.includes(d.n) ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {d.largo}
                  </button>
                ))}
              </div>
            </div>
            <Campo etiqueta="Apertura (RN-01)">
              <input type="time" className={claseEntrada} value={form.hora_apertura} onChange={cambiar('hora_apertura')} />
            </Campo>
            <Campo etiqueta="Cierre (RN-01)">
              <input type="time" className={claseEntrada} value={form.hora_cierre} onChange={cambiar('hora_cierre')} />
            </Campo>
            <Campo etiqueta="Inicio del descanso (RN-01)" ayuda="Por ejemplo, almuerzo. Déjalo vacío si el negocio no cierra.">
              <input type="time" className={claseEntrada} value={form.inicio_descanso} onChange={cambiar('inicio_descanso')} />
            </Campo>
            <Campo etiqueta="Fin del descanso (RN-01)" ayuda="En ese rango no se agendan citas ni se ofrecen horarios.">
              <input type="time" className={claseEntrada} value={form.fin_descanso} onChange={cambiar('fin_descanso')} />
            </Campo>
            <Campo etiqueta="Inicio del horario de contacto (RN-23)">
              <input type="time" className={claseEntrada} value={form.hora_inicio_contacto} onChange={cambiar('hora_inicio_contacto')} />
            </Campo>
            <Campo etiqueta="Fin del horario de contacto (RN-23)">
              <input type="time" className={claseEntrada} value={form.hora_fin_contacto} onChange={cambiar('hora_fin_contacto')} />
            </Campo>
            <Campo etiqueta="Fin de la franja de la mañana (RN-10)" ayuda="Un horario pertenece a la franja en la que empieza.">
              <input type="time" className={claseEntrada} value={form.fin_franja_manana} onChange={cambiar('fin_franja_manana')} />
            </Campo>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Parámetros de la recuperación">
          <div className="grid gap-4 sm:grid-cols-2">
            {NUMEROS.map(({ k, t, u, r }) => (
              <Campo key={k} etiqueta={`${t} (${r})`}>
                <div className="flex items-center gap-2">
                  <input type="number" min="0" className={claseEntrada} value={form[k]} onChange={cambiar(k)} />
                  <span className="w-16 text-xs text-slate-500">{u}</span>
                </div>
              </Campo>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <Boton variante="primario" onClick={guardar}>
              Guardar cambios
            </Boton>
          </div>
        </Tarjeta>
      </div>

      <PruebaConexion />
    </div>
  )
}

// Prueba de conexión (sección 8 de la guía): sesión, conteo de citas,
// hora del sistema y estado del tiempo real.
function PruebaConexion() {
  const { usuario, config, estadoTiempoReal, ultimoMotor } = useSistema()
  const [resultado, setResultado] = useState(null)
  const [probando, setProbando] = useState(false)

  const probar = async () => {
    setProbando(true)
    try {
      const [citas, hora] = await Promise.all([
        consultar(supabase.from('citas').select('*', { count: 'exact', head: true })),
        rpc('ahora'),
      ])
      setResultado({ ok: true, citas, hora })
    } catch (e) {
      setResultado({ ok: false, error: e.message })
    } finally {
      setProbando(false)
    }
  }

  useEffect(() => {
    probar()
  }, [])

  const filas = [
    ['Sesión', usuario?.email ?? '—', Boolean(usuario)],
    ['Citas en la base de datos', resultado?.ok ? resultado.citas : '—', resultado?.ok && resultado.citas > 0],
    ['Hora del sistema', resultado?.ok ? fmtFechaHora(resultado.hora) : '—', resultado?.ok],
    ['Reloj', config?.reloj_simulado ? 'Simulado (demostración)' : 'Hora real', true],
    ['Tiempo real', estadoTiempoReal === 'SUBSCRIBED' ? 'Conectado' : estadoTiempoReal, estadoTiempoReal === 'SUBSCRIBED'],
    ['Motor', ultimoMotor ? `Última ejecución ${ultimoMotor.toLocaleTimeString('es-CO')}` : 'Pendiente', Boolean(ultimoMotor)],
  ]

  return (
    <Tarjeta
      titulo="Prueba de conexión"
      subtitulo="Con la demo recién reiniciada: 9 citas y 17/11/2026, 9:30"
      acciones={
        <Boton variante="secundario" tamano="sm" onClick={probar} ocupado={probando}>
          Probar
        </Boton>
      }
    >
      <ul className="space-y-3">
        {filas.map(([t, v, ok]) => (
          <li key={t} className="flex items-start gap-2.5">
            <Icono nombre={ok ? 'check' : 'alerta'} className={`mt-0.5 h-4 w-4 shrink-0 ${ok ? 'text-emerald-600' : 'text-amber-500'}`} />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">{t}</p>
              <p className="truncate text-sm font-medium text-slate-800">{String(v)}</p>
            </div>
          </li>
        ))}
      </ul>
      {resultado && !resultado.ok && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{resultado.error}</p>}
      <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-400">{import.meta.env.VITE_SUPABASE_URL}</p>
    </Tarjeta>
  )
}
