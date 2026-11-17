-- =====================================================================
-- Verificación de la migración 07 (chatbot de Telegram).
-- Ejecutar con la demo recién reiniciada, después de verificacion_supabase.sql.
-- Resultado esperado: 10 filas con ok = true. Al final reinicia la demo y
-- borra el vínculo de prueba.
-- =====================================================================
create temp table resultados_07 (n int, prueba text, esperado text, obtenido text, ok boolean);
grant all on resultados_07 to authenticated, anon;

do $$
declare
  v jsonb; x text; cita_val bigint;
begin
  perform reiniciar_demo();

  -- H1: horarios de limpieza facial el martes 17/11 en la tarde (agenda de la demo, reloj 09:30).
  set local role authenticated;
  select string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio) into x
    from horarios_disponibles(1, '2026-11-17', 'tarde');
  insert into resultados_07 values (1, 'H1 Horarios libres sin cruces (RN-01, RN-02)', '12:00 12:30 13:00 14:30 15:00 18:00', x,
    x = '12:00 12:30 13:00 14:30 15:00 18:00');

  -- H2: domingo, el negocio no atiende.
  select count(*)::text into x from horarios_disponibles(1, '2026-11-22', 'cualquiera');
  insert into resultados_07 values (2, 'H2 Domingo sin horarios (RN-01)', '0', x, x = '0');

  -- H3: en la mañana solo horarios futuros (reloj 09:30) y que empiezan antes de las 12:00.
  select string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio) into x
    from horarios_disponibles(1, '2026-11-17', 'manana');
  insert into resultados_07 values (3, 'H3 Mañana: solo futuros y de la franja (RN-10)', '11:30', x, x = '11:30');

  -- H4: un horario en recuperación no se ofrece a terceros (se reserva para la lista de espera).
  reset role;
  select id into cita_val from citas where cliente_id = 1 and hora_local(inicio)::date = '2026-11-17';
  perform cancelar_cita(cita_val, 'cliente_chat');
  set local role authenticated;
  select count(*)::text into x from horarios_disponibles(1, '2026-11-17', 'tarde') where to_char(hora_local(inicio), 'HH24:MI') in ('15:30', '16:00');
  insert into resultados_07 values (4, 'H4 Horario en recuperación reservado (RN-18)', '0', x, x = '0');
  reset role;

  -- V1: el vínculo con Telegram sobrevive a reiniciar_demo().
  insert into vinculos_telegram (chat_id, etapa, telefono, modo, vinculado_en)
  values (-999001, 'vinculado', '+573000000001', 'demo', now());
  perform reiniciar_demo();
  select telefono into x from vinculos_telegram where chat_id = -999001;
  insert into resultados_07 values (5, 'V1 Vínculo sobrevive a reiniciar_demo (DP1)', '+573000000001', x, x = '+573000000001');

  -- V2: el personal puede leer vínculos pero no escribirlos.
  set local role authenticated;
  select count(*)::text into x from vinculos_telegram where chat_id = -999001;
  begin
    insert into vinculos_telegram (chat_id) values (-999002);
    x := x || ' / escribió';
  exception when others then
    x := x || ' / rechazo';
  end;
  insert into resultados_07 values (6, 'V2 Personal lee vínculos, no los escribe', '1 / rechazo', x, x = '1 / rechazo');
  reset role;

  -- S1: anónimo no lee vínculos ni ejecuta las funciones nuevas.
  set local role anon;
  begin
    perform 1 from vinculos_telegram;
    x := 'leyó';
  exception when others then
    x := 'rechazo';
  end;
  begin
    perform 1 from horarios_disponibles(1, '2026-11-18', 'cualquiera');
    x := x || ' / ejecutó';
  exception when others then
    x := x || ' / rechazo';
  end;
  insert into resultados_07 values (7, 'S1 Anónimo sin acceso a lo nuevo', 'rechazo / rechazo', x, x = 'rechazo / rechazo');
  reset role;

  -- E1: lista de exclusión (RN-31).
  set local role authenticated;
  v := excluir_cliente(3);
  x := (v->>'ok') || ' / ' || (excluir_cliente(3)->>'ok') || ' / '
       || (select count(*) from registro_actividad where tipo = 'cliente_excluido' and regla = 'RN-31' and cliente_id = 3);
  insert into resultados_07 values (8, 'E1 Exclusión una sola vez y registrada (RN-31)', 'true / false / 1', x, x = 'true / false / 1');

  -- D1: derivar y atender (RN-29, RN-30).
  v := derivar_conversacion(2, 'El cliente pidió hablar con una persona');
  select requiere_personal::text into x from conversaciones where cliente_id = 2;
  v := atender_conversacion(2);
  x := x || ' / ' || (select requiere_personal::text from conversaciones where cliente_id = 2) || ' / ' || (atender_conversacion(2)->>'ok');
  insert into resultados_07 values (9, 'D1 Derivar y atender (RN-29, RN-30)', 'true / false / false', x, x = 'true / false / false');
  reset role;

  -- F: limpieza y demo lista.
  delete from vinculos_telegram where chat_id = -999001;
  perform reiniciar_demo();
  select count(*)::text || ' vínculos de prueba, ' || (select count(*) from citas)::text || ' citas' into x
    from vinculos_telegram where chat_id = -999001;
  insert into resultados_07 values (10, 'F Limpieza y demo reiniciada', '0 vínculos de prueba, 9 citas', x, x = '0 vínculos de prueba, 9 citas');
end $$;

select * from resultados_07 order by n;
