# Panel de control · Recuperación inteligente de citas

Panel web del personal del centro (React + Vite + Tailwind CSS + Supabase).
Se conecta a la base de datos de Supabase del proyecto `wnsylarsxwmbekbfztul`.

## Cómo ejecutarlo

Requisito: Node.js 20.19 o superior (`node -v`).

El proyecto usa pnpm (trae `pnpm-lock.yaml`):

```
cd C:\WorkSpace\chatbot_emprendimiento\panel
pnpm install
pnpm dev
```

Abrir http://localhost:5173 e iniciar sesión con el usuario del personal
(prestamocuenta3@gmail.com y su contraseña).

La URL de Supabase y la clave publishable (pública) se leen de `panel\.env.local`.
Si ese archivo no existe, el panel usa automáticamente `..\config\panel.env`
(mismo contenido), así que no hace falta copiarlo. La clave service_role nunca
va en el panel.

Para generar la versión de producción: `pnpm build` (queda en `dist`).

Ninguna dependencia necesita scripts de instalación, así que pnpm no pide aprobar
nada (`pnpm approve-builds` no hace falta).

## Pantallas

| Pantalla | Qué hace |
|---|---|
| Agenda del día | Citas del día con su estado; confirmar, cancelar y agendar citas nuevas. Los horarios cancelados muestran su recuperación. |
| Recuperaciones | Cada horario liberado: ofertas enviadas con su plazo, candidatos en orden, descartados con motivo y regla, y controles para pausar, reanudar, detener o iniciar la búsqueda. |
| Mensajes | Simulador de chat: muestra los mensajes que el chatbot entregará por WhatsApp y permite simular las respuestas del cliente (1 o 2). |
| Lista de espera | Inscripciones activas por servicio, inscribir y retirar clientes; intereses previos (segundo nivel). |
| Indicadores | Citas recuperadas, ingreso recuperado, tasa de recuperación y demás indicadores de las reglas RN-33 a RN-37. |
| Registro de actividad | Cada decisión del sistema con su motivo y la regla que la justifica. |
| Configuración | Valores configurables del negocio y prueba de conexión. |

El encabezado muestra la fecha y hora del sistema. Los controles de la
demostración (adelantar el reloj +1, +5 o +16 minutos, ejecutar el motor y
reiniciar la demo) están ocultos: se abren con el enlace «Modo demostración»
del pie del menú lateral o con **Ctrl + Alt + D**, y se cierran con Esc.
El motor (`procesar_recuperaciones` y `enviar_recordatorios`) corre solo cada minuto
y justo después de cada acción del personal.

## Recorrido de la demostración

Empieza con la demo reiniciada: martes 17/11/2026, 9:30.

1. **Agenda:** al abrir el panel, el motor envía el recordatorio a Valentina (facial de las 16:00).
2. **Mensajes, Valentina:** «Responde 2 · Cancelar». La cita se cancela y empieza la recuperación.
   El motor envía la primera oferta a Camila (lista de espera).
3. **Recuperaciones:** se ven los candidatos en orden (Camila, Andrea, Laura) y los descartados
   con su regla (Sofía, fuera de su franja, RN-17).
4. **Mensajes, Camila:** «Responde 2 · Rechazar». La oferta pasa a Andrea.
5. **Controles de la demostración** (Ctrl + Alt + D): «+16 min», y Esc para cerrarlos. La oferta de Andrea vence (RN-22) y el sistema pasa al segundo
   nivel: oferta a Laura (interés previo, RN-19).
6. (Opcional) **Mensajes, Andrea:** «Responde 1 tarde». El sistema le avisa que el horario ya no
   está disponible (RN-27).
7. **Mensajes, Laura:** «Responde 1 · Aceptar». La cita se recupera automáticamente (RN-26).
8. **Indicadores:** 2 citas recuperadas, $155.000 y 100 %.
9. **Controles de la demostración → Reiniciar demo** para dejar todo listo otra vez.

## Estructura

```
src/
  lib/supabaseClient.js   cliente de Supabase (copia de config/supabaseClient.js)
  lib/datos.js            llamadas a funciones y consultas con errores traducidos
  lib/formato.js          fechas en America/Bogota, pesos, etiquetas de estados, errores RN
  lib/ruta.js             navegación (#agenda, #recuperaciones/3, #mensajes/5)
  estado/Sistema.jsx      hora del sistema, motor cada minuto, tiempo real y avisos
  componentes/            estructura, encabezado (BarraDemo), controles de la demo (PanelDemo), avisos y componentes visuales
  paginas/                una página por pantalla
```
