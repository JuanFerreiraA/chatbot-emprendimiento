-- =====================================================================
-- Permisos por rol (Supabase)
-- Ejecutar después de schema.sql y logica.sql.
--   anon          : sin acceso (las tablas no tienen políticas para anon y
--                   no puede ejecutar funciones).
--   authenticated : el personal que inicia sesión en el panel; acceso total
--                   a las tablas (políticas RLS) y a las funciones.
--   service_role  : el chatbot (servidor); no pasa por RLS.
-- =====================================================================

-- Funciones: nadie las ejecuta salvo el personal autenticado y el servidor.
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated, service_role;

-- Lo mismo para las funciones que se creen más adelante.
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema public grant  execute on functions to authenticated, service_role;

-- Tablas y vista: el rol anónimo no tiene privilegios.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
