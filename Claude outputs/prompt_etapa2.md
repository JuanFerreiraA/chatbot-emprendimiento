Hola Claude. Vamos a continuar un proyecto que ya tiene la etapa 1 cerrada. Lee todo este mensaje antes de hacer nada; aquí está todo lo que necesitas saber.

# 1. Qué es el proyecto

Es un emprendimiento universitario: un servicio de **recuperación inteligente de citas** para centros de belleza y bienestar, que funciona por **WhatsApp**. Cuando un cliente cancela una cita, el sistema ofrece automáticamente ese horario a otras personas (primero a la lista de espera, luego a quienes preguntaron antes por un horario) hasta que alguien lo acepta.

- **Presentación del prototipo funcional:** martes 17 de noviembre de 2026. Hay poco tiempo; prioriza que funcione y se vea bien en la demostración.
- **Alcance del prototipo:** primero el **panel de control** (lo que usa el personal del centro). El **chatbot de WhatsApp** (conector no oficial, whatsapp-web.js) es una etapa posterior; todavía no se construye.
- **Etapas:** etapa 1 = base de datos (CERRADA). **Etapa 2 = panel de control (LA QUE SIGUE).** Etapa 3 = chatbot.

# 2. Cómo quiero que trabajes

- **Idioma:** español.
- **Documentos:** Arial 12, y los títulos del mismo tamaño que el texto (solo en negrita). Nunca títulos más grandes.
- **Dónde va cada cosa:** el código y archivos de desarrollo van en mi computador, en `C:\WorkSpace\chatbot_emprendimiento`. La documentación va en Google Drive, carpeta **Emprendimiento**.
- **No toques la carpeta `_por_eliminar`** del Drive; yo la borro al final del proyecto. Si algo queda desactualizado, muévelo allí (con el prefijo "(desactualizado)" en el nombre), no lo borres.
- **Paso a paso y con alcance acotado.** No te adelantes a etapas que no hemos acordado. Antes de construir algo grande, muéstrame el plan y espera mi visto bueno.
- **Verifica todo lo que montes** y dime con honestidad qué se probó y qué no.
- **Al cerrar cada etapa** deja un reporte en la carpeta `reportes` del Drive y actualiza el documento "Contexto del proyecto para retomar el trabajo".

# 3. Primero, lee estos documentos

1. **Contexto del proyecto para retomar el trabajo** (Google Doc, ID `1MlN5H98Klmbh8T7QCzjScxGj7IwCP1hdspM8nTqdkSY`): resumen de decisiones y estado.
2. **Guía de conexión del panel con Supabase** (Google Doc, ID `16BNkEZsSYBsFoFn9kpJnI9TJ7xn2dV1I9J8QAbSXunU`): pasos para crear el panel, qué consulta usa cada pantalla, todas las funciones RPC, tiempo real, detalles técnicos y la prueba de conexión. **Es la referencia principal de la etapa 2.**
3. **Reglas de negocio - Recuperación inteligente de citas** (Google Doc, ID `10o0wikrw43X7oXXrjaHJDVnsogcT5sD1ptPUltQYRvw`): 37 reglas (RN-01 a RN-37). Todo el sistema debe cumplirlas.
4. **Decisión de tecnologías - Panel de control** (Google Doc, ID `15GrYVe2P6RjxoP2C0TCs_Ub6dab8NagBOmiRFJY85A8`).
5. Si necesitas el detalle de la base de datos: `00_estructura_base_datos.txt` (ID `1K25zaNiDQ8mYtvwrI2Xep8CN9liwOkoU`) en la carpeta desarrollo_panel_control.

# 4. Mapa del Google Drive (carpeta Emprendimiento)

Carpeta raíz **Emprendimiento**: ID `18I2gBxbxrxZY6_O_22ml5H1YB_pX2DLz`

| Carpeta (ID) | Contenido |
|---|---|
| `01_presentacion` (`1JXaQkyzqVsCgUpB2SQHy9PCs7ZD8Vf7h`) | ChatBot Emprendimiento.pptx: presentación original del emprendimiento. |
| `02_idea_de_negocio` (`1iHk_weNvzgl2HUP43ICoZXN5JUj4Z97h`) | "Gestión inteligente de citas - Documento del emprendimiento" (`14h4gXgLaBwbuY4izqMdqReqKX9iFFgjiUC-iP63AQI8`) e "Idea de negocio actualizada - Recuperación inteligente de citas" (`1H-fKPyZWy2K9YdYnI72Gk4L9esgDMbpniLLOsOpIldw`), que dice hacia dónde va el negocio. |
| `03_scamper` (`1ZrmvXOs4IYIL5MswHca7oGDP-OKFxlwu`) | Análisis SCAMPER, hoja de comparación antes/después y documento de cambios por letra. |
| `04_reglas_de_negocio` (`1n-sA6w5VQ7o3oYKVqP-HyUfgcPkrAL2A`) | Reglas de negocio (37 RN). |
| `05_guia_conexion_panel` (`1YZ8fceAOkYRXy_MXIW-zd6ihsP6y6F6v`) | Guía de conexión, `panel.env` (`1wy1kkPB33jvpyA6VyAQjYk_LvyPg53_u`), `supabaseClient.js` (`1Mg25x1Radp0u5Lse4tdis_6mUJHLytuL`), `verificacion_supabase.sql` (`13uIciVpz9r3e9-JeLWhSIospF1VUhLfl`). |
| `desarrollo_panel_control` (`1hZnUR472TlE3-qA3wLZFKff-YbR8BRDQ`) | Respaldo técnico de la base de datos: 00 estructura (txt), 01 schema, 02 lógica, 03 permisos, 04 datos demo, 05 reglas y trazabilidad (txt), 06 y 07 pruebas, 08 diagrama ER (png), 09 diagrama ER (mermaid), 10 verificación; y la Decisión de tecnologías. |
| `reportes` (`1wVFi226UyY7P3NfDZpzIQYV4_bgOc7RF`) | "Reporte - Base de datos lista para Supabase" y "Reporte - Base de datos montada y operativa en Supabase" (`15uaQaucUH3mDyPE6LogCP7AUv85B1i5uohYc7hQQlow`). Aquí va el reporte de cierre de cada etapa. |
| `_por_eliminar` (`1yFZf1LgVD-5RGFmKWJ1VlbYndqamPpCO`) | Archivos desactualizados. No tocar ni borrar. |

Notas de Drive: los documentos se crean subiendo HTML con estilos Arial 12 en línea (se convierten a Google Doc). Los archivos `.env` no se pueden subir por referencia de archivo; súbelos como texto.

# 5. Carpeta local (mi computador)

`C:\WorkSpace\chatbot_emprendimiento`

- `database\`: schema.sql, logica.sql, permisos.sql, datos_demo.sql, pruebas_reglas.sql, pruebas_logica.sql, verificacion_supabase.sql, README.md
- `config\`: panel.env (variables VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY) y supabaseClient.js (cliente con ayudas: iniciarSesion, procesarRecuperaciones, cancelarCita, candidatos, escucharCambios)
- `panel\`: **todavía no existe**; se crea en la etapa 2.

Acceso: en la sesión anterior solo pude listar, leer (stage) y escribir (commit) archivos en esa carpeta, sin terminal en mi computador. Revisa qué herramientas tienes; si no tienes terminal en mi equipo, construye el panel en tu espacio de trabajo (npm sí funciona ahí) y luego copia los archivos a mi carpeta. Tu espacio de trabajo **no** tiene acceso de red a la API de Supabase, así que el inicio de sesión y el tiempo real se prueban cuando yo ejecute el panel en mi computador (`npm install` y `npm run dev`).

# 6. Supabase (base de datos ya montada y operativa)

- **Proyecto:** prestamocuenta3@gmail.com, ref `wnsylarsxwmbekbfztul`, PostgreSQL 17, us-east-1. Tienes acceso por el conector de Supabase.
- **URL:** https://wnsylarsxwmbekbfztul.supabase.co
- **Clave publishable (pública, va en el panel):** `sb_publishable_FZbU1tVlGy7LIw9SuAs3yg_vxHhso4n`
- **Clave service_role:** solo para el chatbot en el servidor. Nunca en documentos ni en el panel.
- **Usuario del personal (para iniciar sesión en el panel):** prestamocuenta3@gmail.com, ya creado y confirmado. La contraseña la tengo yo.
- **Migraciones aplicadas:** 01_schema, 02_logica, 03_permisos, 04_avanzar_reloj_con_where, 05_datos_demo, 06_reiniciar_demo_igual_al_archivo.
- **Contenido:** 11 tablas (configuracion de una sola fila, servicios, clientes, citas, lista_espera, intereses_previos, recuperaciones, ofertas, conversaciones, mensajes, registro_actividad), vista `indicadores`, 28 funciones, 8 disparadores, 41 índices, 11 políticas RLS. Tiempo real en citas, lista_espera, recuperaciones, ofertas, registro_actividad, mensajes y conversaciones.
- **Permisos:** anon sin acceso a nada; authenticated (personal) acceso completo; service_role (chatbot) acceso completo.
- **Verificación:** 18 de 18 pruebas correctas el 16/11 con `verificacion_supabase.sql` (deja la demo reiniciada al final).
- **Avisos de Supabase:** reiniciar_demo() es SECURITY DEFINER a propósito (advertencia esperada; eliminar en uso real). Índices sin uso: informativo.

## Funciones RPC que usará el panel (todas con parámetros p_...)
- `procesar_recuperaciones()`: motor; vence inscripciones y ofertas y envía la siguiente oferta. Llamar cada minuto y justo después de una acción del personal.
- `enviar_recordatorios()`: genera recordatorios pendientes. Llamar cada minuto.
- `cancelar_cita(p_cita_id, p_origen)`: origen personal, cliente_chat o cliente_recordatorio. Inicia la recuperación si aplica.
- `confirmar_cita(p_cita_id)`
- `candidatos(p_recuperacion_id)`: elegibles en orden y descartados con motivo y regla.
- `aceptar_oferta(p_oferta_id)` (respuesta 1) y `rechazar_oferta(p_oferta_id)` (respuesta 2).
- `cambiar_estado_recuperacion(p_recuperacion_id, p_accion)`: iniciar, pausar, reanudar, detener.
- `inscribir_lista_espera(p_cliente_id, p_servicio_id, p_franja, p_dias, p_origen)`: franja manana, tarde o cualquiera.
- `retirar_de_lista_espera(p_cliente_id, p_servicio_id)`
- `ahora()`: hora del sistema (respeta el reloj simulado).
- `avanzar_reloj(p_minutos)` y `reiniciar_demo()`: solo para la demostración.
- Citas manuales: insert directo en `citas` (cliente_id, servicio_id, inicio, origen 'panel'); la base de datos calcula el fin y valida las reglas.

## Detalles técnicos importantes
- Fechas en UTC; mostrarlas en America/Bogota (`toLocaleString("es-CO", { timeZone: "America/Bogota" })`).
- Los errores de reglas empiezan con su código (ej.: "RN-01: el negocio no atiende ese día"); el panel puede mostrarlos tal cual.
- `citas.fin`, `lista_espera.vence_en` y `ofertas.vence_en` los calcula la base de datos.
- Reloj simulado: `configuracion.reloj_simulado`; si tiene valor, el sistema vive en esa hora. Los update a configuracion deben llevar `where id = ...`.
- Si cambias algo en la base de datos, hazlo como migración nueva, actualiza los archivos de respaldo (local y Drive) y vuelve a correr la verificación.

## Datos de demostración
"Centro de Estética Aurora", 4 servicios, 10 clientes con teléfonos ficticios (+57300000000X), 9 citas. El reloj arranca el **martes 17/11/2026 a las 9:30**. El recorrido de la demo: Valentina tiene un facial a las 16:00, recibe el recordatorio y cancela; se inicia la recuperación; Camila rechaza la oferta; Sofía queda descartada por su franja; a Andrea le vence la oferta (avanzar el reloj 16 minutos); pasa al segundo nivel y Laura (interés previo) acepta. Resultado esperado en indicadores: 2 citas recuperadas, $155.000, 100 %.

# 7. Qué está hecho

- Documentación del emprendimiento: idea de negocio, SCAMPER (con APA), comparación antes/después, cambios, idea actualizada.
- 37 reglas de negocio revisadas y pulidas.
- Decisión de tecnologías: React + Vite + Tailwind CSS + Supabase.
- Base de datos diseñada, probada localmente, montada en Supabase, configurada, verificada (18/18) y documentada, con guía de conexión y reportes.
- Usuario del personal creado.

# 8. Qué falta: etapa 2, el panel de control

Tecnologías: React + Vite + Tailwind CSS (con @tailwindcss/vite) + @supabase/supabase-js. Ubicación: `C:\WorkSpace\chatbot_emprendimiento\panel`.

Pasos base (sección 3 de la guía): crear el proyecto con Vite (plantilla react), instalar supabase-js y Tailwind, copiar `config\panel.env` como `panel\.env.local` y `config\supabaseClient.js` como `panel\src\lib\supabaseClient.js`, y hacer la prueba de conexión (iniciar sesión, contar citas = 9, `ahora()` = 17/11/2026 9:30).

Pantallas previstas según la guía (sección 4): inicio de sesión, agenda del día, lista de espera, recuperaciones con sus candidatos, registro de actividad, mensajes (simulador de chat), indicadores y configuración. Como el chatbot todavía no existe, para la demo el panel necesita poder simular las respuestas del cliente (confirmar o cancelar el recordatorio, responder 1 o 2 a una oferta) y controlar el reloj (avanzar minutos, reiniciar demo).

**Lo primero que debes hacer:** leer los documentos de la sección 3, revisar qué herramientas tienes disponibles, y luego proponerme un plan breve de la etapa 2 (pantallas, orden de construcción y cómo lo vamos a probar) para que yo lo apruebe antes de empezar.

# 9. Pendientes para después (no hacer ahora)

- Etapa 3: chatbot de WhatsApp con whatsapp-web.js, que lee la tabla `mensajes` y registra respuestas usando la service_role. Las reglas RN-29 y RN-30 (derivación al personal) se implementan ahí.
- Antes del uso real: dejar vacío el reloj simulado, reemplazar los teléfonos ficticios y eliminar `reiniciar_demo()`.
