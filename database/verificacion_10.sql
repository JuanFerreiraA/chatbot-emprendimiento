-- =====================================================================
-- Verificación de la migración 10 (dirección del centro).
-- Seguro de correr con datos reales: todas las pruebas se ejecutan dentro de
-- un bloque que se deshace al final y no llama a reiniciar_demo(), así que no
-- borra ni cambia nada (ni la dirección). La última fila lo comprueba.
-- Resultado esperado: 5 filas con ok = true.
-- =====================================================================
drop table if exists resultados_10;
create temp table resultados_10 (n int, prueba text, esperado text, obtenido text, ok boolean);
grant all on resultados_10 to authenticated, anon;

do $$
declare
  res resultados_10[] := '{}';
  antes text; despues text; x text;
begin
  antes := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' ||
           coalesce((select direccion from configuracion), '(sin dirección)');
  begin -- Todo lo que sigue se deshace al final: no toca los datos reales.

  -- A1: la columna existe y es texto opcional.
  select data_type || ' / ' || is_nullable into x from information_schema.columns
   where table_schema = 'public' and table_name = 'configuracion' and column_name = 'direccion';
  res := res || row(1, 'A1 Columna direccion opcional', 'text / YES', x, x = 'text / YES')::resultados_10;

  -- A2: el personal (authenticated) la guarda desde el panel.
  set local role authenticated;
  update configuracion set direccion = 'Calle 10 # 5-20, barrio El Poblado, Medellín' where id;
  reset role;
  select direccion into x from configuracion;
  res := res || row(2, 'A2 El personal guarda la dirección', 'Calle 10 # 5-20, barrio El Poblado, Medellín', x, x = 'Calle 10 # 5-20, barrio El Poblado, Medellín')::resultados_10;

  -- A3: el bot (service_role) la lee.
  set local role service_role;
  select direccion into x from configuracion;
  reset role;
  res := res || row(3, 'A3 El bot lee la dirección', 'Calle 10 # 5-20, barrio El Poblado, Medellín', x, x = 'Calle 10 # 5-20, barrio El Poblado, Medellín')::resultados_10;

  -- A4: vacía o demasiado larga se rechaza; null se acepta.
  x := '';
  begin update configuracion set direccion = '   ' where id; x := 'aceptado'; exception when check_violation then x := 'rechazado'; end;
  begin update configuracion set direccion = repeat('a', 201) where id; x := x || ' / aceptado'; exception when check_violation then x := x || ' / rechazado'; end;
  begin update configuracion set direccion = null where id; x := x || ' / aceptado'; exception when check_violation then x := x || ' / rechazado'; end;
  res := res || row(4, 'A4 Dirección vacía o de más de 200 caracteres rechazada', 'rechazado / rechazado / aceptado', x, x = 'rechazado / rechazado / aceptado')::resultados_10;

  raise exception using errcode = 'P0D01', message = 'deshacer la prueba';
  exception when sqlstate 'P0D01' then null; -- aquí se deshacen todos los cambios de la prueba
  end;
  despues := (select count(*) from clientes)::text || ' clientes, ' || (select count(*) from citas)::text || ' citas, ' ||
             coalesce((select direccion from configuracion), '(sin dirección)');
  res := res || row(5, 'Z Los datos reales quedan intactos', antes, despues, antes = despues)::resultados_10;
  insert into resultados_10 select * from unnest(res);
end $$;

select * from resultados_10 order by n;
