/* =========================================================
   Mis tareas · lógica de la app
   Todo se guarda en el navegador (localStorage):
   no hace falta servidor ni base de datos.
   ========================================================= */

// ---------- 1. Datos guardados ----------
const CLAVES = {
  tareas: 'mt_tareas',
  nombre: 'mt_nombre',
  bienvenida: 'mt_bienvenida_vista',
  ajustes: 'mt_ajustes'
};

const AJUSTES_INICIALES = {
  tema: 'sistema',      // claro | oscuro | sistema
  texto: 'normal',      // normal | grande | muy-grande
  audio: false,
  velocidad: 'normal',  // lenta | normal | rapida
  contraste: false,
  movimiento: false
};

function leer(clave, porDefecto) {
  try {
    const valor = localStorage.getItem(clave);
    return valor === null ? porDefecto : JSON.parse(valor);
  } catch (e) {
    return porDefecto;
  }
}

function guardar(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) {}
}

let tareas = leer(CLAVES.tareas, []);
let nombre = leer(CLAVES.nombre, '');
let ajustes = Object.assign({}, AJUSTES_INICIALES, leer(CLAVES.ajustes, {}));

let filtro = 'todas';
let editandoId = null;
let ultimaBorrada = null;   // { tarea, posicion } para "Deshacer"
let temporizadorToast = null;

// ---------- 2. PostHog (analítica) ----------
// Si pegaste el snippet de PostHog en index.html, esto manda eventos.
// Si no, simplemente no hace nada. Nunca mandamos el texto de las tareas.
function registrar(evento, datos) {
  if (window.posthog && typeof window.posthog.capture === 'function') {
    window.posthog.capture(evento, datos || {});
  }
}

// ---------- 3. Atajos al HTML ----------
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const pantallaBienvenida = $('#pantalla-bienvenida');
const pantallaApp = $('#pantalla-app');
const campoTarea = $('#nueva-tarea');
const campoFecha = $('#fecha-tarea');
const filaFecha = $('#fila-fecha');
const btnFecha = $('#btn-fecha');
const lista = $('#lista');

const ICONOS = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  editar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  eliminar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/></svg>'
};

// ---------- 4. Fechas ----------
function fechaISO(fecha) {
  const a = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

function textoFecha(iso) {
  if (!iso) return '';
  const hoy = new Date();
  const manana = new Date();
  manana.setDate(hoy.getDate() + 1);
  if (iso === fechaISO(hoy)) return 'Hoy';
  if (iso === fechaISO(manana)) return 'Mañana';
  return new Date(iso + 'T00:00:00')
    .toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })
    .replace('.', '');
}

function estaVencida(tarea) {
  return Boolean(tarea.fecha) && !tarea.hecha && tarea.fecha < fechaISO(new Date());
}

// ---------- 5. Voz y avisos (accesibilidad) ----------
const hayVoz = 'speechSynthesis' in window;
const VELOCIDADES = { lenta: 0.8, normal: 1, rapida: 1.3 };

function hablar(texto) {
  if (!ajustes.audio || !hayVoz || !texto) return;
  window.speechSynthesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = 'es-MX';
  frase.rate = VELOCIDADES[ajustes.velocidad] || 1;
  const voces = window.speechSynthesis.getVoices();
  const vozEsp = voces.find(v => v.lang === 'es-MX') || voces.find(v => v.lang.startsWith('es'));
  if (vozEsp) frase.voice = vozEsp;
  window.speechSynthesis.speak(frase);
}

// Anuncia un mensaje al lector de pantalla y, si está activo, en voz alta
function anunciar(mensaje) {
  const aviso = $('#aviso');
  aviso.textContent = '';
  setTimeout(() => { aviso.textContent = mensaje; }, 50);
  hablar(mensaje);
}

// Con audio activo, lee el elemento que recibe el foco (al tabular o tocar)
document.addEventListener('focusin', (evento) => {
  if (!ajustes.audio) return;
  const el = evento.target;
  let texto = el.getAttribute('aria-label') || '';
  if (!texto && el.id) {
    const etiqueta = document.querySelector(`label[for="${el.id}"]`);
    if (etiqueta) texto = etiqueta.textContent;
  }
  if (!texto) texto = el.placeholder || el.textContent || '';
  if (el.getAttribute('role') === 'switch') {
    texto += el.getAttribute('aria-checked') === 'true' ? ', activado' : ', desactivado';
  } else if (el.getAttribute('aria-pressed') === 'true') {
    texto += ', seleccionado';
  }
  hablar(texto.replace(/\s+/g, ' ').trim());
});

function describirPantalla() {
  const pendientes = tareas.filter(t => !t.hecha);
  const hechas = tareas.length - pendientes.length;
  let texto;
  if (!pantallaBienvenida.hidden) {
    texto = 'Pantalla de bienvenida. Escribe cómo te gustaría que te llame y toca Continuar, o elige Prefiero no decirlo.';
  } else if (tareas.length === 0) {
    texto = `${saludoTexto()}. Estás en Mis tareas. Tu lista está vacía. Escribe una tarea en el campo de arriba y presiona Enter.`;
  } else {
    texto = `${saludoTexto()}. Estás en Mis tareas. Tienes ${pendientes.length} ${pendientes.length === 1 ? 'tarea pendiente' : 'tareas pendientes'} y ${hechas} ${hechas === 1 ? 'hecha' : 'hechas'}.`;
    if (pendientes.length) {
      texto += ' Pendientes: ' + pendientes.slice(0, 5).map(t => t.texto).join(', ') + '.';
    }
  }
  if (!ajustes.audio) {
    // Si el audio está apagado, lo leemos de todas formas por esta vez
    ajustes.audio = true;
    hablar(texto);
    ajustes.audio = false;
  } else {
    hablar(texto);
  }
  registrar('pantalla_descrita');
}

// ---------- 6. Ajustes (tema, texto, contraste, movimiento) ----------
const consultaOscuro = window.matchMedia('(prefers-color-scheme: dark)');

function aplicarAjustes() {
  const raiz = document.documentElement;
  const tema = ajustes.tema === 'sistema' ? (consultaOscuro.matches ? 'oscuro' : 'claro') : ajustes.tema;
  raiz.dataset.tema = tema;
  raiz.dataset.texto = ajustes.texto;
  raiz.classList.toggle('alto-contraste', ajustes.contraste);
  raiz.classList.toggle('sin-movimiento', ajustes.movimiento);
  document.querySelector('meta[name="theme-color"]').content = tema === 'oscuro' ? '#0F1424' : '#3B5BDB';

  // Botones de opción (tema, texto, velocidad)
  $$('[data-ajuste]').forEach(boton => {
    const activo = ajustes[boton.dataset.ajuste] === boton.dataset.valor;
    boton.setAttribute('aria-pressed', String(activo));
  });
  // Interruptores
  $$('[data-interruptor]').forEach(boton => {
    boton.setAttribute('aria-checked', String(Boolean(ajustes[boton.dataset.interruptor])));
  });
  $('#sin-voz').hidden = hayVoz;
}

consultaOscuro.addEventListener('change', () => {
  if (ajustes.tema === 'sistema') aplicarAjustes();
});

$$('[data-ajuste]').forEach(boton => {
  boton.addEventListener('click', () => {
    const clave = boton.dataset.ajuste;
    ajustes[clave] = boton.dataset.valor;
    guardar(CLAVES.ajustes, ajustes);
    aplicarAjustes();
    anunciar(`${boton.getAttribute('aria-label') || boton.textContent.trim()} seleccionado`);
    registrar('ajuste_cambiado', { ajuste: clave, valor: boton.dataset.valor });
  });
});

$$('[data-interruptor]').forEach(boton => {
  boton.addEventListener('click', () => {
    const clave = boton.dataset.interruptor;
    ajustes[clave] = !ajustes[clave];
    guardar(CLAVES.ajustes, ajustes);
    aplicarAjustes();
    const titulo = boton.querySelector('.interruptor-titulo').textContent;
    if (clave === 'audio' && !ajustes.audio && hayVoz) window.speechSynthesis.cancel();
    anunciar(`${titulo} ${ajustes[clave] ? 'activado' : 'desactivado'}`);
    registrar('ajuste_cambiado', { ajuste: clave, valor: ajustes[clave] });
  });
});

$('#btn-describir').addEventListener('click', describirPantalla);

$('#btn-restablecer').addEventListener('click', () => {
  ajustes = Object.assign({}, AJUSTES_INICIALES);
  guardar(CLAVES.ajustes, ajustes);
  aplicarAjustes();
  anunciar('Ajustes restablecidos');
  registrar('ajustes_restablecidos');
});

// ---------- 7. Paneles (dialog) ----------
$$('[data-abrir]').forEach(boton => {
  boton.addEventListener('click', () => {
    const panel = document.getElementById(boton.dataset.abrir);
    if (panel.id === 'panel-cuenta') $('#cambiar-nombre').value = nombre;
    panel.showModal();
    registrar('panel_abierto', { panel: panel.id });
  });
});

$$('dialog').forEach(panel => {
  panel.querySelector('[data-cerrar]').addEventListener('click', () => panel.close());
  // Cerrar al tocar fuera del panel
  panel.addEventListener('click', (evento) => {
    if (evento.target !== panel) return;
    const r = panel.getBoundingClientRect();
    const fuera = evento.clientX < r.left || evento.clientX > r.right ||
                  evento.clientY < r.top || evento.clientY > r.bottom;
    if (fuera) panel.close();
  });
});

// ---------- 8. Bienvenida ----------
function saludoTexto() {
  return nombre ? `Hola, ${nombre}` : 'Hola';
}

function mostrarPantalla() {
  const yaVista = leer(CLAVES.bienvenida, false);
  pantallaBienvenida.hidden = yaVista;
  pantallaApp.hidden = !yaVista;
  if (yaVista) render();
}

function terminarBienvenida(nuevoNombre) {
  nombre = nuevoNombre.trim();
  guardar(CLAVES.nombre, nombre);
  guardar(CLAVES.bienvenida, true);
  registrar('bienvenida_completada', { dio_nombre: Boolean(nombre) });
  mostrarPantalla();
  campoTarea.focus();
  anunciar(`${saludoTexto()}. Ya puedes agregar tu primera tarea.`);
}

$('#form-nombre').addEventListener('submit', (evento) => {
  evento.preventDefault();
  terminarBienvenida($('#campo-nombre').value);
});

$('#btn-sin-nombre').addEventListener('click', () => terminarBienvenida(''));

// ---------- 9. Cuenta ----------
$('#form-cambiar-nombre').addEventListener('submit', (evento) => {
  evento.preventDefault();
  nombre = $('#cambiar-nombre').value.trim();
  guardar(CLAVES.nombre, nombre);
  $('#panel-cuenta').close();
  render();
  anunciar('Nombre guardado');
  registrar('nombre_cambiado', { dio_nombre: Boolean(nombre) });
});

$('#btn-borrar-todo').addEventListener('click', () => {
  if (!confirm('¿Seguro que quieres borrar tus tareas, tu nombre y tus ajustes?')) return;
  registrar('datos_borrados', { total_tareas: tareas.length });
  Object.values(CLAVES).forEach(clave => localStorage.removeItem(clave));
  location.reload();
});

// ---------- 10. Tareas: agregar ----------
function crearId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function agregarTarea(texto, fecha, origen) {
  const limpio = texto.trim();
  if (!limpio) {
    $('#error-tarea').hidden = false;
    campoTarea.focus();
    anunciar('Escribe algo antes de agregar.');
    return;
  }
  const eraLaPrimera = tareas.length === 0;
  tareas.unshift({ id: crearId(), texto: limpio, fecha: fecha || '', hecha: false });
  guardar(CLAVES.tareas, tareas);
  if (filtro === 'hechas') filtro = 'todas';
  render();
  anunciar(`Tarea agregada: ${limpio}`);
  registrar('tarea_agregada', {
    origen: origen,                // "escrita" o "idea"
    con_fecha: Boolean(fecha),
    primera_tarea: eraLaPrimera,
    total_tareas: tareas.length
  });
}

$('#form-tarea').addEventListener('submit', (evento) => {
  evento.preventDefault();
  agregarTarea(campoTarea.value, campoFecha.value, 'escrita');
  if (campoTarea.value.trim()) {
    campoTarea.value = '';
    campoFecha.value = '';
    filaFecha.hidden = true;
    btnFecha.setAttribute('aria-expanded', 'false');
  }
  campoTarea.focus();
});

campoTarea.addEventListener('input', () => { $('#error-tarea').hidden = true; });

btnFecha.addEventListener('click', () => {
  const abrir = filaFecha.hidden;
  filaFecha.hidden = !abrir;
  btnFecha.setAttribute('aria-expanded', String(abrir));
  if (abrir) campoFecha.focus();
});

$$('[data-idea]').forEach(boton => {
  boton.addEventListener('click', () => {
    agregarTarea(boton.dataset.idea, '', 'idea');
    campoTarea.focus();
  });
});

// ---------- 11. Tareas: completar, editar, eliminar ----------
function buscar(id) {
  return tareas.find(t => t.id === id);
}

function alternarHecha(id) {
  const tarea = buscar(id);
  tarea.hecha = !tarea.hecha;
  guardar(CLAVES.tareas, tareas);
  render();
  const boton = lista.querySelector(`[data-id="${id}"] .check`);
  if (boton) boton.focus();
  anunciar(tarea.hecha ? `Hecha: ${tarea.texto}` : `Pendiente otra vez: ${tarea.texto}`);
  registrar(tarea.hecha ? 'tarea_completada' : 'tarea_reabierta', { con_fecha: Boolean(tarea.fecha) });
}

function empezarEdicion(id) {
  editandoId = id;
  render();
  const campo = lista.querySelector('.campo-editar');
  if (campo) { campo.focus(); campo.select(); }
  registrar('edicion_iniciada');
}

function guardarEdicion(id, nuevoTexto) {
  const limpio = nuevoTexto.trim();
  if (!limpio) { cancelarEdicion(); return; }
  buscar(id).texto = limpio;
  editandoId = null;
  guardar(CLAVES.tareas, tareas);
  render();
  enfocarFila(id, '.btn-editar');
  anunciar('Cambios guardados');
  registrar('tarea_editada');
}

function cancelarEdicion() {
  const id = editandoId;
  editandoId = null;
  render();
  enfocarFila(id, '.btn-editar');
}

function eliminarTarea(id) {
  const posicion = tareas.findIndex(t => t.id === id);
  ultimaBorrada = { tarea: tareas[posicion], posicion: posicion };
  tareas.splice(posicion, 1);
  guardar(CLAVES.tareas, tareas);
  render();
  mostrarToast('Tarea eliminada');
  campoTarea.focus();
  anunciar('Tarea eliminada. Puedes deshacerlo con el botón Deshacer.');
  registrar('tarea_eliminada', { estaba_hecha: ultimaBorrada.tarea.hecha });
}

function deshacer() {
  if (!ultimaBorrada) return;
  tareas.splice(ultimaBorrada.posicion, 0, ultimaBorrada.tarea);
  guardar(CLAVES.tareas, tareas);
  const id = ultimaBorrada.tarea.id;
  ultimaBorrada = null;
  ocultarToast();
  render();
  enfocarFila(id, '.check');
  anunciar('Tarea recuperada');
  registrar('eliminacion_deshecha');
}

function enfocarFila(id, selector) {
  const el = lista.querySelector(`[data-id="${id}"] ${selector}`);
  if (el) el.focus();
}

// ---------- 12. Toast ----------
function mostrarToast(texto) {
  $('#toast-texto').textContent = texto;
  $('#toast').hidden = false;
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(ocultarToast, 6000);
}

function ocultarToast() {
  $('#toast').hidden = true;
  clearTimeout(temporizadorToast);
}

$('#btn-deshacer').addEventListener('click', deshacer);

// ---------- 13. Filtros y limpiar ----------
$$('[data-filtro]').forEach(boton => {
  boton.addEventListener('click', () => {
    filtro = boton.dataset.filtro;
    render();
    anunciar(`Mostrando: ${boton.textContent.replace(/\s+/g, ' ').trim()}`);
    registrar('filtro_cambiado', { filtro: filtro });
  });
});

$('#btn-limpiar').addEventListener('click', () => {
  const hechas = tareas.filter(t => t.hecha).length;
  if (!hechas) { anunciar('No hay tareas hechas para limpiar.'); return; }
  tareas = tareas.filter(t => !t.hecha);
  guardar(CLAVES.tareas, tareas);
  render();
  anunciar(`${hechas} ${hechas === 1 ? 'tarea eliminada' : 'tareas eliminadas'}`);
  registrar('hechas_limpiadas', { cantidad: hechas });
});

// ---------- 14. Dibujar la lista ----------
function crearBoton(clase, etiqueta, contenido) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = clase;
  boton.setAttribute('aria-label', etiqueta);
  boton.innerHTML = contenido;   // solo íconos fijos, nunca texto del usuario
  return boton;
}

function crearFila(tarea) {
  const li = document.createElement('li');
  li.className = 'fila' + (tarea.hecha ? ' hecha' : '');
  li.dataset.id = tarea.id;

  const check = crearBoton('check',
    tarea.hecha ? `Marcar como pendiente: ${tarea.texto}` : `Completar: ${tarea.texto}`,
    `<span class="check-circulo">${tarea.hecha ? ICONOS.check : ''}</span>`);
  check.addEventListener('click', () => alternarHecha(tarea.id));
  li.appendChild(check);

  // Modo edición
  if (tarea.id === editandoId) {
    li.classList.add('editando');
    const campo = document.createElement('input');
    campo.className = 'campo campo-editar';
    campo.value = tarea.texto;
    campo.maxLength = 120;
    campo.setAttribute('aria-label', 'Editar tarea');
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') guardarEdicion(tarea.id, campo.value);
      if (e.key === 'Escape') cancelarEdicion();
    });
    const btnGuardar = document.createElement('button');
    btnGuardar.type = 'button';
    btnGuardar.className = 'btn btn-primario btn-guardar';
    btnGuardar.textContent = 'Guardar';
    btnGuardar.addEventListener('click', () => guardarEdicion(tarea.id, campo.value));
    const btnCancelar = document.createElement('button');
    btnCancelar.type = 'button';
    btnCancelar.className = 'btn btn-cancelar';
    btnCancelar.textContent = 'Cancelar';
    btnCancelar.addEventListener('click', cancelarEdicion);
    li.append(campo, btnGuardar, btnCancelar);
    return li;
  }

  const texto = document.createElement('span');
  texto.className = 'fila-texto';
  texto.textContent = tarea.texto;   // textContent: seguro contra código inyectado
  li.appendChild(texto);

  if (tarea.fecha) {
    const fecha = document.createElement('span');
    const vencida = estaVencida(tarea);
    fecha.className = 'fila-fecha-texto' + (vencida ? ' vencida' : '');
    fecha.textContent = (vencida ? 'Vencida · ' : '') + textoFecha(tarea.fecha);
    li.appendChild(fecha);
  }

  const editar = crearBoton('btn-icono btn-editar', `Editar: ${tarea.texto}`, ICONOS.editar);
  editar.addEventListener('click', () => empezarEdicion(tarea.id));
  const eliminar = crearBoton('btn-icono eliminar', `Eliminar: ${tarea.texto}`, ICONOS.eliminar);
  eliminar.addEventListener('click', () => eliminarTarea(tarea.id));
  li.append(editar, eliminar);
  return li;
}

function render() {
  // Saludo con fecha de hoy
  const hoy = new Date().toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  $('#saludo').textContent = `${saludoTexto()} · ${hoy}`;

  const pendientes = tareas.filter(t => !t.hecha).length;
  const hechas = tareas.length - pendientes;
  const hayTareas = tareas.length > 0;

  // Contadores de filtros
  $('[data-cuenta="todas"]').textContent = tareas.length;
  $('[data-cuenta="pendientes"]').textContent = pendientes;
  $('[data-cuenta="hechas"]').textContent = hechas;
  $$('[data-filtro]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filtro === filtro)));

  // Mostrar u ocultar bloques
  $('#vacio').hidden = hayTareas;
  $('#pista').hidden = hayTareas;
  $('#filtros').hidden = !hayTareas;
  $('#pie').hidden = !hayTareas;
  $('#texto-pendientes').textContent = `${pendientes} ${pendientes === 1 ? 'tarea pendiente' : 'tareas pendientes'}`;

  // Lista filtrada
  const visibles = tareas.filter(t =>
    filtro === 'todas' ? true : filtro === 'pendientes' ? !t.hecha : t.hecha);
  lista.replaceChildren(...visibles.map(crearFila));
  $('#sin-resultados').hidden = !hayTareas || visibles.length > 0;
}

// ---------- 15. Arranque ----------
aplicarAjustes();
mostrarPantalla();
registrar('app_abierta', {
  dispositivo: window.matchMedia('(min-width: 768px)').matches ? 'computadora' : 'celular',
  tareas_guardadas: tareas.length
});
if (hayVoz) window.speechSynthesis.getVoices(); // precarga voces en algunos navegadores
