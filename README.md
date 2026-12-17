Recuperación Inteligente de Citas — Chatbot Telegram + Gemini + Panel Web
Proyecto desarrollado para la asignatura de Emprendimiento (Fundación Universitaria de San Gil — UNISANGIL) enfocado en la automatización de negocios de servicios y belleza mediante un asistente conversacional y un panel administrativo.

El sistema detecta cancelaciones y espacios libres en la agenda, contacta automáticamente por Telegram a los clientes en lista de espera o con interés previo usando Google Gemini, y sincroniza toda la operación en Supabase (PostgreSQL) respetando las reglas de negocio (RN).

Arquitectura del proyecto
bot/ — Bot de Telegram (Node.js + grammy) con intérprete Gemini y respaldo por palabras clave.

config/ — Configuración compartida del panel (panel.env y cliente de Supabase).

database/ — Esquema PostgreSQL en Supabase, lógica RN, permisos, migraciones (07–10) y pruebas.

panel/ — Panel de control web para el personal (React + Vite + Tailwind CSS).

Componentes principales
Bot de Telegram (bot/): Atiende clientes por Telegram, consulta servicios, precios, horarios y dirección del centro; agenda, cambia o cancela citas; y vincula el chat con el celular del cliente. Usa Google Gemini (gemini-3.6-flash por defecto, con modelos de reserva automáticos) y respaldo por palabras clave si la API no responde.

Panel de Control (panel/): Incluye Agenda del día, Recuperaciones, Mensajes en vivo (con aviso «Requiere personal»), Lista de espera, Indicadores, Registro de actividad, Configuración y modo demostración oculto (Ctrl + Alt + D).

Base de Datos (database/): PostgreSQL 17 en Supabase con schema.sql, logica.sql, permisos.sql, datos_demo.sql y migraciones 07 a 10 con scripts de verificación.

Requisitos
Node.js 20.19 o superior

pnpm

Proyecto en Supabase

Token de @BotFather (Telegram)

API Key de Google AI Studio (Gemini) — opcional

Instalación y ejecución local
Clonar el repositorio: git clone [https://github.com/JuanFerreiraA/chatbot-emprendimiento.git](https://github.com/JuanFerreiraA/chatbot-emprendimiento.git) y entrar a chatbot-emprendimiento.

Base de datos (database/): Ejecutar en el SQL Editor de Supabase en orden: schema.sql, logica.sql, permisos.sql, datos_demo.sql, migracion_07.sql, migracion_08.sql, migracion_09.sql y migracion_10.sql.

Bot (bot/): Crear bot/.env usando bot/plantilla_env.txt como base (con SUPABASE_URL, SUPABASE_SECRET_KEY, TELEGRAM_BOT_TOKEN y GEMINI_API_KEY). Luego ejecutar en bot/: pnpm install y pnpm start.

Panel (panel/): Verificar credenciales públicas en panel/.env.local o config/panel.env (nunca usar service_role en el panel). Luego ejecutar en panel/: pnpm install y pnpm dev. Abrir http://localhost:5173.

Autores
Juan David Ferreira Ariza (@JuanFerreiraA)

Duvan Yesid Sánchez