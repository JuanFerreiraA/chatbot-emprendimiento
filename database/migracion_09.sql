-- =====================================================================
-- Migración 09: canal y autor de cada mensaje
-- Proyecto: Recuperación inteligente de citas. Fecha: 17/11/2026.
--
-- Qué hace:
-- 1. mensajes.canal: por dónde viajó el mensaje: 'telegram', 'whatsapp' o
--    'simulador' (respuestas simuladas desde el panel en la demostración).
--    Vacío = todavía no se ha entregado por ningún canal, o es un dato de la
--    demostración.
-- 2. mensajes.autor: quién lo escribió: 'cliente', 'asistente' (el bot o el
--    sistema: recordatorios, ofertas, confirmaciones) o 'personal' (escrito
--    por el equipo desde el panel). Vacío en los mensajes anteriores: se
--    deduce de la dirección (entrante = cliente, saliente = asistente).
-- Lo usan el panel (página Mensajes) y el bot. No cambia ninguna regla.
-- =====================================================================

alter table public.mensajes
  add column canal text,
  add column autor text;

alter table public.mensajes
  add constraint mensajes_canal_valido check (canal is null or canal in ('telegram', 'whatsapp', 'simulador')),
  add constraint mensajes_autor_valido check (
    autor is null
    or (direccion = 'entrante' and autor = 'cliente')
    or (direccion = 'saliente' and autor in ('asistente', 'personal'))
  );

comment on column public.mensajes.canal is
  'Por dónde viajó el mensaje: telegram, whatsapp o simulador (demostración). Vacío: aún no entregado o dato de la demo.';
comment on column public.mensajes.autor is
  'Quién lo escribió: cliente, asistente (bot o sistema) o personal (desde el panel). Vacío en mensajes anteriores a la migración 09.';
