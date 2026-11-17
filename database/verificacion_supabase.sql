-- =====================================================================
-- Verificación en Supabase (SQL Editor). Corre el recorrido de la demostración
-- como el rol del panel (authenticated) y prueba reglas y permisos.
-- Seguro de correr con datos reales: parte de la demo reiniciada, pero todo se
-- ejecuta dentro de un bloque que se deshace al final, así que no borra ni
-- cambia nada. La última fila lo comprueba.
-- Resultado esperado: 19 filas con ok = true.
-- =====================================================================
drop table if exists resultados;
create temp table resultados (n int, prueba text, esperado text, obtenido text, ok boolean);
grant all on resultados to authenticated, anon;

do $$
declare
  res resultados[] := '{}';
  antes text; despues text;
  v jsonb; x text; n int; cita_val bigint; rec bigint; of_camila bigint; of_andrea bigint; of_laura bigint;
begin
  antes := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  begin -- Todo lo que sigue se deshace al final: no toca los datos reales.
  -- Se parte de la demo recién reiniciada y sin descanso (también se deshace).
  update configuracion set inicio_descanso = null, fin_descanso = null where id;
  perform reiniciar_demo();
  set local role authenticated;

  n := enviar_recordatorios();
  res := res || row(1, 'D1 Recordatorio a Valentina (RN-06)', '1', n::text, n = 1)::resultados;

  select id into cita_val from citas where cliente_id = 1 and hora_local(inicio)::date = '2026-11-17';
  v := cancelar_cita(cita_val, 'cliente_recordatorio');
  rec := (v->>'recuperacion_id')::bigint;
  res := res || row(2, 'D2 Cancelación inicia recuperación (RN-04, RN-14)', 'en_curso', v->>'estado_recuperacion', v->>'estado_recuperacion' = 'en_curso')::resultados;

  select string_agg(cliente || ' ' || orden, ', ' order by orden) into x from candidatos(rec) where elegible;
  res := res || row(3, 'D3 Candidatos en orden (RN-17 a RN-19)', 'Camila Torres 1, Andrea Martínez 2, Laura Pérez 3', x, x = 'Camila Torres 1, Andrea Martínez 2, Laura Pérez 3')::resultados;
  select string_agg(cliente || ':' || regla, ', ' order by cliente) into x from candidatos(rec) where not elegible;
  res := res || row(4, 'D3 Descartados con regla', 'Paula Vargas:RN-17, Sofía Gómez:RN-17', x, x = 'Paula Vargas:RN-17, Sofía Gómez:RN-17')::resultados;

  v := procesar_recuperaciones();
  x := v->'recuperaciones'->1->>'cliente';
  res := res || row(5, 'D4 Primera oferta (RN-18)', 'Camila Torres', x, x = 'Camila Torres')::resultados;
  v := procesar_recuperaciones();
  x := v->'recuperaciones'->1->>'resultado';
  res := res || row(6, 'D4 Una oferta a la vez (RN-21)', 'esperando_respuesta', x, x = 'esperando_respuesta')::resultados;

  select id into of_camila from ofertas where recuperacion_id = rec and cliente_id = 2;
  v := rechazar_oferta(of_camila);
  v := procesar_recuperaciones();
  x := v->'recuperaciones'->1->>'cliente';
  res := res || row(7, 'D5 Tras rechazo, siguiente candidata', 'Andrea Martínez', x, x = 'Andrea Martínez')::resultados;

  perform avanzar_reloj(16);
  v := procesar_recuperaciones();
  x := (v->>'ofertas_vencidas') || ' / ' || (v->'recuperaciones'->1->>'cliente') || ' / ' || (v->'recuperaciones'->1->>'nivel');
  res := res || row(8, 'D6 Vence oferta y pasa a nivel 2 (RN-22, RN-19)', '1 / Laura Pérez / interes_previo', x, x = '1 / Laura Pérez / interes_previo')::resultados;

  select id into of_andrea from ofertas where recuperacion_id = rec and cliente_id = 4;
  v := aceptar_oferta(of_andrea);
  res := res || row(9, 'D7 Respuesta tardía rechazada (RN-27)', 'false', v->>'aceptada', v->>'aceptada' = 'false')::resultados;

  select id into of_laura from ofertas where recuperacion_id = rec and cliente_id = 5;
  v := aceptar_oferta(of_laura);
  select estado::text into x from recuperaciones where id = rec;
  res := res || row(10, 'D8 Laura acepta y se recupera la cita (RN-26)', 'true / recuperada', (v->>'aceptada') || ' / ' || x, v->>'aceptada' = 'true' and x = 'recuperada')::resultados;

  select citas_recuperadas || ' / ' || ingreso_recuperado || ' / ' || tasa_recuperacion_pct into x from indicadores;
  res := res || row(11, 'D9 Indicadores (RN-33 a RN-36)', '2 / 155000 / 100.0', x, x = '2 / 155000 / 100.0')::resultados;

  begin
    insert into citas (cliente_id, servicio_id, inicio, origen) values (2, 2, '2026-11-17 16:30-05', 'panel');
    res := res || row(12, 'R1 Cruce de citas (RN-02)', 'rechazo', 'aceptado', false)::resultados;
  exception when others then
    res := res || row(12, 'R1 Cruce de citas (RN-02)', 'rechazo', 'rechazo: ' || left(sqlerrm, 60), true)::resultados;
  end;
  begin
    insert into citas (cliente_id, servicio_id, inicio, origen) values (2, 1, '2026-11-22 10:00-05', 'panel');
    res := res || row(13, 'R2 Cita en domingo (RN-01)', 'rechazo', 'aceptado', false)::resultados;
  exception when others then
    res := res || row(13, 'R2 Cita en domingo (RN-01)', 'rechazo', 'rechazo: ' || left(sqlerrm, 60), true)::resultados;
  end;
  begin
    insert into lista_espera (cliente_id, servicio_id, franja, origen) values (3, 1, 'tarde', 'panel');
    res := res || row(14, 'R3 Inscripción duplicada directa (RN-11)', 'rechazo', 'aceptado', false)::resultados;
  exception when others then
    res := res || row(14, 'R3 Inscripción duplicada directa (RN-11)', 'rechazo', 'rechazo: ' || left(sqlerrm, 60), true)::resultados;
  end;
  v := inscribir_lista_espera(3, 1, 'tarde', null, 'panel');
  res := res || row(15, 'R4 inscribir_lista_espera actualiza la franja (RN-11)', 'actualizada', v->>'resultado', v->>'resultado' = 'actualizada')::resultados;
  reset role;

  set local role anon;
  begin
    perform count(*) from citas;
    res := res || row(16, 'S1 Anónimo no lee tablas', 'rechazo', 'permitido', false)::resultados;
  exception when others then
    res := res || row(16, 'S1 Anónimo no lee tablas', 'rechazo', 'rechazo: ' || left(sqlerrm, 60), true)::resultados;
  end;
  begin
    perform reiniciar_demo();
    res := res || row(17, 'S2 Anónimo no ejecuta funciones', 'rechazo', 'permitido', false)::resultados;
  exception when others then
    res := res || row(17, 'S2 Anónimo no ejecuta funciones', 'rechazo', 'rechazo: ' || left(sqlerrm, 60), true)::resultados;
  end;
  reset role;

  set local role authenticated;
  v := reiniciar_demo();
  select count(*) into n from citas;
  res := res || row(18, 'S3 reiniciar_demo deja la demo lista', '9 citas, 09:30', n || ' citas, ' || to_char(hora_local(ahora()), 'HH24:MI'), n = 9 and to_char(hora_local(ahora()), 'HH24:MI') = '09:30')::resultados;
  reset role;
  raise exception using errcode = 'P0D01', message = 'deshacer la prueba';
  exception when sqlstate 'P0D01' then null; -- aquí se deshacen todos los cambios de la prueba
  end;
  despues := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  res := res || row(19, 'Z Los datos reales quedan intactos', antes, despues, antes = despues)::resultados;
  insert into resultados select * from unnest(res);
end $$;

select n, prueba, esperado, obtenido, ok from resultados order by n;
