-- Pruebas del esquema: cada bloque indica si debe pasar o fallar y qué regla valida.
-- Ejecutar sobre una base de datos vacía que solo tenga schema.sql (sin logica.sql ni datos_demo.sql).
\set ON_ERROR_STOP 0
\pset footer off
insert into servicios (nombre, duracion_minutos, precio) values ('Limpieza facial', 60, 120000), ('Manicure', 30, 35000);
insert into clientes (nombre, telefono) values ('Valentina','+573001110001'),('Camila','+573001110002'),('Laura','+573001110003'),('Sofía','+573001110004');
\echo '--- T1 cita valida martes 16:00 (debe pasar, fin calculado)'
insert into citas (cliente_id, servicio_id, inicio, origen) values (1,1,'2026-11-17 16:00-05','panel') returning id, hora_local(inicio), hora_local(fin);
\echo '--- T2 cruce 16:30 (RN-02, debe fallar)'
insert into citas (cliente_id, servicio_id, inicio, origen) values (2,2,'2026-11-17 16:30-05','panel');
\echo '--- T3 domingo (RN-01, debe fallar)'
insert into citas (cliente_id, servicio_id, inicio, origen) values (2,1,'2026-11-22 10:00-05','panel');
\echo '--- T4 termina despues de cierre 18:30+60 (RN-01, debe fallar)'
insert into citas (cliente_id, servicio_id, inicio, origen) values (2,1,'2026-11-17 18:30-05','panel');
\echo '--- T5 telefono invalido (debe fallar)'
insert into clientes (nombre, telefono) values ('X','3001234');
\echo '--- T6 lista espera + duplicado activo (RN-11, segunda falla)'
insert into lista_espera (cliente_id, servicio_id, franja, origen) values (2,1,'tarde','panel') returning id, vence_en - inscrito_en as vigencia;
insert into lista_espera (cliente_id, servicio_id, franja, origen) values (2,1,'manana','chatbot');
\echo '--- T7 cancelar sin origen (debe fallar), luego bien'
update citas set estado='cancelada', cancelada_en=now() where id=1;
update citas set estado='cancelada', cancelada_en=now(), origen_cancelacion='cliente_recordatorio' where id=1;
\echo '--- T8 cita en el horario liberado ya no cruza con la cancelada (debe pasar), luego rollback'
begin; insert into citas (cliente_id, servicio_id, inicio, origen) values (3,1,'2026-11-17 16:00-05','panel'); rollback;
\echo '--- T9 recuperacion + oferta lista espera dentro de horario de contacto'
insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin, nivel_actual) values (1,1,'2026-11-17 16:00-05','2026-11-17 17:00-05','lista_espera');
insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, enviada_en) values (1,2,'lista_espera',1,'2026-11-17 10:00-05') returning id, vence_en - enviada_en as plazo;
\echo '--- T10 segunda oferta pendiente mismo horario (RN-21, debe fallar)'
insert into intereses_previos (cliente_id, servicio_id, franja, texto_original, preguntado_en) values (3,1,'tarde','¿tienen algo por la tarde?','2026-11-14 11:00-05');
insert into ofertas (recuperacion_id, cliente_id, nivel, interes_previo_id, enviada_en) values (1,3,'interes_previo',1,'2026-11-17 10:05-05');
\echo '--- T11 oferta fuera de horario de contacto 20:00 (RN-23, debe fallar)'
update ofertas set estado='rechazada', respondida_en='2026-11-17 10:03-05' where id=1;
insert into ofertas (recuperacion_id, cliente_id, nivel, interes_previo_id, enviada_en) values (1,3,'interes_previo',1,'2026-11-17 20:00-05');
\echo '--- T12 nivel incoherente (debe fallar)'
insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, enviada_en) values (1,3,'interes_previo',1,'2026-11-17 10:06-05');
\echo '--- T13 misma persona mismo horario (RN-24, debe fallar)'
insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, enviada_en) values (1,2,'lista_espera',1,'2026-11-17 10:07-05');
\echo '--- T14 excluido (RN-31, debe fallar)'
update clientes set excluido_en=now() where id=4;
insert into ofertas (recuperacion_id, cliente_id, nivel, interes_previo_id, enviada_en) values (1,4,'interes_previo',1,'2026-11-17 10:08-05');
\echo '--- T15 oferta a Laura, acepta, cita recuperada (debe pasar)'
insert into ofertas (recuperacion_id, cliente_id, nivel, interes_previo_id, enviada_en) values (1,3,'interes_previo',1,'2026-11-17 10:10-05');
update ofertas set estado='aceptada', respondida_en='2026-11-17 10:12-05' where id=(select max(id) from ofertas);
insert into citas (cliente_id, servicio_id, inicio, origen, estado, recuperacion_id) values (3,1,'2026-11-17 16:00-05','recuperacion','recuperada',1);
update recuperaciones set estado='recuperada', cita_nueva_id=(select max(id) from citas), finalizada_en=now() where id=1;
\echo '--- T16 recuperada sin cita (debe fallar)'
insert into citas (cliente_id, servicio_id, inicio, origen) values (2,2,'2026-11-18 09:00-05','panel');
update citas set estado='cancelada', cancelada_en=now(), origen_cancelacion='personal' where id=(select max(id) from citas);
insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin, estado) values ((select max(id) from citas),2,'2026-11-18 09:00-05','2026-11-18 09:30-05','recuperada');
\echo '--- T17 limite 2 ofertas por dia (RN-24): Camila ya tiene 1 hoy; 2a pasa, 3a falla'
insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin, estado, finalizada_en) values ((select max(id) from citas),2,'2026-11-18 09:00-05','2026-11-18 09:30-05','perdida', now());
insert into lista_espera (cliente_id, servicio_id, franja, origen) values (2,2,'cualquiera','panel');
insert into citas (cliente_id, servicio_id, inicio, origen) values (1,2,'2026-11-18 10:00-05','panel');
update citas set estado='cancelada', cancelada_en=now(), origen_cancelacion='cliente_chat' where id=(select max(id) from citas);
insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin) values ((select max(id) from citas),2,'2026-11-18 10:00-05','2026-11-18 10:30-05');
insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, enviada_en) values ((select max(id) from recuperaciones),2,'lista_espera',(select max(id) from lista_espera),'2026-11-17 11:00-05');
update ofertas set estado='vencida' where id=(select max(id) from ofertas);
insert into citas (cliente_id, servicio_id, inicio, origen) values (4,2,'2026-11-18 11:00-05','panel');
update citas set estado='cancelada', cancelada_en=now(), origen_cancelacion='personal' where id=(select max(id) from citas);
insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin) values ((select max(id) from citas),2,'2026-11-18 11:00-05','2026-11-18 11:30-05');
insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, enviada_en) values ((select max(id) from recuperaciones),2,'lista_espera',(select max(id) from lista_espera),'2026-11-17 12:00-05');
\echo '--- T18 indicadores'
select * from indicadores;
\echo '--- T19 usar inscripcion de otro servicio (RN-17, debe fallar)'
insert into clientes (nombre, telefono) values ('Andrea','+573001110005');
insert into lista_espera (cliente_id, servicio_id, franja, origen) values ((select id from clientes where nombre='Andrea'),1,'tarde','panel');
insert into citas (cliente_id, servicio_id, inicio, origen) values (1,2,'2026-11-19 10:00-05','panel');
update citas set estado='cancelada', cancelada_en=now(), origen_cancelacion='personal' where id=(select max(id) from citas);
insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin) values ((select max(id) from citas),2,'2026-11-19 10:00-05','2026-11-19 10:30-05');
insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, enviada_en) values ((select max(id) from recuperaciones),(select id from clientes where nombre='Andrea'),'lista_espera',(select max(id) from lista_espera),'2026-11-17 09:00-05');
