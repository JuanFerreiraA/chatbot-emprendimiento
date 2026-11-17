-- =====================================================================
-- Verificación de la migración 08 (descanso del negocio).
-- Seguro de correr con datos reales: todas las pruebas se ejecutan dentro de
-- un bloque que se deshace al final, así que no borra ni cambia nada (ni
-- clientes, ni citas, ni el horario). La última fila lo comprueba.
-- Resultado esperado: 11 filas con ok = true.
-- =====================================================================
drop table if exists resultados_08;
create temp table resultados_08 (n int, prueba text, esperado text, obtenido text, ok boolean);
grant all on resultados_08 to authenticated, anon;

do $$
declare
  res resultados_08[] := '{}';
  antes text; despues text;
  x text; v_cita bigint;
begin
  antes := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  begin -- Todo lo que sigue se deshace al final: no toca los datos reales.
  update configuracion set inicio_descanso = null, fin_descanso = null where id;
  perform reiniciar_demo();

  -- D1: el personal (authenticated) configura un descanso de 12:00 a 14:00.
  set local role authenticated;
  update configuracion set inicio_descanso = '12:00', fin_descanso = '14:00' where id;
  reset role;
  select to_char(inicio_descanso, 'HH24:MI') || '-' || to_char(fin_descanso, 'HH24:MI') into x from configuracion;
  res := res || row(1, 'D1 El personal guarda el descanso', '12:00-14:00', x, x = '12:00-14:00')::resultados_08;

  -- D2: limpieza facial (60 min) el 17/11 en la tarde: desaparecen 12:00, 12:30 y 13:00.
  select coalesce(string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio), '') into x
    from horarios_disponibles(1, '2026-11-17', 'tarde');
  res := res || row(2, 'D2 Tarde sin horarios en el descanso', '14:30 15:00 18:00', x, x = '14:30 15:00 18:00')::resultados_08;

  -- D3: en la mañana, 11:30 (terminaría 12:30) se cruza con el descanso; manicure (30 min) a las 11:30 sí cabe (11:00 lo ocupa Natalia).
  select coalesce(string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio), '(ninguno)') into x
    from horarios_disponibles(1, '2026-11-17', 'manana');
  x := x || ' / ' || coalesce((select string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio)
    from horarios_disponibles(2, '2026-11-17', 'manana') where hora_local(inicio)::time >= '11:00'), '(ninguno)');
  res := res || row(3, 'D3 Servicio que terminaría en el descanso', '(ninguno) / 11:30', x, x = '(ninguno) / 11:30')::resultados_08;

  -- D4: la base de datos rechaza una cita dentro del descanso y otra que se cruza con él.
  x := '';
  begin
    insert into citas (cliente_id, servicio_id, inicio, origen) values (2, 2, '2026-11-18 12:30-05', 'panel');
    x := x || 'aceptada';
  exception when check_violation then x := x || 'rechazada';
  end;
  begin
    insert into citas (cliente_id, servicio_id, inicio, origen) values (2, 1, '2026-11-18 11:30-05', 'chatbot');
    x := x || ' / aceptada';
  exception when check_violation then x := x || ' / rechazada';
  end;
  begin
    insert into citas (cliente_id, servicio_id, inicio, origen) values (2, 2, '2026-11-18 11:30-05', 'chatbot');
    x := x || ' / aceptada';
  exception when check_violation then x := x || ' / rechazada';
  end;
  res := res || row(4, 'D4 Citas en el descanso rechazadas (RN-01)', 'rechazada / rechazada / aceptada', x,
    x = 'rechazada / rechazada / aceptada')::resultados_08;

  -- D5: descansos inválidos rechazados (solo uno de los dos, antes de abrir, fin antes del inicio).
  x := '';
  begin update configuracion set inicio_descanso = '12:00', fin_descanso = null where id; x := x || 'aceptado';
  exception when check_violation then x := x || 'rechazado'; end;
  begin update configuracion set inicio_descanso = '07:00', fin_descanso = '09:00' where id; x := x || ' / aceptado';
  exception when check_violation then x := x || ' / rechazado'; end;
  begin update configuracion set inicio_descanso = '14:00', fin_descanso = '12:00' where id; x := x || ' / aceptado';
  exception when check_violation then x := x || ' / rechazado'; end;
  res := res || row(5, 'D5 Descansos inválidos rechazados', 'rechazado / rechazado / rechazado', x,
    x = 'rechazado / rechazado / rechazado')::resultados_08;

  -- D6: una cita que ya existía dentro del descanso, al cancelarse, no se ofrece a nadie.
  update configuracion set inicio_descanso = null, fin_descanso = null where id;
  insert into citas (cliente_id, servicio_id, inicio, origen) values (3, 2, '2026-11-18 12:30-05', 'panel') returning id into v_cita;
  update configuracion set inicio_descanso = '12:00', fin_descanso = '14:00' where id;
  perform cancelar_cita(v_cita, 'cliente_chat');
  select estado::text || ' / ' || (select regla from registro_actividad ra where ra.cita_id = v_cita and tipo = 'horario_perdido') into x
    from recuperaciones where cita_cancelada_id = v_cita;
  res := res || row(6, 'D6 Cancelada en el descanso: no se busca reemplazo', 'perdida / RN-01', x, x = 'perdida / RN-01')::resultados_08;

  -- D7: el personal tampoco puede reiniciar esa búsqueda.
  select cambiar_estado_recuperacion(id, 'iniciar')->>'ok' into x from recuperaciones where cita_cancelada_id = v_cita;
  res := res || row(7, 'D7 No se reinicia la búsqueda en el descanso', 'false', x, x = 'false')::resultados_08;

  -- D8: fuera del descanso la recuperación funciona igual que antes (Valentina 16:00).
  select id into v_cita from citas where cliente_id = 1 and hora_local(inicio)::date = '2026-11-17';
  perform cancelar_cita(v_cita, 'cliente_chat');
  select estado::text into x from recuperaciones where cita_cancelada_id = v_cita;
  res := res || row(8, 'D8 Recuperación normal fuera del descanso', 'en_curso', x, x = 'en_curso')::resultados_08;

  -- D9: reiniciar la demo no falla con el descanso configurado y lo conserva.
  perform reiniciar_demo();
  select (select count(*) from citas)::text || ' citas, descanso ' ||
         coalesce(to_char(inicio_descanso, 'HH24:MI') || '-' || to_char(fin_descanso, 'HH24:MI'), 'vacío') into x
    from configuracion;
  res := res || row(9, 'D9 reiniciar_demo conserva el descanso', '9 citas, descanso 12:00-14:00', x,
    x = '9 citas, descanso 12:00-14:00')::resultados_08;

  -- F: sin descanso, los horarios vuelven a ser los de la migración 07; se deja la demo lista.
  update configuracion set inicio_descanso = null, fin_descanso = null where id;
  perform reiniciar_demo();
  select string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio) into x
    from horarios_disponibles(1, '2026-11-17', 'tarde');
  res := res || row(10, 'F Sin descanso todo queda como antes', '12:00 12:30 13:00 14:30 15:00 18:00', x,
    x = '12:00 12:30 13:00 14:30 15:00 18:00')::resultados_08;
  raise exception using errcode = 'P0D01', message = 'deshacer la prueba';
  exception when sqlstate 'P0D01' then null; -- aquí se deshacen todos los cambios de la prueba
  end;
  despues := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  res := res || row(11, 'Z Los datos reales quedan intactos', antes, despues, antes = despues)::resultados_08;
  insert into resultados_08 select * from unnest(res);
end $$;

select * from resultados_08 order by n;
