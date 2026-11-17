import { useEffect, useState } from 'react'
import { supabase } from './lib/supabaseClient'
import { SistemaProvider } from './estado/Sistema'
import { Girador } from './componentes/ui'
import IniciarSesion from './paginas/IniciarSesion'
import Estructura from './componentes/Estructura'

// Raíz del panel: sin sesión del personal no se muestra ningún dato
// (la base de datos tampoco los entrega al usuario anónimo).
export default function App() {
  const [sesion, setSesion] = useState(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session ?? null))
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSesion(s ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sesion === undefined) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
        <Girador className="h-4 w-4" /> Iniciando…
      </div>
    )
  }

  if (!sesion) return <IniciarSesion />

  return (
    <SistemaProvider usuario={sesion.user}>
      <Estructura />
    </SistemaProvider>
  )
}
