// Cliente de Supabase para el panel de control.
// Copiar como panel/src/lib/supabaseClient.js
// Requiere: npm install @supabase/supabase-js
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)

// ---------------------------------------------------------------------
// Ejemplos de uso (ver la guía de conexión para la lista completa)
// ---------------------------------------------------------------------

// Iniciar sesión del personal (usuario creado en Authentication > Users)
export const iniciarSesion = (email, password) =>
  supabase.auth.signInWithPassword({ email, password })

// Llamar una función de la base de datos
export const procesarRecuperaciones = () => supabase.rpc('procesar_recuperaciones')
export const cancelarCita = (citaId, origen = 'personal') =>
  supabase.rpc('cancelar_cita', { p_cita_id: citaId, p_origen: origen })
export const candidatos = (recuperacionId) =>
  supabase.rpc('candidatos', { p_recuperacion_id: recuperacionId })

// Escuchar cambios en tiempo real (citas, lista_espera, recuperaciones,
// ofertas, registro_actividad, mensajes, conversaciones)
export const escucharCambios = (alCambiar) =>
  supabase
    .channel('panel')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'citas' }, alCambiar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'recuperaciones' }, alCambiar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ofertas' }, alCambiar)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'registro_actividad' }, alCambiar)
    .subscribe()
