# Mis tareas

Lista de tareas sencilla y accesible, hecha con HTML, CSS y JavaScript (sin frameworks ni servidor).
Funciona en celular y computadora, y guarda todo en el navegador de cada persona.

## Qué hace

- **Bienvenida:** pregunta cómo llamar a la persona (o se puede omitir).
- **Tareas:** agregar (con Enter o el botón +), fecha límite opcional, completar, editar, eliminar con "Deshacer" y limpiar las hechas.
- **Filtros:** Todas, Pendientes y Hechas, con contador.
- **Primera vez:** lista vacía con pista e ideas rápidas.
- **Accesibilidad:** tema claro, oscuro o del sistema; tres tamaños de texto; audio descriptivo con velocidad de voz; alto contraste; reducir movimiento.
- **Analítica:** eventos listos para PostHog (ver abajo).

## Archivos

| Archivo      | Para qué sirve                                   |
|--------------|--------------------------------------------------|
| `index.html` | La estructura de las pantallas                   |
| `styles.css` | Colores (paleta Calma), tipografía y diseño responsive |
| `app.js`     | La lógica: tareas, ajustes, voz y eventos        |

## Probarla en tu computadora

Abre `index.html` con doble clic. No necesita instalar nada.

## Publicarla con GitHub Pages

1. En tu repositorio (`To-do-list_Tarea`), toca **Add file → Upload files** y sube `index.html`, `styles.css`, `app.js` y este `README.md`. Deben quedar en la raíz del repositorio, no dentro de una carpeta.
2. Toca **Commit changes**.
3. Ve a **Settings → Pages**. En *Source* elige **Deploy from a branch**, rama **main** y carpeta **/ (root)**. Guarda.
4. Espera uno o dos minutos y recarga la página. Arriba aparecerá tu link, con esta forma:
   `https://TU-USUARIO.github.io/To-do-list_Tarea/`

Ese es el link que compartes en la encuesta.

## Conectar PostHog

1. Entra a PostHog y abre **Project settings**. Copia el **Web snippet** (empieza con `<script>` y termina con `posthog.init(...)</script>`).
2. Abre `index.html` y pégalo donde dice `POSTHOG: pega aquí el snippet`, dentro del `<head>`.
3. Sube otra vez `index.html` a GitHub. Abre tu link, usa la app y revisa en PostHog la sección **Activity**: deberían aparecer los eventos en uno o dos minutos.

### Eventos que manda la app

Por privacidad, **nunca** se envía el texto de las tareas ni el nombre.

| Evento | Cuándo pasa | Datos extra |
|---|---|---|
| `app_abierta` | Al abrir la app | `dispositivo` (celular/computadora), `tareas_guardadas` |
| `bienvenida_completada` | Al terminar la bienvenida | `dio_nombre` |
| `tarea_agregada` | Al agregar una tarea | `origen` (escrita/idea), `con_fecha`, `primera_tarea`, `total_tareas` |
| `tarea_completada` / `tarea_reabierta` | Al marcar o desmarcar | `con_fecha` |
| `edicion_iniciada` / `tarea_editada` | Al editar | — |
| `tarea_eliminada` / `eliminacion_deshecha` | Al borrar o deshacer | `estaba_hecha` |
| `filtro_cambiado` | Al usar un filtro | `filtro` |
| `hechas_limpiadas` | Al limpiar hechas | `cantidad` |
| `panel_abierto` | Al abrir accesibilidad o cuenta | `panel` |
| `ajuste_cambiado` | Tema, texto, audio, contraste, etc. | `ajuste`, `valor` |
| `pantalla_descrita` | Al usar "Describir esta pantalla" | — |

Ideas para analizar la prueba de usabilidad:
- **Embudo:** `app_abierta` → `bienvenida_completada` → `tarea_agregada` → `tarea_completada`. Muestra dónde se atora la gente.
- **Ideas rápidas:** cuántas primeras tareas tienen `origen = idea`. Así sabes si la pista de la lista vacía ayuda.
- **Accesibilidad:** cuántas personas abren el panel y qué ajustes cambian.
- **Grabaciones de sesión (Session replay):** si las activas en PostHog, podrás ver cómo usaron la app. Avisa a los participantes que no escriban datos personales en sus tareas.

## Notas

- Los datos viven en el navegador (`localStorage`): cada persona ve solo sus tareas, y si cambia de navegador o borra los datos, empieza de cero.
- El audio descriptivo usa la voz del propio navegador (Web Speech API). Funciona mejor en Chrome, Edge y Safari.
