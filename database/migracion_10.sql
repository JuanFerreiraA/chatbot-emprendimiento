-- =====================================================================
-- Migración 10 (17/11/2026): dirección del centro.
-- Agrega configuracion.direccion (opcional, máximo 200 caracteres), que el
-- personal escribe en Configuración del panel y el bot le da al cliente que
-- pregunta dónde quedan. Vacía (null) = el bot pasa la pregunta al personal.
-- reiniciar_demo() no toca esta columna, así que la dirección se conserva.
-- No cambia funciones ni permisos: el personal (authenticated) ya puede
-- actualizar configuracion y el bot (service_role) ya la lee.
-- =====================================================================
alter table public.configuracion
  add column if not exists direccion text;

alter table public.configuracion
  drop constraint if exists direccion_valida;
alter table public.configuracion
  add constraint direccion_valida check (direccion is null or char_length(btrim(direccion)) between 5 and 200);

comment on column public.configuracion.direccion is
  'Dirección del centro que el bot le da a los clientes (por ejemplo, "Calle 10 # 5-20, barrio El Poblado, Medellín"). Opcional.';
