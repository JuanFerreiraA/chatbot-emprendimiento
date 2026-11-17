-- =====================================================================
-- Verificación de la migración 07 (chatbot de Telegram).
-- Seguro de correr con datos reales: todas las pruebas se ejecutan dentro de
-- un bloque que se deshace al final, así que no borra ni cambia nada (ni
-- clientes, ni citas, ni el horario). La última fila lo comprueba.
-- Resultado esperado: 11 filas con ok = true.
-- =====================================================================
drop table if exists resultados_07;
create temp table resultados_07 (n int, prueba text, esperado text, obtenido text, ok boolean);
grant all on resultados_07 to authenticated, anon;

do $$
declare
  res resultados_07[] := '{}';
  antes text; despues text;
  v jsonb; x text; cita_val bigint;
begin
  antes := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  begin -- Todo lo que sigue se deshace al final: no toca los datos reales.
  -- Las pruebas H suponen el negocio sin descanso (se deshace al final).
  update configuracion set inicio_descanso = null, fin_descanso = null where id;
  perform reiniciar_demo();

  -- H1: horarios de limpieza facial el martes 17/11 en la tarde (agenda de la demo, reloj 09:30).
  set local role authenticated;
  select string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio) into x
    from horarios_disponibles(1, '2026-11-17', 'tarde');
  res := res || row(1, 'H1 Horarios libres sin cruces (RN-01, RN-02)', '12:00 12:30 13:00 14:30 15:00 18:00', x,
    x = '12:00 12:30 13:00 14:30 15:00 18:00')::resultados_07;

  -- H2: domingo, el negocio no atiende.
  select count(*)::text into x from horarios_disponibles(1, '2026-11-22', 'cualquiera');
  res := res || row(2, 'H2 Domingo sin horarios (RN-01)', '0', x, x = '0')::resultados_07;

  -- H3: en la mañana solo horarios futuros (reloj 09:30) y que empiezan antes de las 12:00.
  select string_agg(to_char(hora_local(inicio), 'HH24:MI'), ' ' order by inicio) into x
    from horarios_disponibles(1, '2026-11-17', 'manana');
  res := res || row(3, 'H3 Mañana: solo futuros y de la franja (RN-10)', '11:30', x, x = '11:30')::resultados_07;

  -- H4: un horario en recuperación no se ofrece a terceros (se reserva para la lista de espera).
  reset role;
  select id into cita_val from citas where cliente_id = 1 and hora_local(inicio)::date = '2026-11-17';
  perform cancelar_cita(cita_val, 'cliente_chat');
  set local role authenticated;
  select count(*)::text into x from horarios_disponibles(1, '2026-11-17', 'tarde') where to_char(hora_local(inicio), 'HH24:MI') in ('15:30', '16:00');
  res := res || row(4, 'H4 Horario en recuperación reservado (RN-18)', '0', x, x = '0')::resultados_07;
  reset role;

  -- V1: el vínculo con Telegram sobrevive a reiniciar_demo().
  insert into vinculos_telegram (chat_id, etapa, telefono, modo, vinculado_en)
  values (-999001, 'vinculado', '+573000000001', 'demo', now());
  perform reiniciar_demo();
  select telefono into x from vinculos_telegram where chat_id = -999001;
  res := res || row(5, 'V1 Vínculo sobrevive a reiniciar_demo (DP1)', '+573000000001', x, x = '+573000000001')::resultados_07;

  -- V2: el personal puede leer vínculos pero no escribirlos.
  set local role authenticated;
  select count(*)::text into x from vinculos_telegram where chat_id = -999001;
  begin
    insert into vinculos_telegram (chat_id) values (-999002);
    x := x || ' / escribió';
  exception when others then
    x := x || ' / rechazo';
  end;
  res := res || row(6, 'V2 Personal lee vínculos, no los escribe', '1 / rechazo', x, x = '1 / rechazo')::resultados_07;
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
  res := res || row(7, 'S1 Anónimo sin acceso a lo nuevo', 'rechazo / rechazo', x, x = 'rechazo / rechazo')::resultados_07;
  reset role;

  -- E1: lista de exclusión (RN-31).
  set local role authenticated;
  v := excluir_cliente(3);
  x := (v->>'ok') || ' / ' || (excluir_cliente(3)->>'ok') || ' / '
       || (select count(*) from registro_actividad where tipo = 'cliente_excluido' and regla = 'RN-31' and cliente_id = 3);
  res := res || row(8, 'E1 Exclusión una sola vez y registrada (RN-31)', 'true / false / 1', x, x = 'true / false / 1')::resultados_07;

  -- D1: derivar y atender (RN-29, RN-30).
  v := derivar_conversacion(2, 'El cliente pidió hablar con una persona');
  select requiere_personal::text into x from conversaciones where cliente_id = 2;
  v := atender_conversacion(2);
  x := x || ' / ' || (select requiere_personal::text from conversaciones where cliente_id = 2) || ' / ' || (atender_conversacion(2)->>'ok');
  res := res || row(9, 'D1 Derivar y atender (RN-29, RN-30)', 'true / false / false', x, x = 'true / false / false')::resultados_07;
  reset role;

  -- F: limpieza y demo lista.
  delete from vinculos_telegram where chat_id = -999001;
  perform reiniciar_demo();
  select count(*)::text || ' vínculos de prueba, ' || (select count(*) from citas)::text || ' citas' into x
    from vinculos_telegram where chat_id = -999001;
  res := res || row(10, 'F Limpieza y demo reiniciada', '0 vínculos de prueba, 9 citas', x, x = '0 vínculos de prueba, 9 citas')::resultados_07;
  raise exception using errcode = 'P0D01', message = 'deshacer la prueba';
  exception when sqlstate 'P0D01' then null; -- aquí se deshacen todos los cambios de la prueba
  end;
  despues := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  res := res || row(11, 'Z Los datos reales quedan intactos', antes, despues, antes = despues)::resultados_07;
  insert into resultados_07 select * from unnest(res);
end $$;

select * from resultados_07 order by n;
