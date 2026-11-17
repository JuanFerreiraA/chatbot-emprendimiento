-- =====================================================================
-- Recuperación inteligente de citas: esquema de base de datos
-- Motor: PostgreSQL (Supabase)
-- Cada regla de negocio que se garantiza en la base de datos lleva su
-- código RN, según el documento "Reglas de negocio".
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipos enumerados (estados y catálogos fijos)
-- ---------------------------------------------------------------------
create type estado_cita as enum (
  'agendada', 'confirmada', 'cancelada', 'recuperada', 'completada', 'no_asistio'
);
create type origen_cita as enum ('panel', 'chatbot', 'recuperacion');
create type origen_cancelacion as enum ('cliente_recordatorio', 'cliente_chat', 'personal');
create type origen_registro as enum ('chatbot', 'panel');
create type franja_horaria as enum ('manana', 'tarde', 'cualquiera');
create type estado_lista_espera as enum ('activa', 'cerrada', 'retirada', 'vencida');
create type estado_interes as enum ('disponible', 'descartado');
create type estado_recuperacion as enum (
  'en_curso', 'pausada', 'recuperada', 'cubierta_manual', 'agotada', 'detenida', 'perdida'
);
create type nivel_oferta as enum ('lista_espera', 'interes_previo');
create type estado_oferta as enum ('enviada', 'aceptada', 'rechazada', 'vencida', 'anulada');
create type direccion_mensaje as enum ('entrante', 'saliente');
create type tipo_mensaje as enum ('texto', 'recordatorio', 'oferta', 'confirmacion', 'sistema');

-- ---------------------------------------------------------------------
-- 2. Configuración del negocio (una sola fila)
--    Valores configurables de la sección 13 de las reglas.
-- ---------------------------------------------------------------------
create table configuracion (
  id                           boolean primary key default true check (id),
  nombre_negocio               text        not null default 'Mi centro de estética',
  zona_horaria                 text        not null default 'America/Bogota',
  dias_atencion                smallint[]  not null default '{1,2,3,4,5,6}',   -- RN-01 (1 = lunes ... 7 = domingo)
  hora_apertura                time        not null default '08:00',            -- RN-01
  hora_cierre                  time        not null default '19:00',            -- RN-01
  hora_inicio_contacto         time        not null default '08:00',            -- RN-23
  hora_fin_contacto            time        not null default '19:00',            -- RN-23
  fin_franja_manana            time        not null default '12:00',            -- RN-10
  horas_recordatorio           integer     not null default 24,                 -- RN-06
  dias_vigencia_lista          integer     not null default 30,                 -- RN-12
  minutos_minimos_recuperacion integer     not null default 60,                 -- RN-14
  dias_max_interes_previo      integer     not null default 30,                 -- RN-19
  minutos_plazo_oferta         integer     not null default 15,                 -- RN-22
  max_ofertas_por_dia          integer     not null default 2,                  -- RN-24
  reloj_simulado               timestamptz,                                     -- solo para demostraciones: null = hora real
  actualizado_en               timestamptz not null default now(),
  constraint dias_atencion_validos check (dias_atencion <@ '{1,2,3,4,5,6,7}' and cardinality(dias_atencion) > 0),
  constraint horario_atencion_valido check (hora_cierre > hora_apertura),
  constraint horario_contacto_valido check (hora_fin_contacto > hora_inicio_contacto),
  constraint franja_manana_valida check (fin_franja_manana > hora_apertura and fin_franja_manana < hora_cierre),
  constraint valores_positivos check (
    horas_recordatorio > 0 and dias_vigencia_lista > 0 and minutos_minimos_recuperacion >= 0
    and dias_max_interes_previo > 0 and minutos_plazo_oferta > 0 and max_ofertas_por_dia > 0
  )
);

insert into configuracion default values;

-- Convierte un instante a la hora local del negocio.
create function hora_local(ts timestamptz) returns timestamp
language sql stable set search_path = public as $$
  select ts at time zone (select zona_horaria from configuracion)
$$;

-- Hora actual del sistema. Si hay un reloj simulado configurado, se usa ese
-- (permite demostrar recordatorios y plazos sin esperar en tiempo real).
create function ahora() returns timestamptz
language sql stable set search_path = public as $$
  select coalesce((select reloj_simulado from configuracion), now())
$$;

-- ---------------------------------------------------------------------
-- 3. Catálogos: servicios y clientes
-- ---------------------------------------------------------------------
create table servicios (
  id               bigint generated always as identity primary key,
  nombre           text          not null unique,
  duracion_minutos integer       not null check (duracion_minutos between 5 and 480),
  precio           numeric(12,0) not null check (precio >= 0),   -- pesos colombianos
  activo           boolean       not null default true,
  creado_en        timestamptz   not null default now()
);

create table clientes (
  id             bigint generated always as identity primary key,
  nombre         text        not null,
  telefono       text        not null unique                         -- formato internacional, p. ej. +573001234567
                 check (telefono ~ '^\+[1-9][0-9]{7,14}$'),
  acepta_ofertas boolean     not null default true,
  excluido_en    timestamptz,                                         -- RN-31: lista de exclusión
  creado_en      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Agenda
-- ---------------------------------------------------------------------
create table citas (
  id                     bigint generated always as identity primary key,
  cliente_id             bigint             not null references clientes(id),
  servicio_id            bigint             not null references servicios(id),
  inicio                 timestamptz        not null,
  fin                    timestamptz        not null,                -- se calcula con la duración del servicio
  estado                 estado_cita        not null default 'agendada',
  origen                 origen_cita        not null,
  recuperacion_id        bigint,                                     -- si la cita ocupa un horario recuperado
  recordatorio_enviado_en timestamptz,                                -- RN-06
  confirmada_en          timestamptz,                                -- RN-07
  cancelada_en           timestamptz,
  origen_cancelacion     origen_cancelacion,
  notas                  text,
  creado_en              timestamptz        not null default ahora(),
  actualizado_en         timestamptz        not null default now(),
  constraint fin_despues_de_inicio check (fin > inicio),
  constraint cancelacion_completa check (
    (estado = 'cancelada') = (cancelada_en is not null and origen_cancelacion is not null)
  ),
  constraint recuperada_tiene_origen check (
    (estado = 'recuperada') = (origen = 'recuperacion' and recuperacion_id is not null)
  ),
  -- RN-02: dos citas activas no pueden cruzarse en el tiempo.
  constraint sin_cruce_de_citas exclude using gist (
    tstzrange(inicio, fin, '[)') with &&
  ) where (estado in ('agendada', 'confirmada', 'recuperada'))
);

create index citas_inicio_idx on citas (inicio);
create index citas_cliente_idx on citas (cliente_id);

-- ---------------------------------------------------------------------
-- 5. Lista de espera e intereses previos
-- ---------------------------------------------------------------------
create table lista_espera (
  id               bigint generated always as identity primary key,
  cliente_id       bigint              not null references clientes(id),
  servicio_id      bigint              not null references servicios(id),
  franja           franja_horaria      not null,                     -- RN-10
  dias_preferidos  smallint[],                                       -- RN-10: null = cualquier día
  estado           estado_lista_espera not null default 'activa',
  origen           origen_registro     not null,                     -- RN-09
  inscrito_en      timestamptz         not null default ahora(),
  vence_en         timestamptz         not null,                     -- RN-12: se calcula al inscribir
  cerrado_en       timestamptz,
  motivo_cierre    text,
  constraint dias_validos check (dias_preferidos is null or (dias_preferidos <@ '{1,2,3,4,5,6,7}' and cardinality(dias_preferidos) > 0)),
  constraint cierre_completo check ((estado = 'activa') = (cerrado_en is null))
);

-- RN-11: una sola inscripción activa por teléfono (cliente) y servicio.
create unique index lista_espera_unica_activa on lista_espera (cliente_id, servicio_id) where estado = 'activa';
create index lista_espera_orden_idx on lista_espera (servicio_id, inscrito_en) where estado = 'activa';   -- RN-18

create table conversaciones (
  cliente_id               bigint primary key references clientes(id),
  requiere_personal        boolean     not null default false,      -- RN-29 / RN-30
  motivo_derivacion        text,
  derivada_en              timestamptz,
  atendida_en              timestamptz,
  intentos_no_entendidos   smallint    not null default 0 check (intentos_no_entendidos >= 0),
  ultimo_mensaje_en        timestamptz
);

create table mensajes (
  id          bigint generated always as identity primary key,
  cliente_id  bigint            not null references clientes(id),
  direccion   direccion_mensaje not null,
  tipo        tipo_mensaje      not null default 'texto',
  contenido   text              not null,
  enviado_en  timestamptz       not null default ahora(),
  entregado_en timestamptz,                                    -- cuándo el canal (WhatsApp) lo entregó
  cita_id     bigint references citas(id),
  oferta_id   bigint                                             -- se enlaza más abajo
);

create index mensajes_cliente_idx on mensajes (cliente_id, enviado_en);

-- Un interés previo solo se registra si la persona NO rechazó inscribirse (RN-19).
create table intereses_previos (
  id               bigint generated always as identity primary key,
  cliente_id       bigint         not null references clientes(id),
  servicio_id      bigint         not null references servicios(id),
  franja           franja_horaria not null,
  dias_preferidos  smallint[],
  texto_original   text           not null,                       -- lo que escribió la persona
  mensaje_id       bigint references mensajes(id),
  preguntado_en    timestamptz    not null,
  estado           estado_interes not null default 'disponible',
  constraint dias_validos check (dias_preferidos is null or (dias_preferidos <@ '{1,2,3,4,5,6,7}' and cardinality(dias_preferidos) > 0))
);

create index intereses_recientes_idx on intereses_previos (servicio_id, preguntado_en desc) where estado = 'disponible';

-- ---------------------------------------------------------------------
-- 6. Recuperación de horarios y ofertas
-- ---------------------------------------------------------------------
create table recuperaciones (
  id                bigint generated always as identity primary key,
  cita_cancelada_id bigint              not null unique references citas(id),
  servicio_id       bigint              not null references servicios(id),
  inicio            timestamptz         not null,
  fin               timestamptz         not null,
  estado            estado_recuperacion not null default 'en_curso',
  nivel_actual      nivel_oferta,
  iniciada_en       timestamptz         not null default ahora(),
  finalizada_en     timestamptz,
  cita_nueva_id     bigint references citas(id),
  motivo_fin        text,
  constraint recuperada_tiene_cita check (
    (estado in ('recuperada', 'cubierta_manual')) = (cita_nueva_id is not null)
  ),
  constraint finalizada_completa check (
    (estado in ('en_curso', 'pausada')) = (finalizada_en is null)
  )
);

alter table citas
  add constraint citas_recuperacion_fk foreign key (recuperacion_id) references recuperaciones(id);

create table ofertas (
  id                bigint generated always as identity primary key,
  recuperacion_id   bigint        not null references recuperaciones(id),
  cliente_id        bigint        not null references clientes(id),
  nivel             nivel_oferta  not null,
  lista_espera_id   bigint references lista_espera(id),
  interes_previo_id bigint references intereses_previos(id),
  estado            estado_oferta not null default 'enviada',
  enviada_en        timestamptz   not null default ahora(),
  vence_en          timestamptz   not null,                       -- RN-22: se calcula al enviar
  respondida_en     timestamptz,
  respuesta         text,
  -- RN-18 / RN-19: cada oferta sale de su nivel correspondiente.
  constraint origen_coherente check (
    (nivel = 'lista_espera'   and lista_espera_id is not null and interes_previo_id is null) or
    (nivel = 'interes_previo' and interes_previo_id is not null and lista_espera_id is null)
  ),
  -- RN-24: como máximo una oferta por persona para el mismo horario.
  constraint una_oferta_por_horario unique (recuperacion_id, cliente_id)
);

-- RN-21: las ofertas van de a una; solo una oferta pendiente por horario.
create unique index una_oferta_pendiente on ofertas (recuperacion_id) where estado = 'enviada';
-- RN-26: un horario solo puede tener una oferta aceptada.
create unique index una_oferta_aceptada on ofertas (recuperacion_id) where estado = 'aceptada';
create index ofertas_cliente_dia_idx on ofertas (cliente_id, enviada_en);

alter table mensajes
  add constraint mensajes_oferta_fk foreign key (oferta_id) references ofertas(id);

-- ---------------------------------------------------------------------
-- 7. Registro de actividad (RN-32)
-- ---------------------------------------------------------------------
create table registro_actividad (
  id              bigint generated always as identity primary key,
  ocurrido_en     timestamptz not null default ahora(),
  tipo            text        not null,                 -- p. ej. oferta_enviada, candidato_descartado
  regla           text        check (regla ~ '^RN-[0-9]{2}$'),   -- regla que justifica la decisión
  descripcion     text        not null,                 -- motivo legible para el panel
  cliente_id      bigint references clientes(id),
  cita_id         bigint references citas(id),
  recuperacion_id bigint references recuperaciones(id),
  oferta_id       bigint references ofertas(id),
  datos           jsonb
);

create index registro_reciente_idx on registro_actividad (ocurrido_en desc);

-- Índices para las llaves foráneas (rendimiento; Supabase los recomienda).
create index citas_servicio_idx           on citas (servicio_id);
create index citas_recuperacion_idx       on citas (recuperacion_id);
create index lista_espera_servicio_idx    on lista_espera (servicio_id);
create index mensajes_cita_idx            on mensajes (cita_id);
create index mensajes_oferta_idx          on mensajes (oferta_id);
create index intereses_cliente_idx        on intereses_previos (cliente_id);
create index intereses_mensaje_idx        on intereses_previos (mensaje_id);
create index recuperaciones_servicio_idx  on recuperaciones (servicio_id);
create index recuperaciones_cita_nueva_idx on recuperaciones (cita_nueva_id);
create index ofertas_lista_espera_idx     on ofertas (lista_espera_id);
create index ofertas_interes_idx          on ofertas (interes_previo_id);
create index registro_cliente_idx         on registro_actividad (cliente_id);
create index registro_cita_idx            on registro_actividad (cita_id);
create index registro_recuperacion_idx    on registro_actividad (recuperacion_id);
create index registro_oferta_idx          on registro_actividad (oferta_id);

-- ---------------------------------------------------------------------
-- 8. Reglas que se validan con disparadores
-- ---------------------------------------------------------------------

-- Fecha de actualización automática.
create function tocar_actualizado_en() returns trigger
language plpgsql set search_path = public as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

create trigger citas_actualizado_en before update on citas
  for each row execute function tocar_actualizado_en();

create trigger configuracion_actualizado_en before update on configuracion
  for each row execute function tocar_actualizado_en();

-- RN-01 y RN-02: calcula el fin con la duración del servicio y valida el horario de atención.
create function validar_cita() returns trigger
language plpgsql set search_path = public as $$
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

  return new;
end $$;

create trigger citas_validar before insert or update of inicio, servicio_id on citas
  for each row execute function validar_cita();

-- RN-12: fija la fecha de vencimiento de la inscripción.
create function preparar_lista_espera() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.vence_en is null then
    new.vence_en := new.inscrito_en
      + make_interval(days => (select dias_vigencia_lista from configuracion));
  end if;
  return new;
end $$;

create trigger lista_espera_preparar before insert on lista_espera
  for each row execute function preparar_lista_espera();

-- RN-22, RN-23, RN-24 y RN-31: validaciones al crear una oferta.
create function validar_oferta() returns trigger
language plpgsql set search_path = public as $$
declare
  cfg configuracion;
  envio_local timestamp;
  ofertas_hoy integer;
begin
  select * into cfg from configuracion;
  envio_local := hora_local(new.enviada_en);

  -- RN-31: nunca se contacta a quien pidió no recibir mensajes.
  if exists (select 1 from clientes where id = new.cliente_id and (excluido_en is not null or not acepta_ofertas)) then
    raise exception 'RN-31: el cliente está en la lista de exclusión o no acepta ofertas' using errcode = 'check_violation';
  end if;

  -- RN-17 y RN-20: la inscripción o el interés deben ser de la misma persona y del mismo servicio del horario.
  if new.nivel = 'lista_espera' and not exists (
       select 1 from lista_espera le join recuperaciones r on r.id = new.recuperacion_id
       where le.id = new.lista_espera_id and le.cliente_id = new.cliente_id
         and le.servicio_id = r.servicio_id and le.estado = 'activa' and le.vence_en > new.enviada_en) then
    raise exception 'RN-17: la inscripción no está activa o no corresponde a este cliente y servicio' using errcode = 'check_violation';
  end if;
  if new.nivel = 'interes_previo' and not exists (
       select 1 from intereses_previos ip join recuperaciones r on r.id = new.recuperacion_id
       where ip.id = new.interes_previo_id and ip.cliente_id = new.cliente_id
         and ip.servicio_id = r.servicio_id and ip.estado = 'disponible'
         and ip.preguntado_en >= new.enviada_en - make_interval(days => cfg.dias_max_interes_previo)) then
    raise exception 'RN-20: el interés previo no está disponible o no corresponde a este cliente y servicio' using errcode = 'check_violation';
  end if;

  -- RN-23: solo dentro del horario y los días de contacto.
  if extract(isodow from envio_local)::smallint <> all (cfg.dias_atencion)
     or envio_local::time < cfg.hora_inicio_contacto
     or envio_local::time >= cfg.hora_fin_contacto then
    raise exception 'RN-23: fuera del horario de contacto' using errcode = 'check_violation';
  end if;

  -- RN-24: máximo de ofertas por persona en el mismo día.
  select count(*) into ofertas_hoy
  from ofertas
  where cliente_id = new.cliente_id
    and hora_local(enviada_en)::date = envio_local::date;

  if ofertas_hoy >= cfg.max_ofertas_por_dia then
    raise exception 'RN-24: el cliente ya recibió % ofertas hoy', cfg.max_ofertas_por_dia using errcode = 'check_violation';
  end if;

  -- RN-22: plazo de respuesta.
  if new.vence_en is null then
    new.vence_en := new.enviada_en + make_interval(mins => cfg.minutos_plazo_oferta);
  end if;

  return new;
end $$;

create trigger ofertas_validar before insert on ofertas
  for each row execute function validar_oferta();

-- ---------------------------------------------------------------------
-- 9. Indicadores (RN-33 a RN-37)
-- ---------------------------------------------------------------------
create view indicadores with (security_invoker = true) as
select
  count(*) filter (where r.estado = 'recuperada')                                  as citas_recuperadas,      -- RN-33
  count(*) filter (where r.estado = 'cubierta_manual')                             as cubiertos_manualmente,  -- RN-33
  round(coalesce(sum(s.duracion_minutos) filter (where r.estado = 'recuperada'), 0) / 60.0, 2) as horas_recuperadas,    -- RN-34
  coalesce(sum(s.precio) filter (where r.estado = 'recuperada'), 0)                as ingreso_recuperado,     -- RN-35
  count(*) filter (where r.estado <> 'perdida')                                    as cancelaciones_elegibles,
  round(
    count(*) filter (where r.estado = 'recuperada')::numeric
    / nullif(count(*) filter (where r.estado <> 'perdida'), 0) * 100, 1
  )                                                                                as tasa_recuperacion_pct,  -- RN-36
  (select count(*) from citas where origen_cancelacion = 'cliente_recordatorio')  as cancelaciones_anticipadas -- RN-37
from recuperaciones r
left join citas c     on c.id = r.cita_nueva_id
left join servicios s on s.id = c.servicio_id;

-- ---------------------------------------------------------------------
-- 10. Seguridad (Supabase): solo el personal autenticado usa el panel.
--     El chatbot usará la clave de servicio, que no pasa por estas políticas.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'configuracion', 'servicios', 'clientes', 'citas', 'lista_espera', 'conversaciones',
    'mensajes', 'intereses_previos', 'recuperaciones', 'ofertas', 'registro_actividad'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy personal_acceso_total on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 11. Tiempo real (solo existe en Supabase): el panel se actualiza solo.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['citas', 'lista_espera', 'recuperaciones', 'ofertas', 'registro_actividad', 'mensajes', 'conversaciones'] loop
      execute format('alter publication supabase_realtime add table %I', t);
    end loop;
  end if;
end $$;
