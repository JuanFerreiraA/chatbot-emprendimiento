import { useState } from 'react'
import { iniciarSesion } from '../lib/supabaseClient'
import { traducirError } from '../lib/formato'
import { Campo, Girador, claseEntrada } from '../componentes/ui'

export default function IniciarSesion() {
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const entrar = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    const { error: err } = await iniciarSesion(correo.trim(), clave)
    setEnviando(false)
    if (err) setError(traducirError(err))
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-violet-700 via-violet-600 to-fuchsia-600 p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-2">
        <div className="hidden flex-col justify-between bg-slate-900 p-10 text-white md:flex">
          <div>
            <div className="flex items-center gap-2.5">
              <img src="/favicon.svg" alt="" className="h-9 w-9" />
              <span className="text-sm font-semibold tracking-wide text-violet-200">Recuperación inteligente de citas</span>
            </div>
            <h1 className="mt-10 text-3xl font-semibold leading-tight">
              Cada cancelación es una cita que se puede recuperar.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Cuando un cliente cancela, el sistema ofrece el horario por WhatsApp a la lista de espera y a quienes
              preguntaron antes, hasta que alguien lo acepta.
            </p>
          </div>
          <p className="text-xs text-slate-400">Panel de control del personal</p>
        </div>

        <form onSubmit={entrar} className="p-8 sm:p-10">
          <h2 className="text-xl font-semibold text-slate-900">Iniciar sesión</h2>
          <p className="mt-1 text-sm text-slate-500">Usa la cuenta del personal del centro.</p>

          <div className="mt-8 space-y-4">
            <Campo etiqueta="Correo">
              <input
                type="email"
                required
                autoComplete="username"
                className={claseEntrada}
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="correo@ejemplo.com"
              />
            </Campo>
            <Campo etiqueta="Contraseña">
              <input
                type="password"
                required
                autoComplete="current-password"
                className={claseEntrada}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
            </Campo>
          </div>

          {error && (
            <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-60"
          >
            {enviando && <Girador />} Entrar
          </button>
        </form>
      </div>
    </div>
  )
}
