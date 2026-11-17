-- =====================================================================
-- Datos de demostración: centro de estética ficticio
-- Ejecutar después de schema.sql, logica.sql y permisos.sql.
-- Crea la función reiniciar_demo() y la ejecuta. El panel puede llamarla
-- (botón "Reiniciar demostración") para volver al punto de partida:
-- borra todo y deja el reloj simulado el martes 17/11/2026 a las 09:30.
-- Los teléfonos son ficticios; reemplazarlos antes de conectar WhatsApp.
-- =====================================================================

create or replace function reiniciar_demo() returns jsonb
language plpgsql security definer set search_path = public as $fn$
begin
  truncate registro_actividad, mensajes, ofertas, recuperaciones, intereses_previos,
           conversaciones, lista_espera, citas, clientes, servicios restart identity cascade;

  update configuracion set nombre_negocio = 'Centro de Estética Aurora', reloj_simulado = '2026-11-10 09:00-05' where id;

  insert into servicios (nombre, duracion_minutos, precio) values
    ('Limpieza facial', 60, 120000),
    ('Manicure',        30,  35000),
    ('Masaje relajante',60, 140000),
    ('Diseño de cejas', 30,  30000);

  insert into clientes (nombre, telefono) values
    ('Valentina Ríos',   '+573000000001'),
    ('Camila Torres',    '+573000000002'),
    ('Sofía Gómez',      '+573000000003'),
    ('Andrea Martínez',  '+573000000004'),
    ('Laura Pérez',      '+573000000005'),
    ('Daniela Rojas',    '+573000000006'),
    ('Juliana Castro',   '+573000000007'),
    ('Natalia Herrera',  '+573000000008'),
    ('Paula Vargas',     '+573000000009'),
    ('Isabela Moreno',   '+573000000010');

  -- ---------------------------------------------------------------------
  -- Historial de la semana anterior (alimenta los indicadores)
  -- ---------------------------------------------------------------------
  -- 10/11: se agendan citas para el 13 y el 14.
  insert into citas (cliente_id, servicio_id, inicio, origen) values
    (10, 2, '2026-11-13 15:00-05', 'panel'),   -- Isabela, manicure (se cancelará y se recuperará)
    (6,  3, '2026-11-14 12:00-05', 'chatbot'); -- Daniela, masaje (se cancelará tarde y se perderá)

  insert into lista_espera (cliente_id, servicio_id, franja, origen, inscrito_en) values
    (9, 2, 'tarde', 'chatbot', '2026-11-10 09:00-05');  -- Paula quiere manicure en la tarde

  -- 13/11 10:00: Isabela cancela; el sistema le ofrece el horario a Paula y ella acepta.
  update configuracion set reloj_simulado = '2026-11-13 10:00-05' where id;
  perform cancelar_cita(1, 'cliente_chat');
  perform procesar_recuperaciones();
  update configuracion set reloj_simulado = '2026-11-13 10:04-05' where id;
  perform aceptar_oferta(1);

  -- 14/11 11:30: Daniela cancela con 30 minutos de anticipación; el horario se pierde.
  update configuracion set reloj_simulado = '2026-11-14 11:30-05' where id;
  perform cancelar_cita(2, 'cliente_chat');

  -- ---------------------------------------------------------------------
  -- Lista de espera e intereses previos para la demostración
  -- ---------------------------------------------------------------------
  insert into lista_espera (cliente_id, servicio_id, franja, dias_preferidos, origen, inscrito_en) values
    (2, 1, 'tarde',      null,    'chatbot', '2026-11-09 17:20-05'),  -- Camila: compatible, la más antigua
    (3, 1, 'manana',     null,    'panel',   '2026-11-10 11:05-05'),  -- Sofía: solo mañanas (se descarta, RN-17)
    (4, 1, 'tarde',      null,    'chatbot', '2026-11-12 18:40-05'),  -- Andrea: compatible
    (8, 3, 'cualquiera', '{6}',   'chatbot', '2026-11-11 10:00-05');  -- Natalia: masaje, solo sábados

  insert into mensajes (cliente_id, direccion, tipo, contenido, enviado_en) values
    (5, 'entrante', 'texto', 'Hola, ¿tienen algún espacio por la tarde para limpieza facial?', '2026-11-14 11:20-05'),
    (5, 'saliente', 'texto', 'Por ahora la agenda de la tarde está llena. ¿Quieres que te anotemos en la lista de espera?', '2026-11-14 11:20-05'),
    (9, 'entrante', 'texto', '¿Hay cupo para limpieza facial el sábado en la mañana?', '2026-11-15 09:10-05');

  insert into intereses_previos (cliente_id, servicio_id, franja, texto_original, mensaje_id, preguntado_en) values
    (5, 1, 'tarde',  '¿tienen algún espacio por la tarde para limpieza facial?', 1, '2026-11-14 11:20-05'),  -- Laura: compatible
    (9, 1, 'manana', '¿Hay cupo para limpieza facial el sábado en la mañana?',   3, '2026-11-15 09:10-05');  -- Paula: solo mañana

  -- ---------------------------------------------------------------------
  -- Agenda del martes 17/11 (creada con anticipación)
  -- ---------------------------------------------------------------------
  update configuracion set reloj_simulado = '2026-11-15 10:00-05' where id;
  insert into citas (cliente_id, servicio_id, inicio, origen) values
    (6,  2, '2026-11-17 08:00-05', 'chatbot'),  -- Daniela, manicure
    (7,  3, '2026-11-17 09:00-05', 'panel'),    -- Juliana, masaje
    (8,  1, '2026-11-17 10:30-05', 'chatbot'),  -- Natalia, limpieza facial
    (9,  2, '2026-11-17 14:00-05', 'chatbot'),  -- Paula, manicure
    (1,  1, '2026-11-17 16:00-05', 'chatbot'),  -- Valentina, limpieza facial (protagonista de la demo)
    (10, 4, '2026-11-17 17:30-05', 'panel');    -- Isabela, diseño de cejas

  -- Todas, menos la de Valentina, ya recibieron el recordatorio y confirmaron.
  update citas set estado = 'confirmada', recordatorio_enviado_en = '2026-11-16 09:00-05', confirmada_en = '2026-11-16 09:15-05'
   where hora_local(inicio)::date = '2026-11-17' and cliente_id <> 1;

  -- Punto de partida de la demostración.
  update configuracion set reloj_simulado = '2026-11-17 09:30-05' where id;

  return jsonb_build_object('ok', true, 'reloj', (select reloj_simulado from configuracion));
end $fn$;

-- Solo el personal autenticado puede reiniciar la demostración.
revoke execute on function reiniciar_demo() from public, anon;
grant  execute on function reiniciar_demo() to authenticated, service_role;

select reiniciar_demo();
