-- =====================================================================
-- Recuperación inteligente de citas: lógica del sistema
-- Ejecutar después de schema.sql.
-- Contiene las reacciones automáticas (disparadores) y las funciones que
-- usan el panel y el chatbot. Cada decisión queda en registro_actividad
-- con la regla (RN) que la justifica.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------

-- RN-32: escribe una entrada en el registro de actividad.
create function registrar(
  p_tipo text, p_regla text, p_descripcion text,
  p_cliente_id bigint default null, p_cita_id bigint default null,
  p_recuperacion_id bigint default null, p_oferta_id bigint default null,
  p_datos jsonb default null
) returns void
language sql set search_path = public as $$
  insert into registro_actividad (tipo, regla, descripcion, cliente_id, cita_id, recuperacion_id, oferta_id, datos)
  values (p_tipo, p_regla, p_descripcion, p_cliente_id, p_cita_id, p_recuperacion_id, p_oferta_id, p_datos);
$$;

-- Formato legible de fecha y hora local para mensajes y registro.
create function fecha_texto(ts timestamptz) returns text
language sql stable set search_path = public as $$
  select to_char(hora_local(ts), 'DD/MM/YYYY HH24:MI')
$$;

-- RN-23: ¿el instante está dentro del horario y los días de contacto?
create function en_horario_contacto(ts timestamptz) returns boolean
language sql stable set search_path = public as $$
  select extract(isodow from hora_local(ts))::smallint = any (c.dias_atencion)
     and hora_local(ts)::time >= c.hora_inicio_contacto
     and hora_local(ts)::time <  c.hora_fin_contacto
  from configuracion c
$$;

-- RN-23: último instante de contacto permitido que no sea posterior a ts.
-- Si ts cae fuera del horario de contacto, devuelve el final del horario
-- de contacto anterior más cercano.
create function momento_contacto_anterior(ts timestamptz) returns timestamptz
language plpgsql stable set search_path = public as $$
declare
  c configuracion;
  local_ts timestamp;
  dia date;
  i integer;
begin
  select * into c from configuracion;
  local_ts := hora_local(ts);
  for i in 0..7 loop
    dia := local_ts::date - i;
    if extract(isodow from dia)::smallint = any (c.dias_atencion) then
      if i = 0 and local_ts::time >= c.hora_inicio_contacto and local_ts::time < c.hora_fin_contacto then
        return ts;
      elsif i > 0 or local_ts::time >= c.hora_fin_contacto then
        return ((dia + c.hora_fin_contacto) - interval '1 minute') at time zone c.zona_horaria;
      end if;
    end if;
  end loop;
  return null;
end $$;

-- Franja a la que pertenece un instante (RN-10: según la hora de inicio).
create function franja_de(ts timestamptz) returns franja_horaria
language sql stable set search_path = public as $$
  select case when hora_local(ts)::time < c.fin_franja_manana then 'manana'::franja_horaria
              else 'tarde'::franja_horaria end
  from configuracion c
$$;

-- Avanza el reloj simulado (solo para demostraciones).
create function avanzar_reloj(p_minutos integer) returns timestamptz
language plpgsql set search_path = public as $$
declare nuevo timestamptz;
begin
  update configuracion
     set reloj_simulado = coalesce(reloj_simulado, now()) + make_interval(mins => p_minutos)
   where id
  returning reloj_simulado into nuevo;
  return nuevo;
end $$;

-- ---------------------------------------------------------------------
-- Reacción 1: al cancelar una cita se crea su recuperación (RN-04, RN-14)
-- ---------------------------------------------------------------------
create function al_cancelar_cita() returns trigger
language plpgsql set search_path = public as $$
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

  if minutos_restantes >= c.minutos_minimos_recuperacion then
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

create trigger citas_al_cancelar after update of estado on citas
  for each row
  when (new.estado = 'cancelada' and old.estado in ('agendada', 'confirmada', 'recuperada'))
  execute function al_cancelar_cita();

-- ---------------------------------------------------------------------
-- Reacción 2: al crear una cita activa (RN-05 y RN-13)
-- ---------------------------------------------------------------------
create function al_crear_cita() returns trigger
language plpgsql set search_path = public as $$
declare
  r record;
  le record;
begin
  -- RN-05: una cita creada o reprogramada por el personal o el chatbot sobre un
  -- horario en recuperación detiene la búsqueda y anula las ofertas pendientes.
  -- (Solo se omite al insertar la cita que crea la propia recuperación.)
  if tg_op = 'UPDATE' or new.origen <> 'recuperacion' then
    for r in
      select * from recuperaciones
      where estado in ('en_curso', 'pausada')
        and tstzrange(inicio, fin, '[)') && tstzrange(new.inicio, new.fin, '[)')
      for update
    loop
      update ofertas set estado = 'anulada' where recuperacion_id = r.id and estado = 'enviada';
      update recuperaciones
         set estado = 'cubierta_manual', cita_nueva_id = new.id, finalizada_en = ahora(),
             motivo_fin = 'El horario se agendó manualmente'
       where id = r.id;
      perform registrar('horario_cubierto_manualmente', 'RN-05',
        'El horario se llenó con una cita agendada manualmente; se detiene la búsqueda y se anulan las ofertas pendientes',
        new.cliente_id, new.id, r.id);
    end loop;
  end if;

  -- RN-13: quien obtiene una cita sale de la lista de espera de ese servicio.
  for le in
    update lista_espera
       set estado = 'cerrada', cerrado_en = ahora(), motivo_cierre = 'Obtuvo una cita para este servicio'
     where cliente_id = new.cliente_id and servicio_id = new.servicio_id and estado = 'activa'
    returning id
  loop
    perform registrar('lista_espera_cerrada', 'RN-13',
      format('%s sale de la lista de espera porque obtuvo una cita', (select nombre from clientes where id = new.cliente_id)),
      new.cliente_id, new.id);
  end loop;

  return new;
end $$;

create trigger citas_al_crear after insert on citas
  for each row when (new.estado in ('agendada', 'confirmada', 'recuperada'))
  execute function al_crear_cita();

-- RN-03 y RN-05: reprogramar una cita hacia un horario en recuperación también lo cubre.
create trigger citas_al_reprogramar after update of inicio on citas
  for each row when (new.estado in ('agendada', 'confirmada', 'recuperada') and new.inicio is distinct from old.inicio)
  execute function al_crear_cita();

-- ---------------------------------------------------------------------
-- Lista de espera
-- ---------------------------------------------------------------------

-- RN-09, RN-10 y RN-11: inscribe o, si ya hay una inscripción activa para
-- el mismo servicio, actualiza su franja y días.
create function inscribir_lista_espera(
  p_cliente_id bigint, p_servicio_id bigint, p_franja franja_horaria,
  p_dias smallint[] default null, p_origen origen_registro default 'panel'
) returns jsonb
language plpgsql set search_path = public as $$
declare
  existente lista_espera;
  nuevo_id bigint;
  nombre_cliente text;
  nombre_servicio text;
begin
  select nombre into nombre_cliente from clientes where id = p_cliente_id;
  select nombre into nombre_servicio from servicios where id = p_servicio_id;
  select * into existente from lista_espera
   where cliente_id = p_cliente_id and servicio_id = p_servicio_id and estado = 'activa' for update;

  if existente.id is not null then
    update lista_espera set franja = p_franja, dias_preferidos = p_dias where id = existente.id;
    perform registrar('inscripcion_actualizada', 'RN-11',
      format('%s ya estaba en la lista de espera de %s; se actualizó su franja', nombre_cliente, nombre_servicio),
      p_cliente_id);
    return jsonb_build_object('resultado', 'actualizada', 'lista_espera_id', existente.id);
  end if;

  insert into lista_espera (cliente_id, servicio_id, franja, dias_preferidos, origen)
  values (p_cliente_id, p_servicio_id, p_franja, p_dias, p_origen)
  returning id into nuevo_id;
  perform registrar('inscripcion_creada', 'RN-09',
    format('%s entró a la lista de espera de %s', nombre_cliente, nombre_servicio), p_cliente_id);
  return jsonb_build_object('resultado', 'creada', 'lista_espera_id', nuevo_id);
end $$;

-- RN-13: el cliente pide salir de la lista (de un servicio o de todas).
create function retirar_de_lista_espera(p_cliente_id bigint, p_servicio_id bigint default null) returns integer
language plpgsql set search_path = public as $$
declare total integer;
begin
  update lista_espera set estado = 'retirada', cerrado_en = ahora(), motivo_cierre = 'El cliente pidió salir'
   where cliente_id = p_cliente_id and estado = 'activa'
     and (p_servicio_id is null or servicio_id = p_servicio_id);
  get diagnostics total = row_count;
  if total > 0 then
    perform registrar('lista_espera_retirada', 'RN-13',
      format('%s pidió salir de la lista de espera', (select nombre from clientes where id = p_cliente_id)), p_cliente_id);
  end if;
  return total;
end $$;

-- RN-12: marca como vencidas las inscripciones que cumplieron su vigencia.
create function vencer_inscripciones() returns integer
language plpgsql set search_path = public as $$
declare
  le record;
  total integer := 0;
begin
  for le in
    update lista_espera set estado = 'vencida', cerrado_en = ahora(), motivo_cierre = 'Cumplió su vigencia'
     where estado = 'activa' and vence_en <= ahora()
    returning id, cliente_id
  loop
    total := total + 1;
    perform registrar('inscripcion_vencida', 'RN-12',
      format('La inscripción de %s en la lista de espera venció', (select nombre from clientes where id = le.cliente_id)),
      le.cliente_id);
  end loop;
  return total;
end $$;

-- ---------------------------------------------------------------------
-- Candidatos para un horario libre (RN-17 a RN-20, RN-24, RN-31)
-- Devuelve a todos los evaluados: los elegibles con su orden y los
-- descartados con el motivo y la regla, para mostrarlos en el panel.
-- ---------------------------------------------------------------------
create function candidatos(p_recuperacion_id bigint)
returns table (
  orden integer, nivel nivel_oferta, cliente_id bigint, cliente text,
  lista_espera_id bigint, interes_previo_id bigint, referencia timestamptz,
  elegible boolean, motivo text, regla text
)
language sql stable set search_path = public as $$
  with
  cfg as (select * from configuracion),
  r as (select * from recuperaciones where id = p_recuperacion_id),
  base as (
    select 'lista_espera'::nivel_oferta as nivel, le.cliente_id, le.id as lista_espera_id,
           null::bigint as interes_previo_id, le.inscrito_en as referencia,
           le.franja, le.dias_preferidos, (le.vence_en <= ahora()) as vencido, false as duplicado
    from lista_espera le, r
    where le.servicio_id = r.servicio_id and le.estado = 'activa'
    union all
    select 'interes_previo', ip.cliente_id, null, ip.id, ip.preguntado_en,
           ip.franja, ip.dias_preferidos,
           (ip.preguntado_en < ahora() - make_interval(days => (select dias_max_interes_previo from cfg))),
           exists (select 1 from lista_espera le2, r r2
                   where le2.cliente_id = ip.cliente_id and le2.servicio_id = r2.servicio_id and le2.estado = 'activa')
    from intereses_previos ip, r
    where ip.servicio_id = r.servicio_id and ip.estado = 'disponible'
  ),
  evaluado as (
    select b.*, cl.nombre as cliente,
      case
        when cl.excluido_en is not null or not cl.acepta_ofertas then 'Está en la lista de exclusión'
        when b.vencido and b.nivel = 'lista_espera' then 'Su inscripción venció'
        when b.vencido then 'El interés tiene más de los días permitidos'
        when b.duplicado then 'Ya está en la lista de espera de este servicio'
        when exists (select 1 from ofertas o where o.recuperacion_id = r.id and o.cliente_id = b.cliente_id)
             then 'Ya recibió una oferta por este horario'
        when b.franja <> 'cualquiera' and b.franja <> franja_de(r.inicio) then 'El horario está fuera de su franja preferida'
        when b.dias_preferidos is not null and not (extract(isodow from hora_local(r.inicio))::smallint = any (b.dias_preferidos))
             then 'El horario no está en sus días preferidos'
        when exists (select 1 from citas ci where ci.cliente_id = b.cliente_id
                      and ci.estado in ('agendada', 'confirmada', 'recuperada')
                      and tstzrange(ci.inicio, ci.fin, '[)') && tstzrange(r.inicio, r.fin, '[)'))
             then 'Tiene otra cita a esa hora'
        when (select count(*) from ofertas o where o.cliente_id = b.cliente_id
               and hora_local(o.enviada_en)::date = hora_local(ahora())::date) >= (select max_ofertas_por_dia from cfg)
             then 'Ya recibió el máximo de ofertas de hoy'
      end as motivo,
      case
        when cl.excluido_en is not null or not cl.acepta_ofertas then 'RN-31'
        when b.vencido and b.nivel = 'lista_espera' then 'RN-12'
        when b.vencido then 'RN-19'
        when b.duplicado then 'RN-18'
        when exists (select 1 from ofertas o where o.recuperacion_id = r.id and o.cliente_id = b.cliente_id) then 'RN-24'
        when b.franja <> 'cualquiera' and b.franja <> franja_de(r.inicio) then 'RN-17'
        when b.dias_preferidos is not null and not (extract(isodow from hora_local(r.inicio))::smallint = any (b.dias_preferidos)) then 'RN-17'
        when exists (select 1 from citas ci where ci.cliente_id = b.cliente_id
                      and ci.estado in ('agendada', 'confirmada', 'recuperada')
                      and tstzrange(ci.inicio, ci.fin, '[)') && tstzrange(r.inicio, r.fin, '[)')) then 'RN-17'
        when (select count(*) from ofertas o where o.cliente_id = b.cliente_id
               and hora_local(o.enviada_en)::date = hora_local(ahora())::date) >= (select max_ofertas_por_dia from cfg) then 'RN-24'
      end as regla
    from base b
    join clientes cl on cl.id = b.cliente_id
    cross join r
  )
  select
    case when e.motivo is null then
      row_number() over (partition by (e.motivo is null)
                         order by case e.nivel when 'lista_espera' then 1 else 2 end,
                                  case when e.nivel = 'lista_espera' then e.referencia end asc,   -- RN-18: más antigua primero
                                  case when e.nivel = 'interes_previo' then e.referencia end desc) -- RN-19: más reciente primero
    end::integer,
    e.nivel, e.cliente_id, e.cliente, e.lista_espera_id, e.interes_previo_id, e.referencia,
    e.motivo is null, e.motivo, e.regla
  from evaluado e
  order by (e.motivo is null) desc, 1 nulls last, e.nivel, e.cliente
$$;

-- ---------------------------------------------------------------------
-- Avanzar una recuperación: envía la siguiente oferta si corresponde
-- (RN-15, RN-18, RN-19, RN-21, RN-22, RN-23, RN-25).
-- Devuelve qué pasó, para mostrarlo en el panel.
-- ---------------------------------------------------------------------
create function avanzar_recuperacion(p_recuperacion_id bigint) returns jsonb
language plpgsql set search_path = public as $$
declare
  c configuracion;
  r recuperaciones;
  cand record;
  nueva_oferta_id bigint;
  nombre_servicio text;
  texto text;
begin
  select * into c from configuracion;
  select * into r from recuperaciones where id = p_recuperacion_id for update;

  if r.id is null then
    return jsonb_build_object('resultado', 'no_existe');
  end if;
  if r.estado <> 'en_curso' then
    return jsonb_build_object('resultado', 'sin_cambios', 'estado', r.estado);
  end if;
  -- RN-21: si ya hay una oferta pendiente, se espera su respuesta.
  if exists (select 1 from ofertas where recuperacion_id = r.id and estado = 'enviada') then
    return jsonb_build_object('resultado', 'esperando_respuesta');
  end if;

  -- RN-15: desde el límite de anticipación no se envían ofertas nuevas.
  if ahora() > r.inicio - make_interval(mins => c.minutos_minimos_recuperacion) then
    update recuperaciones set estado = 'agotada', finalizada_en = ahora(),
           motivo_fin = 'Se alcanzó el límite de anticipación sin reemplazo'
     where id = r.id;
    perform registrar('recuperacion_sin_tiempo', 'RN-15',
      format('Se detiene la búsqueda: faltan menos de %s minutos para la cita', c.minutos_minimos_recuperacion),
      null, r.cita_cancelada_id, r.id);
    return jsonb_build_object('resultado', 'agotada', 'motivo', 'limite_de_tiempo');
  end if;

  -- RN-23: fuera del horario de contacto la búsqueda queda en espera.
  if not en_horario_contacto(ahora()) then
    return jsonb_build_object('resultado', 'fuera_de_horario_de_contacto');
  end if;

  select * into cand from candidatos(r.id) where elegible order by orden limit 1;

  if cand.cliente_id is null then
    update recuperaciones set estado = 'agotada', finalizada_en = ahora(),
           motivo_fin = 'No quedan candidatos compatibles'
     where id = r.id;
    perform registrar('recuperacion_agotada', 'RN-15', 'No quedan candidatos compatibles para este horario',
      null, r.cita_cancelada_id, r.id);
    return jsonb_build_object('resultado', 'agotada', 'motivo', 'sin_candidatos');
  end if;

  -- RN-19: paso al segundo nivel.
  if cand.nivel = 'interes_previo' and r.nivel_actual is distinct from 'interes_previo' then
    update recuperaciones set nivel_actual = 'interes_previo' where id = r.id;
    perform registrar('cambio_de_nivel', 'RN-19',
      'Nadie de la lista de espera tomó el horario; se busca entre los intereses previos', null, r.cita_cancelada_id, r.id);
  end if;

  insert into ofertas (recuperacion_id, cliente_id, nivel, lista_espera_id, interes_previo_id)
  values (r.id, cand.cliente_id, cand.nivel, cand.lista_espera_id, cand.interes_previo_id)
  returning id into nueva_oferta_id;

  -- RN-25: el mensaje indica servicio, fecha, hora y cómo responder.
  select nombre into nombre_servicio from servicios where id = r.servicio_id;
  texto := format('Hola %s, se liberó un espacio para %s el %s a las %s. ¿Lo quieres? Responde 1 para aceptar o 2 para rechazar. Tienes %s minutos.',
                  split_part(cand.cliente, ' ', 1), nombre_servicio,
                  to_char(hora_local(r.inicio), 'DD/MM'), to_char(hora_local(r.inicio), 'HH24:MI'),
                  c.minutos_plazo_oferta);
  insert into mensajes (cliente_id, direccion, tipo, contenido, oferta_id)
  values (cand.cliente_id, 'saliente', 'oferta', texto, nueva_oferta_id);

  perform registrar('oferta_enviada', case when cand.nivel = 'lista_espera' then 'RN-18' else 'RN-19' end,
    format('Oferta enviada a %s (%s)', cand.cliente,
           case when cand.nivel = 'lista_espera' then 'lista de espera' else 'interés previo' end),
    cand.cliente_id, r.cita_cancelada_id, r.id, nueva_oferta_id);

  return jsonb_build_object('resultado', 'oferta_enviada', 'oferta_id', nueva_oferta_id,
                            'cliente', cand.cliente, 'nivel', cand.nivel);
end $$;

-- ---------------------------------------------------------------------
-- Respuestas a una oferta
-- ---------------------------------------------------------------------

-- RN-26, RN-27 y RN-28: aceptación, todo en una sola operación.
create function aceptar_oferta(p_oferta_id bigint) returns jsonb
language plpgsql set search_path = public as $$
declare
  o ofertas;
  r recuperaciones;
  nombre_cliente text;
  nueva_cita_id bigint;
  valida boolean;
  motivo text;
begin
  select * into o from ofertas where id = p_oferta_id for update;
  if o.id is null then
    return jsonb_build_object('aceptada', false, 'motivo', 'La oferta no existe');
  end if;
  select * into r from recuperaciones where id = o.recuperacion_id for update;
  select nombre into nombre_cliente from clientes where id = o.cliente_id;

  -- Una oferta pendiente cuyo plazo ya pasó se trata como vencida (RN-22).
  if o.estado = 'enviada' and ahora() > o.vence_en then
    update ofertas set estado = 'vencida' where id = o.id;
    o.estado := 'vencida';
    perform registrar('oferta_vencida', 'RN-22', format('La oferta a %s venció sin respuesta', nombre_cliente),
      o.cliente_id, r.cita_cancelada_id, r.id, o.id);
  end if;

  if r.estado not in ('en_curso', 'pausada') then
    valida := false; motivo := 'El horario ya no está disponible';
  elsif o.estado = 'enviada' then
    valida := true;
  elsif o.estado = 'vencida' then
    -- RN-27: respuesta tardía, solo si nadie más tiene una oferta pendiente.
    if exists (select 1 from ofertas where recuperacion_id = r.id and estado = 'enviada' and id <> o.id) then
      valida := false; motivo := 'Respondió tarde y el horario ya se le ofreció a otra persona';
    else
      valida := true;
    end if;
  else
    valida := false; motivo := format('La oferta ya estaba %s', o.estado);
  end if;

  if not valida then
    update ofertas set respondida_en = coalesce(respondida_en, ahora()), respuesta = coalesce(respuesta, '1') where id = o.id;
    insert into mensajes (cliente_id, direccion, tipo, contenido, oferta_id)
    values (o.cliente_id, 'saliente', 'sistema',
            'Lo sentimos, ese espacio ya no está disponible. Conservas tu lugar en la lista de espera.', o.id);
    perform registrar('aceptacion_rechazada', 'RN-27', format('%s quiso aceptar, pero: %s', nombre_cliente, motivo),
      o.cliente_id, r.cita_cancelada_id, r.id, o.id);
    return jsonb_build_object('aceptada', false, 'motivo', motivo);
  end if;

  update ofertas set estado = 'aceptada', respondida_en = ahora(), respuesta = '1' where id = o.id;

  insert into citas (cliente_id, servicio_id, inicio, origen, estado, recuperacion_id, notas)
  values (o.cliente_id, r.servicio_id, r.inicio, 'recuperacion', 'recuperada', r.id,
          'Cita recuperada automáticamente')
  returning id into nueva_cita_id;

  update recuperaciones set estado = 'recuperada', cita_nueva_id = nueva_cita_id, finalizada_en = ahora(),
         motivo_fin = format('Aceptada por %s', nombre_cliente)
   where id = r.id;

  -- RN-28: se anulan las demás ofertas pendientes de ese horario.
  update ofertas set estado = 'anulada' where recuperacion_id = r.id and estado = 'enviada';
  -- RN-20: el interés previo ya se usó.
  if o.interes_previo_id is not null then
    update intereses_previos set estado = 'descartado' where id = o.interes_previo_id;
  end if;

  insert into mensajes (cliente_id, direccion, tipo, contenido, cita_id, oferta_id)
  values (o.cliente_id, 'saliente', 'confirmacion',
          format('¡Listo, %s! Tu cita quedó confirmada para el %s.', split_part(nombre_cliente, ' ', 1), fecha_texto(r.inicio)),
          nueva_cita_id, o.id);

  perform registrar('cita_recuperada', 'RN-26',
    format('%s aceptó: la cita quedó confirmada automáticamente para el %s', nombre_cliente, fecha_texto(r.inicio)),
    o.cliente_id, nueva_cita_id, r.id, o.id);

  return jsonb_build_object('aceptada', true, 'cita_id', nueva_cita_id);
end $$;

-- Rechazo de una oferta: la persona sigue en la lista de espera (RN-13).
create function rechazar_oferta(p_oferta_id bigint) returns jsonb
language plpgsql set search_path = public as $$
declare
  o ofertas;
  nombre_cliente text;
begin
  select * into o from ofertas where id = p_oferta_id for update;
  if o.id is null or o.estado <> 'enviada' then
    return jsonb_build_object('rechazada', false, 'motivo', 'La oferta no está pendiente');
  end if;
  select nombre into nombre_cliente from clientes where id = o.cliente_id;
  update ofertas set estado = 'rechazada', respondida_en = ahora(), respuesta = '2' where id = o.id;
  perform registrar('oferta_rechazada', 'RN-13',
    format('%s rechazó la oferta; conserva su lugar en la lista de espera', nombre_cliente),
    o.cliente_id, null, o.recuperacion_id, o.id);
  return jsonb_build_object('rechazada', true);
end $$;

-- RN-22: marca como vencidas las ofertas sin respuesta dentro del plazo.
create function vencer_ofertas() returns integer
language plpgsql set search_path = public as $$
declare
  o record;
  total integer := 0;
begin
  for o in
    update ofertas set estado = 'vencida'
     where estado = 'enviada' and vence_en < ahora()
    returning id, cliente_id, recuperacion_id
  loop
    total := total + 1;
    perform registrar('oferta_vencida', 'RN-22',
      format('La oferta a %s venció sin respuesta; se pasa al siguiente candidato',
             (select nombre from clientes where id = o.cliente_id)),
      o.cliente_id, null, o.recuperacion_id, o.id);
  end loop;
  return total;
end $$;

-- Ciclo completo del motor: vence ofertas y avanza todas las recuperaciones activas.
-- El panel o el chatbot lo llaman periódicamente (por ejemplo, cada minuto).
create function procesar_recuperaciones() returns jsonb
language plpgsql set search_path = public as $$
declare
  r record;
  resultados jsonb := '[]'::jsonb;
  vencidas integer;
begin
  perform vencer_inscripciones();
  vencidas := vencer_ofertas();
  for r in select id from recuperaciones where estado = 'en_curso' order by inicio loop
    resultados := resultados || jsonb_build_object('recuperacion_id', r.id) || avanzar_recuperacion(r.id);
  end loop;
  return jsonb_build_object('ofertas_vencidas', vencidas, 'recuperaciones', resultados);
end $$;

-- RN-16: el personal puede iniciar, pausar, reanudar o detener una recuperación.
-- Al reiniciar no se vuelve a ofrecer a quien ya recibió oferta por ese horario (RN-24).
create function cambiar_estado_recuperacion(p_recuperacion_id bigint, p_accion text) returns jsonb
language plpgsql set search_path = public as $$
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

-- ---------------------------------------------------------------------
-- Citas: cancelar, confirmar y recordatorios
-- ---------------------------------------------------------------------

-- Cancela una cita activa; el disparador inicia la recuperación (RN-04).
create function cancelar_cita(p_cita_id bigint, p_origen origen_cancelacion) returns jsonb
language plpgsql set search_path = public as $$
declare rec_id bigint;
begin
  update citas set estado = 'cancelada', cancelada_en = ahora(), origen_cancelacion = p_origen
   where id = p_cita_id and estado in ('agendada', 'confirmada', 'recuperada');
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'La cita no está activa');
  end if;
  select id into rec_id from recuperaciones where cita_cancelada_id = p_cita_id;
  return jsonb_build_object('ok', true, 'recuperacion_id', rec_id,
                            'estado_recuperacion', (select estado from recuperaciones where id = rec_id));
end $$;

-- RN-07: el cliente confirma su cita.
create function confirmar_cita(p_cita_id bigint) returns jsonb
language plpgsql set search_path = public as $$
begin
  update citas set estado = 'confirmada', confirmada_en = ahora()
   where id = p_cita_id and estado = 'agendada';
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'La cita no está agendada');
  end if;
  perform registrar('cita_confirmada', 'RN-07', 'El cliente confirmó su cita',
    (select cliente_id from citas where id = p_cita_id), p_cita_id);
  return jsonb_build_object('ok', true);
end $$;

-- RN-06 y RN-23: genera los recordatorios que ya corresponde enviar.
create function enviar_recordatorios() returns integer
language plpgsql set search_path = public as $$
declare
  c configuracion;
  fila record;
  total integer := 0;
begin
  select * into c from configuracion;
  if not en_horario_contacto(ahora()) then
    return 0;
  end if;

  for fila in
    select ci.*, cl.nombre as cliente, s.nombre as servicio
    from citas ci
    join clientes cl on cl.id = ci.cliente_id
    join servicios s on s.id = ci.servicio_id
    where ci.estado = 'agendada'
      and ci.recordatorio_enviado_en is null
      and ci.inicio > ahora()
      and cl.excluido_en is null                                                  -- RN-31
      and ci.creado_en <= ci.inicio - make_interval(hours => c.horas_recordatorio) -- RN-06: creadas con anticipación
      and ahora() >= momento_contacto_anterior(ci.inicio - make_interval(hours => c.horas_recordatorio))
    for update of ci
  loop
    insert into mensajes (cliente_id, direccion, tipo, contenido, cita_id)
    values (fila.cliente_id, 'saliente', 'recordatorio',
            format('Hola %s, te recordamos tu cita de %s el %s. Responde 1 para confirmar o 2 para cancelar.',
                   split_part(fila.cliente, ' ', 1), fila.servicio, fecha_texto(fila.inicio)),
            fila.id);
    update citas set recordatorio_enviado_en = ahora() where id = fila.id;
    perform registrar('recordatorio_enviado', 'RN-06', format('Recordatorio enviado a %s', fila.cliente), fila.cliente_id, fila.id);
    total := total + 1;
  end loop;
  return total;
end $$;
