// Registro en consola legible y sin datos sensibles: nunca imprime claves y
// enmascara los teléfonos (+57300****001).
let secretos = []

export function configurarRegistro(listaSecretos) {
  secretos = listaSecretos ?? []
}

export function limpiar(texto) {
  let t = String(texto)
  for (const s of secretos) t = t.split(s).join('[oculto]')
  // Cualquier cosa con forma de clave, por si acaso.
  t = t.replace(/\b\d{6,}:[A-Za-z0-9_-]{30,}\b/g, '[token oculto]')
  t = t.replace(/sb_secret_[A-Za-z0-9_-]+/g, 'sb_secret_[oculto]')
  t = t.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[clave oculta]')
  t = t.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt oculto]')
  t = t.replace(/\+(\d{5})\d{4,}(\d{3})\b/g, '+$1****$2')
  return t
}

const hora = () => new Date().toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour12: false })

export const log = {
  info: (...p) => console.log(`[${hora()}]`, limpiar(p.join(' '))),
  aviso: (...p) => console.warn(`[${hora()}] AVISO:`, limpiar(p.join(' '))),
  error: (...p) => console.error(`[${hora()}] ERROR:`, limpiar(p.map((x) => (x instanceof Error ? x.message : x)).join(' '))),
}
