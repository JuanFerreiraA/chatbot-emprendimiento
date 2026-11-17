-- =====================================================================
-- Migración 07: soporte del chatbot de Telegram (etapa 3)
-- ---------------------------------------------------------------------
-- 1. vinculos_telegram: une un chat de Telegram con el teléfono de un
--    cliente. Se guarda por teléfono (sin llave foránea) para que
--    reiniciar_demo(), que borra y recrea los clientes, no la borre (DP1).
-- 2. horarios_disponibles(): horarios libres de un servicio en un día y
--    franja, respetando RN-01 (horario de atención), RN-02 (sin cruces) y
--    sin tocar horarios que están en recuperación (DP3).
-- 3. excluir_cliente(): RN-31, el cliente pide no recibir más mensajes.
-- 4. derivar_conversacion() y atender_conversacion(): RN-29 y RN-30.
-- =====================================================================

create table public.vinculos_telegram (
  chat_id            bigint primary key,
  etapa              text not null default 'nuevo'
                     check (etapa in ('nuevo', 'esperando_codigo', 'eligiendo_cliente', 'esperando_telefono', 'vinculado')),
  telefono           text check (telefono is null or telefono ~ '^\+[1-9][0-9]{7,14}$'),
  nombre_telegram    text,
  modo               text not null default 'demo' check (modo in ('demo', 'real')),
  vinculado_en       timestamptz,
  intentos_codigo    smallint not null default 0 check (intentos_codigo >= 0),
  bloqueado_hasta    timestamptz,
  contexto           jsonb not null default '{}'::jsonb,
  aviso_derivada_en  timestamptz,
  bloqueo_bot_en     timestamptz,
  actualizado_en     timestamptz not null default now(),
  constraint vinculado_tiene_telefono check ((etapa = 'vinculado') = (telefono is not null and vinculado_en is not null))
);

comment on table public.vinculos_telegram is
  'Chat de Telegram vinculado al teléfono de un cliente (etapa 3). Sin llave foránea a clientes a propósito: reiniciar_demo() no la borra.';

create unique index vinculos_telegram_telefono_unico on public.vinculos_telegram (telefono) where etapa = 'vinculado';

create trigger vinculos_telegram_actualizado_en
  before update on public.vinculos_telegram
  for each row execute function public.tocar_actualizado_en();

alter table public.vinculos_telegram enable row level security;

create policy personal_lectura on public.vinculos_telegram for select to authenticated using (true);

revoke all on table public.vinculos_telegram from public, anon, authenticated;
grant select on table public.vinculos_telegram to authenticated;
grant all on table public.vinculos_telegram to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'alter publication supabase_realtime add table public.vinculos_telegram';
  end if;
end $$;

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
  from candidatos ca
  where ca.ini > ahora()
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

comment on function public.horarios_disponibles(bigint, date, franja_horaria) is
  'Horarios libres de un servicio en un día y franja (RN-01, RN-02). Solo horarios futuros según ahora().';

create or replace function public.excluir_cliente(p_cliente_id bigint)
returns jsonb
language plpgsql
set search_path to 'public'
as $$
declare nombre_cliente text;
begin
  update clientes set excluido_en = ahora(), acepta_ofertas = false
   where id = p_cliente_id and excluido_en is null
  returning nombre into nombre_cliente;
  if nombre_cliente is null then
    return jsonb_build_object('ok', false, 'motivo', 'El cliente no existe o ya estaba excluido');
  end if;
  perform registrar('cliente_excluido', 'RN-31',
    format('%s pidió no recibir más mensajes; pasa a la lista de exclusión', nombre_cliente), p_cliente_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.derivar_conversacion(p_cliente_id bigint, p_motivo text)
returns jsonb
language plpgsql
set search_path to 'public'
as $$
begin
  insert into conversaciones (cliente_id, requiere_personal, motivo_derivacion, derivada_en, atendida_en, intentos_no_entendidos)
  values (p_cliente_id, true, p_motivo, ahora(), null, 0)
  on conflict (cliente_id) do update
    set requiere_personal = true, motivo_derivacion = excluded.motivo_derivacion,
        derivada_en = excluded.derivada_en, atendida_en = null, intentos_no_entendidos = 0;
  perform registrar('conversacion_derivada', 'RN-29',
    format('La conversación con %s pasa al personal: %s', (select nombre from clientes where id = p_cliente_id), p_motivo),
    p_cliente_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.atender_conversacion(p_cliente_id bigint)
returns jsonb
language plpgsql
set search_path to 'public'
as $$
begin
  update conversaciones
     set requiere_personal = false, atendida_en = ahora(), intentos_no_entendidos = 0
   where cliente_id = p_cliente_id and requiere_personal;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'La conversación no estaba derivada');
  end if;
  perform registrar('conversacion_atendida', 'RN-30',
    format('El personal atendió la conversación con %s', (select nombre from clientes where id = p_cliente_id)),
    p_cliente_id);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.horarios_disponibles(bigint, date, franja_horaria) from public, anon;
revoke all on function public.excluir_cliente(bigint) from public, anon;
revoke all on function public.derivar_conversacion(bigint, text) from public, anon;
revoke all on function public.atender_conversacion(bigint) from public, anon;
grant execute on function public.horarios_disponibles(bigint, date, franja_horaria) to authenticated, service_role;
grant execute on function public.excluir_cliente(bigint) to authenticated, service_role;
grant execute on function public.derivar_conversacion(bigint, text) to authenticated, service_role;
grant execute on function public.atender_conversacion(bigint) to authenticated, service_role;