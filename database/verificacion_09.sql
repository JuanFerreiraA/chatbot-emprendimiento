-- =====================================================================
-- Verificación de la migración 09 (canal y autor de cada mensaje).
-- Seguro de correr con datos reales: todas las pruebas se ejecutan dentro de
-- un bloque que se deshace al final, así que no borra ni cambia nada (ni
-- clientes, ni citas, ni el horario). La última fila lo comprueba.
-- Resultado esperado: 7 filas con ok = true.
-- =====================================================================
drop table if exists resultados_09;
create temp table resultados_09 (n int, prueba text, esperado text, obtenido text, ok boolean);
grant all on resultados_09 to authenticated, anon;

do $$
declare
  res resultados_09[] := '{}';
  antes text; despues text;
  x text; n int;
begin
  antes := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  begin -- Todo lo que sigue se deshace al final: no toca los datos reales.
  perform reiniciar_demo();

  -- C1: los mensajes de la demo quedan sin canal ni autor (se deducen de la dirección).
  select count(*)::text || ' / ' || count(canal)::text || ' / ' || count(autor)::text into x from mensajes;
  res := res || row(1, 'C1 Mensajes de la demo sin canal ni autor', '5 / 0 / 0', x, x = '5 / 0 / 0')::resultados_09;

  -- C2: el personal (authenticated) escribe desde el panel y simula una respuesta.
  set local role authenticated;
  insert into mensajes (cliente_id, direccion, tipo, contenido, autor) values (2, 'saliente', 'texto', 'Hola Camila, te escribe el equipo', 'personal');
  insert into mensajes (cliente_id, direccion, tipo, contenido, autor, canal) values (2, 'entrante', 'texto', '1', 'cliente', 'simulador');
  reset role;
  select string_agg(autor || ':' || coalesce(canal, '-'), ', ' order by id) into x from mensajes where cliente_id = 2 and autor is not null;
  res := res || row(2, 'C2 Personal y simulador guardan autor y canal', 'personal:-, cliente:simulador', x, x = 'personal:-, cliente:simulador')::resultados_09;

  -- C3: el bot (service_role) guarda los mensajes de Telegram.
  set local role service_role;
  insert into mensajes (cliente_id, direccion, tipo, contenido, autor, canal) values (1, 'entrante', 'texto', 'hola', 'cliente', 'telegram');
  insert into mensajes (cliente_id, direccion, tipo, contenido, autor, canal, entregado_en) values (1, 'saliente', 'texto', 'Hola, Valentina', 'asistente', 'telegram', now());
  reset role;
  select count(*)::text into x from mensajes where cliente_id = 1 and canal = 'telegram';
  res := res || row(3, 'C3 El bot guarda mensajes de Telegram', '2', x, x = '2')::resultados_09;

  -- C4: valores inválidos rechazados (canal desconocido; un entrante no puede ser del personal).
  x := '';
  begin insert into mensajes (cliente_id, direccion, tipo, contenido, canal) values (1, 'entrante', 'texto', 'x', 'sms'); x := 'aceptado';
  exception when check_violation then x := 'rechazado'; end;
  begin insert into mensajes (cliente_id, direccion, tipo, contenido, autor) values (1, 'entrante', 'texto', 'x', 'personal'); x := x || ' / aceptado';
  exception when check_violation then x := x || ' / rechazado'; end;
  res := res || row(4, 'C4 Canal o autor inválidos rechazados', 'rechazado / rechazado', x, x = 'rechazado / rechazado')::resultados_09;

  -- C5: los recordatorios del sistema se siguen generando (sin canal hasta que el bot los entregue).
  n := enviar_recordatorios();
  select n::text || ' / ' || coalesce(canal, 'sin canal') into x from mensajes where cliente_id = 1 and tipo = 'recordatorio' order by id desc limit 1;
  res := res || row(5, 'C5 Recordatorio del sistema sin canal hasta la entrega', '1 / sin canal', x, x = '1 / sin canal')::resultados_09;

  -- F: la demo queda reiniciada.
  perform reiniciar_demo();
  select (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes' into x;
  res := res || row(6, 'F Demo reiniciada', '9 citas, 5 mensajes', x, x = '9 citas, 5 mensajes')::resultados_09;
  raise exception using errcode = 'P0D01', message = 'deshacer la prueba';
  exception when sqlstate 'P0D01' then null; -- aquí se deshacen todos los cambios de la prueba
  end;
  despues := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' || (select count(*) from mensajes)::text || ' mensajes';
  res := res || row(7, 'Z Los datos reales quedan intactos', antes, despues, antes = despues)::resultados_09;
  insert into resultados_09 select * from unnest(res);
end $$;

select * from resultados_09 order by n;
