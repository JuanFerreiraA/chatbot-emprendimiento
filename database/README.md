# Base de datos

Montada en Supabase, proyecto `wnsylarsxwmbekbfztul` (PostgreSQL 17), el 16/11/2026.
Las migraciones aplicadas fueron: `01_schema`, `02_logica`, `03_permisos`,
`04_avanzar_reloj_con_where`, `05_datos_demo`,
`06_reiniciar_demo_igual_al_archivo` y, en la etapa 3 (17/11/2026), `07_chatbot_telegram`
y `08_descanso_negocio`.

Para montarla de nuevo en otro proyecto, ejecutar en este orden (SQL Editor):

1. `schema.sql`: tablas, restricciones y validaciones de las reglas de negocio.
2. `logica.sql`: reacciones automáticas y funciones que usan el panel y el chatbot.
3. `permisos.sql`: acceso por rol (anon sin acceso, authenticated = personal, service_role = chatbot).
4. `datos_demo.sql`: crea `reiniciar_demo()` y carga la demostración.
5. `migracion_07.sql`: soporte del bot de Telegram (vínculos, horarios disponibles, exclusión y derivación).
6. `migracion_08.sql`: descanso del negocio (por ejemplo, almuerzo de 12:00 a 14:00). Reemplaza
   `reiniciar_demo()` de `datos_demo.sql`, `horarios_disponibles` de la 07 y otras tres funciones.

Después, `verificacion_supabase.sql` debe devolver 18 filas con `ok = true` y
`verificacion_07.sql` y `verificacion_08.sql`, 10 filas cada una con `ok = true`.

## Funciones principales

| Función | Para qué sirve |
|---|---|
| `cancelar_cita(cita_id, origen)` | Cancela una cita; si hay tiempo, inicia la recuperación (RN-04, RN-14) |
| `confirmar_cita(cita_id)` | El cliente confirma su cita (RN-07) |
| `enviar_recordatorios()` | Genera los recordatorios que ya corresponde enviar (RN-06, RN-23) |
| `candidatos(recuperacion_id)` | Lista ordenada de candidatos y descartados con motivo y regla |
| `procesar_recuperaciones()` | Vence inscripciones y ofertas sin respuesta, y envía la siguiente oferta (llamar cada minuto) |
| `aceptar_oferta(oferta_id)` / `rechazar_oferta(oferta_id)` | Respuesta del cliente a una oferta (RN-26 a RN-28) |
| `cambiar_estado_recuperacion(id, 'iniciar' \| 'pausar' \| 'reanudar' \| 'detener')` | Control manual del personal (RN-16) |
| `inscribir_lista_espera(cliente, servicio, franja, dias, origen)` | Inscribe o actualiza la franja si ya estaba inscrito (RN-09, RN-11) |
| `retirar_de_lista_espera(cliente, servicio)` | El cliente pide salir de la lista (RN-13) |
| `vencer_inscripciones()` | Cierra las inscripciones vencidas (RN-12); `procesar_recuperaciones` ya la llama |
| `horarios_disponibles(servicio, fecha, franja)` | Horarios libres de un servicio en un día y franja; sin cruces y sin tocar horarios en recuperación (RN-01, RN-02) |
| `en_horario_atencion(inicio, fin)` | Dice si un espacio cabe en el horario actual: día, apertura, cierre y descanso (RN-01) |
| `excluir_cliente(cliente)` | El cliente pide no recibir más mensajes (RN-31) |
| `derivar_conversacion(cliente, motivo)` / `atender_conversacion(cliente)` | Pasar la conversación al personal y marcarla como atendida (RN-29, RN-30) |
| `avanzar_reloj(minutos)` | Solo demostración: adelanta el reloj simulado |
| `reiniciar_demo()` | Solo demostración: borra todo y vuelve al punto de partida; conserva el horario configurado (días, apertura, cierre y descanso) |

El reloj simulado se configura en `configuracion.reloj_simulado`; con `null` el sistema usa la hora real.

## Pruebas

- `pruebas_reglas.sql`: sobre una base que solo tenga `schema.sql`.
- `pruebas_logica.sql`: después de schema, logica, permisos y datos_demo; recorre la demostración y los casos límite.
- `verificacion_supabase.sql`: en Supabase; prueba el recorrido con el rol del panel y los permisos.
- `verificacion_07.sql`: después de la anterior; prueba horarios disponibles, vínculos con Telegram (sobreviven a `reiniciar_demo`), permisos, exclusión y derivación.
- `verificacion_08.sql`: después de la anterior; prueba el descanso (horarios, citas rechazadas, descansos inválidos, recuperación y `reiniciar_demo`). Al final deja el negocio sin descanso.

## Descanso del negocio (migración 08)

Se configura en el panel, página Configuración: inicio y fin del descanso (los dos vacíos = sin descanso).
Con descanso, la base de datos no ofrece ni acepta citas que se crucen con él, vengan del panel, del bot
o de una recuperación. Si se cancela una cita que quedó dentro del descanso (agendada antes de configurarlo),
no se busca reemplazo. Las citas que ya existían dentro del descanso no se mueven: el personal las revisa.
Los mensajes siguen el horario de contacto (RN-23), que es aparte.

La tabla `vinculos_telegram` no tiene llave foránea a `clientes` a propósito: así `reiniciar_demo()` no borra los vínculos con Telegram.

La guía para conectar el panel está en Drive: Emprendimiento / 05_guia_conexion_panel.
Los archivos de configuración del panel están en `../config`.
