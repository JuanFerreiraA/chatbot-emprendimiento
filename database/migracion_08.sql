-- =====================================================================
-- Migración 08: descanso del negocio (por ejemplo, almuerzo de 12:00 a 14:00)
-- Proyecto: Recuperación inteligente de citas. Fecha: 17/11/2026.
--
-- Qué hace:
-- 1. Agrega a configuracion inicio_descanso y fin_descanso (opcionales:
--    los dos vacíos = el negocio no cierra al mediodía).
-- 2. en_horario_atencion(inicio, fin): dice si un espacio cabe en el
--    horario actual (día, apertura, cierre y descanso).
-- 3. validar_cita rechaza citas que se crucen con el descanso (RN-01),
--    vengan del panel, del chatbot o de una recuperación.
-- 4. horarios_disponibles no ofrece espacios que se crucen con el descanso.
-- 5. Al cancelar una cita que ya no cabe en el horario actual, no se busca
--    reemplazo; tampoco se puede reiniciar esa búsqueda desde el panel.
-- 6. reiniciar_demo crea los datos con el horario de la demo y al final
--    devuelve el horario configurado por el negocio.
-- Los mensajes siguen usando el horario de contacto (RN-23), que es aparte.
-- Las citas que ya existían dentro del descanso no se mueven ni se borran.
-- =====================================================================

alter table public.configuracion
  add column inicio_descanso time without time zone,
  add column fin_descanso time without time zone;

alter table public.configuracion
  add constraint descanso_valido check (
    (inicio_descanso is null and fin_descanso is null)
    or (inicio_descanso is not null and fin_descanso is not null
        and inicio_descanso > hora_apertura
        and fin_descanso > inicio_descanso
        and fin_descanso < hora_cierre)
  );

comment on column public.configuracion.inicio_descanso is
  'Inicio del descanso del negocio (RN-01). Vacío si no cierra al mediodía.';
comment on column public.configuracion.fin_descanso is
  'Fin del descanso del negocio (RN-01). Vacío si no cierra al mediodía.';

create or replace function public.en_horario_atencion(p_inicio timestamptz, p_fin timestamptz)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select extract(isodow from hora_local(p_inicio))::smallint = any (c.dias_atencion)
     and hora_local(p_inicio)::date = hora_local(p_fin)::date
     and hora_local(p_inicio)::time >= c.hora_apertura
     and hora_local(p_fin)::time <= c.hora_cierre
     and not (c.inicio_descanso is not null
              and hora_local(p_inicio)::time < c.fin_descanso
              and hora_local(p_fin)::time > c.inicio_descanso)
  from configuracion c
$$;

comment on function public.en_horario_atencion(timestamptz, timestamptz) is
  'RN-01: el espacio cabe en el horario de atención actual (día, apertura, cierre y descanso).';

revoke all on function public.en_horario_atencion(timestamptz, timestamptz) from public;
grant execute on function public.en_horario_atencion(timestamptz, timestamptz) to authenticated, service_role;

-- horarios_disponibles: igual que en la migración 07, más el descanso.
create or replace function public.horarios_disponibles(
  p_servicio_id bigint,
  p_fecha date,
  p_franja franja_horaria default 'cualquiera'
)
returns table (inicio timestamptz, fin timestamptz)
language sql
stable
set search_path to 'public'
as $$
  with c as (select * from configuracion),
  s as (select duracion_minutos as d from servicios where id = p_servicio_id and activo),
  minutos as (
    select m
    from c, s, generate_series(
      (extract(epoch from c.hora_apertura) / 60)::int,
      (extract(epoch from c.hora_cierre) / 60)::int - s.d,
      30) as m
    where extract(isodow from p_fecha)::smallint = any (c.dias_atencion)
  ),
  candidatos as (
    select ((p_fecha + make_interval(mins => m))::timestamp at time zone c.zona_horaria) as ini, s.d
    from minutos, c, s
  )
  select ca.ini, ca.ini + make_interval(mins => ca.d)
  from candidatos ca, configuracion c2
  where ca.ini > ahora()
    and not (c2.inicio_descanso is not null
             and (hora_local(ca.ini))::time < c2.fin_descanso
             and (hora_local(ca.ini + make_interval(mins => ca.d)))::time > c2.inicio_descanso)
    and (p_franja = 'cualquiera' or franja_de(ca.ini) = p_franja)
    and not exists (
      select 1 from citas ci
      where ci.estado in ('agendada', 'confirmada', 'recuperada')
        and tstzrange(ci.inicio, ci.fin, '[)') && tstzrange(ca.ini, ca.ini + make_interval(mins => ca.d), '[)'))
    and not exists (
      select 1 from recuperaciones r
      where r.estado in ('en_curso', 'pausada')
        and tstzrange(r.inicio, r.fin, '[)') && tstzrange(ca.ini, ca.ini + make_interval(mins => ca.d), '[)'))
  order by ca.ini
$$;

CREATE OR REPLACE FUNCTION public.validar_cita()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare
  cfg configuracion;
  dur integer;
  ini_local timestamp;
  fin_local timestamp;
begin
  select * into cfg from configuracion;
  select duracion_minutos into dur from servicios where id = new.servicio_id;

  new.fin := new.inicio + make_interval(mins => dur);

  ini_local := hora_local(new.inicio);
  fin_local := hora_local(new.fin);

  if extract(isodow from ini_local)::smallint <> all (cfg.dias_atencion) then
    raise exception 'RN-01: el negocio no atiende ese día' using errcode = 'check_violation';
  end if;

  if ini_local::time < cfg.hora_apertura
     or fin_local::date <> ini_local::date
     or fin_local::time > cfg.hora_cierre then
    raise exception 'RN-01: la cita debe empezar y terminar dentro del horario de atención (% a %)',
      cfg.hora_apertura, cfg.hora_cierre using errcode = 'check_violation';
  end if;

  -- RN-01 (migración 08): la cita no puede cruzarse con el descanso del negocio.
  if cfg.inicio_descanso is not null
     and ini_local::time < cfg.fin_descanso
     and fin_local::time > cfg.inicio_descanso then
    raise exception 'RN-01: la cita se cruza con el descanso del negocio (% a %)',
      to_char(cfg.inicio_descanso, 'HH24:MI'), to_char(cfg.fin_descanso, 'HH24:MI') using errcode = 'check_violation';
  end if;

  return new;
end $$;

CREATE OR REPLACE FUNCTION public.al_cancelar_cita()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare
  c configuracion;
  rec_id bigint;
  minutos_restantes numeric;
  nombre_servicio text;
begin
  select * into c from configuracion;
  select nombre into nombre_servicio from servicios where id = new.servicio_id;
  minutos_restantes := extract(epoch from (new.inicio - ahora())) / 60;

  perform registrar('cita_cancelada', case when new.origen_cancelacion = 'cliente_recordatorio' then 'RN-07' else 'RN-04' end,
    format('Se canceló la cita de %s (%s) del %s', (select nombre from clientes where id = new.cliente_id),
           nombre_servicio, fecha_texto(new.inicio)),
    new.cliente_id, new.id);

  -- Migración 08: si con el horario actual ese espacio ya no se puede agendar
  -- (por ejemplo, quedó dentro del descanso), no se ofrece a nadie.
  if not en_horario_atencion(new.inicio, new.fin) then
    insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin, estado, finalizada_en, motivo_fin)
    values (new.id, new.servicio_id, new.inicio, new.fin, 'perdida', ahora(),
            'El horario está fuera del horario de atención actual (por ejemplo, en el descanso)')
    returning id into rec_id;
    perform registrar('horario_perdido', 'RN-01',
      'No se busca reemplazo: el horario está fuera del horario de atención actual',
      null, new.id, rec_id);
  elsif minutos_restantes >= c.minutos_minimos_recuperacion then
    insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin, estado, nivel_actual)
    values (new.id, new.servicio_id, new.inicio, new.fin, 'en_curso', 'lista_espera')
    returning id into rec_id;
    perform registrar('recuperacion_iniciada', 'RN-14',
      format('Empieza la búsqueda de reemplazo para %s del %s', nombre_servicio, fecha_texto(new.inicio)),
      null, new.id, rec_id);
  else
    insert into recuperaciones (cita_cancelada_id, servicio_id, inicio, fin, estado, finalizada_en, motivo_fin)
    values (new.id, new.servicio_id, new.inicio, new.fin, 'perdida', ahora(),
            format('Faltaban %s minutos; el mínimo es %s', round(greatest(minutos_restantes, 0)), c.minutos_minimos_recuperacion))
    returning id into rec_id;
    perform registrar('horario_perdido', 'RN-14',
      format('No se busca reemplazo: faltan menos de %s minutos para la cita', c.minutos_minimos_recuperacion),
      null, new.id, rec_id);
  end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.cambiar_estado_recuperacion(p_recuperacion_id bigint, p_accion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare r recuperaciones;
begin
  select * into r from recuperaciones where id = p_recuperacion_id for update;
  if p_accion = 'pausar' and r.estado = 'en_curso' then
    update recuperaciones set estado = 'pausada' where id = r.id;
  elsif p_accion = 'reanudar' and r.estado = 'pausada' then
    update recuperaciones set estado = 'en_curso' where id = r.id;
  elsif p_accion = 'iniciar' and r.estado in ('agotada', 'detenida', 'perdida') then
    -- Solo si aún hay tiempo (RN-14) y el horario sigue libre.
    if ahora() > r.inicio - make_interval(mins => (select minutos_minimos_recuperacion from configuracion)) then
      return jsonb_build_object('ok', false, 'motivo', 'Ya no hay tiempo suficiente para buscar reemplazo (RN-14)');
    end if;
    if exists (select 1 from citas where estado in ('agendada', 'confirmada', 'recuperada')
                and tstzrange(inicio, fin, '[)') && tstzrange(r.inicio, r.fin, '[)')) then
      return jsonb_build_object('ok', false, 'motivo', 'El horario ya está ocupado');
    end if;
    if not en_horario_atencion(r.inicio, r.fin) then
      return jsonb_build_object('ok', false, 'motivo', 'El horario está fuera del horario de atención actual (RN-01)');
    end if;
    update recuperaciones set estado = 'en_curso', finalizada_en = null, motivo_fin = null,
           nivel_actual = 'lista_espera'
     where id = r.id;
  elsif p_accion = 'detener' and r.estado in ('en_curso', 'pausada') then
    update ofertas set estado = 'anulada' where recuperacion_id = r.id and estado = 'enviada';
    update recuperaciones set estado = 'detenida', finalizada_en = ahora(), motivo_fin = 'Detenida por el personal' where id = r.id;
  else
    return jsonb_build_object('ok', false, 'motivo', format('No se puede %s una recuperación %s', p_accion, r.estado));
  end if;
  perform registrar('recuperacion_' || p_accion, 'RN-16', format('El personal decidió %s la búsqueda', p_accion),
    null, r.cita_cancelada_id, r.id);
  return jsonb_build_object('ok', true);
end $$;

CREATE OR REPLACE FUNCTION public.reiniciar_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  -- Migración 08: los datos de la demo se crean con el horario de la demo
  -- (lunes a sábado, 8:00 a 19:00, sin descanso) y al final se devuelve el
  -- horario que tenía configurado el negocio. Así reiniciar nunca falla.
  guardado configuracion;
begin
  select * into guardado from configuracion;
  update configuracion
     set dias_atencion = '{1,2,3,4,5,6}', hora_apertura = '08:00', hora_cierre = '19:00',
         inicio_descanso = null, fin_descanso = null
   where id;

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

  -- Se devuelve el horario configurado por el negocio.
  update configuracion
     set dias_atencion = guardado.dias_atencion, hora_apertura = guardado.hora_apertura,
         hora_cierre = guardado.hora_cierre, inicio_descanso = guardado.inicio_descanso,
         fin_descanso = guardado.fin_descanso
   where id;

  return jsonb_build_object('ok', true, 'reloj', (select reloj_simulado from configuracion));
end $$;
