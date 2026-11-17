-- Pruebas de la lógica: recorrido de la demostración y casos límite.
-- Ejecutar sobre una base de datos con schema.sql, logica.sql y datos_demo.sql.
-- Cada bloque indica el resultado esperado.
\pset footer off
\set QUIET on

\echo '=== D1. 09:30 martes: se envían los recordatorios pendientes (esperado: 1, a Valentina)'
select enviar_recordatorios() as recordatorios_enviados;
select c.nombre, m.contenido from mensajes m join clientes c on c.id = m.cliente_id where m.tipo = 'recordatorio';

\echo '=== D2. Valentina responde 2 (cancela): se crea la recuperación en curso'
select cancelar_cita((select id from citas where cliente_id = 1 and hora_local(inicio)::date = '2026-11-17'), 'cliente_recordatorio');

\echo '=== D3. Candidatos (esperado: Camila 1, Andrea 2, Laura 3; Sofía y Paula descartadas por franja)'
select orden, nivel, cliente, elegible, motivo, regla from candidatos(3);

\echo '=== D4. Motor: oferta a Camila; segunda llamada espera su respuesta (RN-21)'
select procesar_recuperaciones();
select procesar_recuperaciones();

\echo '=== D5. Camila rechaza; el motor ofrece a Andrea'
select rechazar_oferta((select id from ofertas where cliente_id = 2 and recuperacion_id = 3));
select procesar_recuperaciones();

\echo '=== D6. Pasan 16 minutos: vence la oferta de Andrea y se pasa al nivel 2 (Laura)'
select avanzar_reloj(16);
select procesar_recuperaciones();

\echo '=== D7. Andrea responde tarde mientras Laura tiene la oferta (esperado: no aceptada, RN-27)'
select aceptar_oferta((select id from ofertas where cliente_id = 4 and recuperacion_id = 3));

\echo '=== D8. Laura acepta (esperado: cita recuperada)'
select aceptar_oferta((select id from ofertas where cliente_id = 5 and recuperacion_id = 3));
select r.estado, c.nombre as nueva_cliente, ci.estado as estado_cita from recuperaciones r
  join citas ci on ci.id = r.cita_nueva_id join clientes c on c.id = ci.cliente_id where r.id = 3;

\echo '=== D9. Indicadores (esperado: 2 recuperadas, 1.5 horas, 155000, tasa 100)'
select * from indicadores;

\echo '=== L1. Natalia cancela su cita de 10:30 a las 09:46 (esperado: perdida, RN-14)'
select cancelar_cita((select id from citas where cliente_id = 8 and hora_local(inicio)::date = '2026-11-17'), 'cliente_chat');

\echo '=== L2. Paula cancela la manicure de 14:00; el personal agenda a Sofía a mano en ese horario (esperado: cubierta_manual, RN-05)'
select cancelar_cita((select id from citas where cliente_id = 9 and hora_local(inicio)::date = '2026-11-17'), 'personal');
insert into citas (cliente_id, servicio_id, inicio, origen) values (3, 2, '2026-11-17 14:00-05', 'panel');
select id, estado, motivo_fin from recuperaciones order by id desc limit 1;

\echo '=== L3. Isabela cancela cejas 17:30: no hay candidatos (esperado: agotada, sin_candidatos)'
select cancelar_cita((select id from citas where cliente_id = 10 and hora_local(inicio)::date = '2026-11-17'), 'cliente_chat');
select procesar_recuperaciones();

\echo '=== L4. 19:30: se agenda y cancela una cita para mañana; fuera de horario de contacto no se ofrece (RN-23)'
update configuracion set reloj_simulado = '2026-11-17 19:30-05';
insert into citas (cliente_id, servicio_id, inicio, origen) values (7, 1, '2026-11-18 10:00-05', 'chatbot');
select cancelar_cita((select max(id) from citas), 'cliente_chat');
select procesar_recuperaciones();

\echo '=== L5. Miércoles 08:05: la cita creada con menos de 24 h no recibe recordatorio (esperado: 0, RN-06)'
update configuracion set reloj_simulado = '2026-11-18 08:05-05';
select enviar_recordatorios() as recordatorios_enviados;

\echo '=== L6. Candidatos para las 10:00 (mañana): Sofía elegible; Camila y Andrea descartadas por franja; Laura ya no (interés usado)'
select orden, nivel, cliente, elegible, motivo, regla from candidatos((select max(id) from recuperaciones));
select procesar_recuperaciones();

\echo '=== L7. Sofía no responde; vence; responde tarde sin otra oferta pendiente (esperado: aceptada, RN-27)'
select avanzar_reloj(16);
select vencer_ofertas() as vencidas;
select aceptar_oferta((select max(id) from ofertas));

\echo '=== L8. Pausar y detener (RN-16) sobre una recuperación nueva'
insert into citas (cliente_id, servicio_id, inicio, origen) values (6, 3, '2026-11-18 15:00-05', 'panel');
select cancelar_cita((select max(id) from citas), 'personal');
select cambiar_estado_recuperacion((select max(id) from recuperaciones), 'pausar');
select procesar_recuperaciones();
select cambiar_estado_recuperacion((select max(id) from recuperaciones), 'detener');
select cambiar_estado_recuperacion((select max(id) from recuperaciones), 'reanudar');

\echo '=== Registro de actividad del martes y miércoles'
select to_char(hora_local(ocurrido_en), 'DD/MM HH24:MI') as hora, regla, descripcion
from registro_actividad where ocurrido_en >= '2026-11-17 00:00-05' order by id;

\echo '=== Mensajes salientes generados'
select to_char(hora_local(m.enviado_en), 'DD/MM HH24:MI') as hora, c.nombre, m.tipo, m.contenido
from mensajes m join clientes c on c.id = m.cliente_id
where m.direccion = 'saliente' and m.enviado_en >= '2026-11-17 00:00-05' order by m.id;

\echo '=== Indicadores finales'
select * from indicadores;

\echo '=== V1. Reprogramar una cita hacia un horario en recuperación lo cubre (esperado: cubierta_manual, RN-05)'
insert into citas (cliente_id, servicio_id, inicio, origen) values (7, 2, '2026-11-18 16:00-05', 'panel');
select cancelar_cita((select max(id) from citas), 'cliente_chat');
insert into citas (cliente_id, servicio_id, inicio, origen) values (6, 2, '2026-11-18 17:00-05', 'panel');
update citas set inicio = '2026-11-18 16:00-05' where id = (select max(id) from citas);
select estado, motivo_fin from recuperaciones order by id desc limit 1;

\echo '=== V2. Inscripción duplicada actualiza la franja en vez de fallar (esperado: creada y luego actualizada, RN-11)'
select inscribir_lista_espera(10, 3, 'manana', null, 'chatbot');
select inscribir_lista_espera(10, 3, 'tarde', null, 'chatbot');
select franja, estado from lista_espera where cliente_id = 10 and servicio_id = 3;

\echo '=== V3. El cliente pide salir (esperado: 1 retirada, RN-13)'
select retirar_de_lista_espera(10, 3);

\echo '=== V4. Pasan 31 días: las inscripciones activas vencen (RN-12)'
select avanzar_reloj(31 * 24 * 60);
select vencer_inscripciones() as inscripciones_vencidas;
select estado, count(*) from lista_espera group by estado order by estado;

\echo '=== V5. Iniciar manualmente una recuperación agotada con tiempo y horario libre (RN-16)'
update configuracion set reloj_simulado = '2026-11-18 09:00-05';
insert into citas (cliente_id, servicio_id, inicio, origen) values (7, 4, '2026-11-18 12:00-05', 'panel');
select cancelar_cita((select max(id) from citas), 'personal');
select procesar_recuperaciones();
select cambiar_estado_recuperacion((select max(id) from recuperaciones), 'iniciar');
select estado from recuperaciones order by id desc limit 1;
update configuracion set reloj_simulado = '2026-11-18 11:30-05';
select cambiar_estado_recuperacion((select max(id) from recuperaciones), 'detener');
select cambiar_estado_recuperacion((select max(id) from recuperaciones), 'iniciar');
