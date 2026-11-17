// Navegación por la dirección del navegador (#agenda, #recuperaciones/3, #mensajes/5).
export function irA(pagina, parametro) {
  window.location.hash = parametro ? `${pagina}/${parametro}` : pagina
}
