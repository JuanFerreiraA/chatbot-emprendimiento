# Bot de Telegram: recuperación inteligente de citas (etapa 3)

Asistente que conversa con los clientes por Telegram: entrega los recordatorios y
ofertas que genera la base de datos, entiende las respuestas escritas con Gemini y
aplica todo con las funciones de la base de datos (las reglas RN siguen mandando).
Las reglas de conversación están en Drive: `07_chatbot_telegram / Reglas de conversación del bot`.

## 1. Claves: archivo `bot\.env`

Crea en esta carpeta un archivo llamado exactamente `.env` (Bloc de notas →
Guardar como → tipo «Todos los archivos»). Usa `plantilla_env.txt` como base.
Estos son los nombres exactos que lee el código:

| Variable | Obligatoria | Qué va |
|---|---|---|
| `SUPABASE_URL` | Sí | `https://wnsylarsxwmbekbfztul.supabase.co` (no es secreta) |
| `SUPABASE_SECRET_KEY` | Sí | Clave secreta de Supabase, empieza por `sb_secret_` |
| `TELEGRAM_BOT_TOKEN` | Sí | Token que entrega @BotFather (números, dos puntos y letras) |
| `GEMINI_API_KEY` | No | Clave de Google AI Studio. Sin ella el bot solo entiende 1, 2, sí y no, y pasa lo demás al personal |
| `GEMINI_MODELO` | No | Predeterminado `gemini-3.6-flash`; cámbialo si AI Studio muestra otro nombre |
| `GEMINI_MODELOS_RESERVA` | No | Modelos que se usan solos si el principal está saturado o tarda más de 12 s. Predeterminado `gemini-3.1-flash-lite,gemini-3.5-flash-lite`. `pnpm probar-gemini` mide cuál responde más rápido |

Ejemplo de cómo debe verse (con tus valores, sin comillas ni espacios):

```
SUPABASE_URL=https://wnsylarsxwmbekbfztul.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
TELEGRAM_BOT_TOKEN=123456789:AA...
GEMINI_API_KEY=...
```

Ya no se usan `CODIGO_DEMO` ni `MODO` (desde el 17/11/2026). Si quedaron en el archivo, el bot los ignora.

`.env` está en `.gitignore`: nunca se sube al repositorio. Compruébalo con
`git check-ignore -v bot/.env` desde la carpeta del proyecto.
La guía para conseguir cada clave está en Drive: `07_chatbot_telegram / Guía para conseguir las claves del bot de Telegram`.

## 2. Instalar y ejecutar

En PowerShell:

```
cd C:\WorkSpace\chatbot_emprendimiento\bot
pnpm install
pnpm start
```

`pnpm install` respeta la regla de 24 horas (`pnpm-workspace.yaml`) y no ejecuta
scripts de instalación. Al arrancar, el bot muestra: la conexión a la base de
datos, el nombre del bot en Telegram y el intérprete (Gemini o respaldo).
Si falta o está mal una clave, dice cuál, sin mostrar su valor. Para detenerlo: `Ctrl+C`.

El computador debe quedar encendido y el bot corriendo durante la demostración.

## 3. Cómo se usa

Cualquier persona puede escribirle al bot y el asistente responde de una vez, sin
códigos: consulta de horarios, preguntas, etc. Solo cuando hace falta saber quién es
(agendar, cancelar, lista de espera, pasar a una persona del equipo) pide el celular.
Con el celular, el bot busca al cliente; si no existe, le pregunta su nombre y lo
registra (no usa datos de Telegram, así funcionará igual en WhatsApp). Desde ahí ese
chat queda vinculado y le llegan sus recordatorios y ofertas.

El bot entiende con Gemini y, si Gemini no responde, con palabras clave
(`src/cerebro/entender.js`): saludos, gracias, servicios, precios, horario,
dirección (la que se escribe en Configuración del panel; si está vacía, la pasa al equipo), sus citas, aviso de que llega tarde, agendar,
cambiar, cancelar y lista de espera. Si el cliente no da un día fijo («cuando
tengan», «lo más pronto», «la próxima semana»), le muestra los primeros horarios
libres. Los precios salen de la tabla de servicios que se edita en el panel.

Para la demostración, cada persona del equipo escribe al bot el número de un
cliente de la demo y queda vinculada a ese cliente (un número solo puede estar en
un chat; el último que lo escribe se queda con él):

| Cliente | Número |
|---|---|
| Valentina Ríos | 3000000001 |
| Camila Torres | 3000000002 |
| Sofía Gómez | 3000000003 |
| Andrea Martínez | 3000000004 |
| Laura Pérez | 3000000005 |
| Daniela Rojas | 3000000006 |
| Juliana Castro | 3000000007 |
| Natalia Herrera | 3000000008 |
| Paula Vargas | 3000000009 |
| Isabela Moreno | 3000000010 |

Un cliente ya vinculado que menciona otro número (por ejemplo, el de un familiar)
no cambia de identidad; para cambiar de número se usa `/salir` y luego se escribe el nuevo.

Guion sugerido (con la demo recién reiniciada desde el panel, Ctrl+Alt+D → Reiniciar demo):

| Paso | Quién | Qué pasa |
|---|---|---|
| 1 | Valentina | Al vincularse recibe el recordatorio de su limpieza facial de las 4:00 p. m.; responde «no puedo ir» o «2» |
| 2 | Camila | Recibe la oferta del horario liberado; responde «no, gracias» |
| 3 | Andrea | Recibe la oferta y no responde; en el panel: +16 min |
| 4 | Laura | Recibe la oferta (interés previo); responde «sí, la quiero»: cita recuperada |
| 5 | Andrea | Responde tarde «1»: el sistema le dice que ya no está disponible |
| 6 | Cualquiera | «¿Tienen algo el viernes en la tarde para manicure?», elegir un número y confirmar |

En el panel, la página Mensajes muestra cada conversación, si el cliente está
vinculado a Telegram, si cada mensaje fue entregado, el aviso «Requiere personal»
con el botón «Marcar como atendida» y un cuadro para escribirle al cliente.

## 4. Probar las frases comunes

`herramientas/frases.js` tiene unas 235 frases típicas de los clientes (con jerga,
sin tildes y con errores de ortografía), cada una con lo que el bot debe entender.
Para probarlas todas con Gemini real:

```
pnpm probar-frases
```

Tarda unos 10 a 15 minutos (el nivel gratuito de Gemini admite pocas consultas por
minuto) y al final deja el resumen en `bot\resultado_frases.txt`, sin claves. Ese
archivo es el que se le pasa a Claude para corregir lo que falle. Opciones:

| Opción | Para qué |
|---|---|
| `pnpm probar-frases -- --grupo citas` | Solo los grupos cuyo nombre contiene «citas» |
| `pnpm probar-frases -- --sin-gemini` | Solo palabras clave, como si Gemini no respondiera (segundos) |
| `pnpm probar-frases -- --pausa 5000` | Más espera entre frases si Gemini responde «sin cuota» |

Para agregar una frase, se copia una línea del grupo que corresponda en
`frases.js` y se cambian el texto y lo esperado (las instrucciones están al inicio
del archivo). No toca la base de datos ni Telegram.

## 5. Estructura

```
src/index.js              arranque, cola por chat y ciclos de entrega y motor
src/config.js             lectura y validación de bot\.env
src/registro.js           consola sin claves y con teléfonos enmascarados
src/canal/telegram.js     conector de Telegram (grammy, long polling)
src/cerebro/cerebro.js    reglas de conversación (RC) y flujos
src/cerebro/textos.js     textos que ven los clientes
src/cerebro/fechas.js     fechas en America/Bogota, formato de 12 horas
src/cerebro/entender.js   atajos, palabras clave, teléfono, nombre, día, franja y hora
src/interprete/gemini.js  intérprete con Gemini (solo devuelve una intención en JSON)
src/interprete/esquema.js intenciones permitidas y validación
src/interprete/respaldo.js lectura de respuestas cortas sin LLM
src/datos/repositorio.js  consultas y funciones de la base de datos
src/motor/motor.js        motor cada minuto y entrega de mensajes salientes
herramientas/revisar_claves.js  revisión automática de claves (pnpm revisar-claves)
herramientas/probar_gemini.js   qué modelo de Gemini responde más rápido (pnpm probar-gemini)
herramientas/frases.js          banco de frases comunes y lo que se espera entender
herramientas/clasificar.js      decide qué entendió el bot de una frase (mismo orden que el cerebro)
herramientas/probar_frases.js   prueba el banco con Gemini real (pnpm probar-frases)
```

## 6. Antes de hacer commit

```
pnpm revisar-claves
```

Debe decir «sin hallazgos». Si encuentra algo, no hagas commit.

## 7. Límites conocidos

- El cliente se identifica escribiendo su celular y el bot no comprueba que el
  número sea suyo: quien conozca un número puede vincularse como ese cliente. En la
  demo los datos son ficticios; para uso real con clientes hay que añadir una
  verificación (por ejemplo, compartir el contacto desde Telegram).
- Cualquier persona que encuentre el bot puede escribirle, y cada mensaje de texto
  libre usa la cuota de Gemini.
- Gemini gratuito puede usar los mensajes para mejorar sus modelos: solo datos
  ficticios en la prueba (ver «Decisión de tecnologías y seguridad»).
- Los mensajes del sistema se entregan si tienen menos de 12 horas; los de clientes
  sin Telegram quedan pendientes en el panel.
