import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { consultar } from '../lib/datos'
import { useDatos, useSistema } from '../estado/Sistema'
import { Icono } from './ui'
import BarraDemo from './BarraDemo'
import Avisos from './Avisos'
import PanelDemo from './PanelDemo'
import Agenda from '../paginas/Agenda'
import Recuperaciones from '../paginas/Recuperaciones'
import Mensajes from '../paginas/Mensajes'
import ListaEspera from '../paginas/ListaEspera'
import Indicadores from '../paginas/Indicadores'
import Actividad from '../paginas/Actividad'
import Configuracion from '../paginas/Configuracion'

const PAGINAS = [
  { id: 'agenda', titulo: 'Agenda del día', icono: 'agenda', componente: Agenda },
  { id: 'recuperaciones', titulo: 'Recuperaciones', icono: 'recuperar', componente: Recuperaciones },
  { id: 'mensajes', titulo: 'Mensajes', icono: 'mensajes', componente: Mensajes },
  { id: 'lista', titulo: 'Lista de espera', icono: 'lista', componente: ListaEspera },
  { id: 'indicadores', titulo: 'Indicadores', icono: 'indicadores', componente: Indicadores },
  { id: 'actividad', titulo: 'Registro de actividad', icono: 'actividad', componente: Actividad },
  { id: 'configuracion', titulo: 'Configuración', icono: 'ajustes', componente: Configuracion },
]

// Navegación por la dirección (#agenda, #recuperaciones/3, #mensajes/5).
function leerRuta() {
  const [pagina, parametro] = window.location.hash.replace(/^#\/?/, '').split('/')
  return { pagina: PAGINAS.some((p) => p.id === pagina) ? pagina : 'agenda', parametro: parametro || null }
}

export default function Estructura() {
  const { config, usuario, estadoTiempoReal } = useSistema()
  const [ruta, setRuta] = useState(leerRuta)
  const [demoAbierto, setDemoAbierto] = useState(false)

  // Atajo para los controles de la demostración: Ctrl + Alt + D.
  useEffect(() => {
    const tecla = (e) => {
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        setDemoAbierto((v) => !v)
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  useEffect(() => {
    const alCambiar = () => setRuta(leerRuta())
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])

  // Contadores del menú: búsquedas activas y respuestas pendientes de clientes.
  const { datos: contadores } = useDatos(async () => {
    const [recs, ofertas, recordatorios] = await Promise.all([
      consultar(supabase.from('recuperaciones').select('id', { count: 'exact', head: true }).in('estado', ['en_curso', 'pausada'])),
      consultar(supabase.from('ofertas').select('id', { count: 'exact', head: true }).eq('estado', 'enviada')),
      consultar(
        supabase.from('citas').select('id', { count: 'exact', head: true }).eq('estado', 'agendada').not('recordatorio_enviado_en', 'is', null),
      ),
    ])
    return { recuperaciones: recs, mensajes: ofertas + recordatorios }
  })

  const actual = PAGINAS.find((p) => p.id === ruta.pagina)
  const Pagina = actual.componente
  const conectado = estadoTiempoReal === 'SUBSCRIBED'

  return (
    <div className="flex h-full">
      {/* Menú lateral */}
      <aside className="flex w-60 shrink-0 flex-col bg-slate-900 text-slate-300">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{config?.nombre_negocio ?? 'Panel de control'}</p>
            <p className="text-[11px] text-slate-400">Recuperación de citas</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {PAGINAS.map((p) => {
            const activo = p.id === ruta.pagina
            const contador = p.id === 'recuperaciones' ? contadores?.recuperaciones : p.id === 'mensajes' ? contadores?.mensajes : 0
            return (
              <a
                key={p.id}
                href={`#${p.id}`}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  activo ? 'bg-violet-600 text-white' : 'hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icono nombre={p.icono} className="h-[18px] w-[18px]" />
                <span className="flex-1">{p.titulo}</span>
                {contador > 0 && (
                  <span className={`rounded-full px-1.5 text-[11px] font-semibold ${activo ? 'bg-white/20 text-white' : 'bg-fuchsia-500 text-white'}`}>
                    {contador}
                  </span>
                )}
              </a>
            )
          })}
        </nav>
        <div className="border-t border-slate-800 px-5 py-4 text-xs">
          <div className="flex items-center gap-2" title={`Tiempo real: ${estadoTiempoReal}`}>
            <span className={`h-2 w-2 rounded-full ${conectado ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
            <span>{conectado ? 'Tiempo real conectado' : 'Conectando tiempo real…'}</span>
          </div>
          <p className="mt-2 truncate text-slate-400" title={usuario?.email}>
            {usuario?.email}
          </p>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="mt-2 inline-flex items-center gap-1.5 text-slate-400 hover:text-white"
          >
            <Icono nombre="salir" className="h-4 w-4" /> Cerrar sesión
          </button>
          <button
            type="button"
            onClick={() => setDemoAbierto((v) => !v)}
            className="mt-3 block text-[11px] text-slate-600 hover:text-slate-300"
          >
            Modo demostración
          </button>
        </div>
      </aside>

      {/* Contenido */}
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraDemo titulo={actual.titulo} />
        <main className="flex-1 overflow-y-auto px-6 py-6">
          <Pagina parametro={ruta.parametro} />
        </main>
      </div>

      <PanelDemo abierto={demoAbierto} alCerrar={() => setDemoAbierto(false)} />
      <Avisos />
    </div>
  )
}
