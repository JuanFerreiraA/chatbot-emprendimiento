// Ayudas para hablar con Supabase: devuelven los datos o lanzan un error
// ya traducido al español (con su código RN cuando aplica).
import { supabase } from './supabaseClient'
import { traducirError } from './formato'

export class ErrorPanel extends Error {}

export async function rpc(nombre, params) {
  const { data, error } = await supabase.rpc(nombre, params)
  if (error) throw new ErrorPanel(traducirError(error))
  return data
}

export async function consultar(promesa) {
  const { data, error, count } = await promesa
  if (error) throw new ErrorPanel(traducirError(error))
  return count !== undefined && count !== null && data === null ? count : data
}

// Tablas publicadas en tiempo real (ver guía de conexión, sección 6).
export const TABLAS_TIEMPO_REAL = [
  'citas',
  'recuperaciones',
  'ofertas',
  'registro_actividad',
  'mensajes',
  'lista_espera',
  'conversaciones',
  'vinculos_telegram',
]
