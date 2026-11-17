// Componentes visuales reutilizables del panel.
import { useEffect, useState } from 'react'

export function Insignia({ estado, mapa, texto, className = '' }) {
  const e = mapa?.[estado]
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        e?.color ?? 'bg-slate-100 text-slate-600 ring-slate-200'
      } ${className}`}
    >
      {texto ?? e?.texto ?? estado}
    </span>
  )
}

export function Regla({ codigo }) {
  if (!codigo) return null
  return (
    <span className="inline-flex items-center rounded-md bg-violet-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-violet-700">
      {codigo}
    </span>
  )
}

export function Tarjeta({ titulo, subtitulo, acciones, children, className = '', cuerpo = 'p-5' }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(titulo || acciones) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div>
            {titulo && <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>}
            {subtitulo && <p className="mt-0.5 text-xs text-slate-500">{subtitulo}</p>}
          </div>
          {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
        </header>
      )}
      <div className={cuerpo}>{children}</div>
    </section>
  )
}

const ESTILOS_BOTON = {
  primario: 'bg-violet-600 text-white hover:bg-violet-700 shadow-sm',
  secundario: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50',
  peligro: 'bg-white text-rose-600 ring-1 ring-inset ring-rose-200 hover:bg-rose-50',
  peligroLleno: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
  exito: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  fantasma: 'text-slate-600 hover:bg-slate-100',
}

export function Boton({ variante = 'secundario', tamano = 'md', className = '', ocupado, children, disabled, onClick, ...resto }) {
  const [trabajando, setTrabajando] = useState(false)
  const t = tamano === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'
  const manejar = async (e) => {
    if (!onClick) return
    const r = onClick(e)
    if (r && typeof r.then === 'function') {
      setTrabajando(true)
      try {
        await r
      } finally {
        setTrabajando(false)
      }
    }
  }
  const inactivo = disabled || ocupado || trabajando
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${t} ${ESTILOS_BOTON[variante]} ${className}`}
      disabled={inactivo}
      onClick={manejar}
      {...resto}
    >
      {(ocupado || trabajando) && <Girador />}
      {children}
    </button>
  )
}

// Botón que pide confirmación en un segundo clic (sin ventanas emergentes).
export function BotonConfirmar({ children, pregunta = '¿Seguro?', onConfirmar, variante = 'peligro', tamano = 'sm', textoSi = 'Sí' }) {
  const [preguntando, setPreguntando] = useState(false)
  useEffect(() => {
    if (!preguntando) return
    const t = setTimeout(() => setPreguntando(false), 5000)
    return () => clearTimeout(t)
  }, [preguntando])
  if (!preguntando)
    return (
      <Boton variante={variante} tamano={tamano} onClick={() => setPreguntando(true)}>
        {children}
      </Boton>
    )
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-xs text-slate-500">{pregunta}</span>
      <Boton
        variante={variante === 'peligro' ? 'peligroLleno' : 'primario'}
        tamano={tamano}
        onClick={async () => {
          await onConfirmar()
          setPreguntando(false)
        }}
      >
        {textoSi}
      </Boton>
      <Boton variante="fantasma" tamano={tamano} onClick={() => setPreguntando(false)}>
        No
      </Boton>
    </span>
  )
}

export function Girador({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Girador className="h-4 w-4" /> {texto}
    </div>
  )
}

export function Vacio({ titulo, texto }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
      <p className="text-sm font-medium text-slate-600">{titulo}</p>
      {texto && <p className="mt-1 text-xs text-slate-500">{texto}</p>}
    </div>
  )
}

export function Campo({ etiqueta, ayuda, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-[11px] text-slate-400">{ayuda}</span>}
    </label>
  )
}

export const claseEntrada =
  'block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-800 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-violet-500 focus:outline-none'

export function Avatar({ nombre = '', className = 'h-9 w-9 text-xs' }) {
  const colores = ['bg-violet-100 text-violet-700', 'bg-fuchsia-100 text-fuchsia-700', 'bg-sky-100 text-sky-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700']
  const i = [...nombre].reduce((s, ch) => s + ch.charCodeAt(0), 0) % colores.length
  const ini = nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${colores[i]} ${className}`}>
      {ini}
    </span>
  )
}

// Iconos de línea simples (sin dependencias externas).
const RUTAS = {
  agenda: 'M8 2v3M16 2v3M3.5 9h17M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z',
  recuperar: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  mensajes: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4V5.5Z',
  lista: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  indicadores: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  actividad: 'M3 12h4l3 7 4-14 3 7h4',
  ajustes: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  reloj: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  salir: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3',
  mas: 'M12 5v14M5 12h14',
  rayo: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  reiniciar: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  izquierda: 'M15 18l-6-6 6-6',
  derecha: 'M9 18l6-6-6-6',
  usuario: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
  check: 'M5 12.5 10 17l9-10',
  x: 'M6 6l12 12M18 6 6 18',
  alerta: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  info: 'M12 16v-4M12 8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  flecha: 'M5 12h14M13 6l6 6-6 6',
  avion: 'M21 3 3 10.5l7 2.5 2.5 7L21 3ZM10 13l4.5-4.5',
  chatTel: 'M4 20l1.3-3.9A8.5 8.5 0 1 1 8 19l-4 1ZM9.5 9.5c.3 1.6 1.4 3 3 3.7l1-1 1.8.8-.3 1.3c-2.8 0-5.6-2.6-5.9-5.6l1.3-.3.8 1.8-.7 1',
  pantalla: 'M4 5h16v10H4V5ZM9 19h6M12 15v4',
}

export function Icono({ nombre, className = 'h-5 w-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={RUTAS[nombre]} />
    </svg>
  )
}
