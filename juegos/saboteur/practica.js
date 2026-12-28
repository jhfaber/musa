// Practica la mina (specs 053, 067, 068, 070 y 072): la pantalla del minijuego. Pinta el estado y manda los toques a la lógica pura
// (logica/mina.js); no decide reglas. El visor de reglas lo carga al abrir la pestaña "Practica".
import {
  nuevaPartida, mazoDePiezas, girar, espaciosValidos, ponerCamino, pasar, usarMapa, usarDerrumbe,
  COLUMNAS, FILA_MIN, FILA_MAX, INICIO, PIEZAS, cambiarPieza, enanosDe, clave, quienGana,
  extremosAbiertos, ponerPeaje, turnoRival
} from './logica/mina.js';
import { IMAGEN, negrita, nombreCarta, queHace, dibujo, cargarEstilos } from './practica-dibujo.js';
import { crearRivales } from './practica-rivales.js';

// Qué agrega cada pieza (spec 070): se muestran las de las piezas prendidas
const AYUDA_PIEZA = {
  especiales: '🪜 **Escaleras** (conectan con el inicio aunque estén lejos), **puente** y **curva doble** (dos caminos que no se tocan).',
  equipos: '🔵🟢 **Puertas** azules y verdes: cada una solo deja pasar a su color. Los buscadores son azules o verdes.',
  disfraces: '🎭 **Postal** en la fila del medio: si la conectas con el inicio, cambias tu enano en secreto por el apartado.',
  fiesta: '🎉 **Postal** una fila más abajo: si la conectas, se reparten de nuevo todos los enanos.',
  peaje: '🚧 Tienes **1 oro**. Puedes poner un **enano del peaje** en un **espacio vacío** al final de un camino (descartas 1 y no robas); para construir ahí, el camino **reemplaza** al enano pagando 1 oro. El **rival de práctica** pone **1 enano** como máximo. *Es solo para practicar el peaje: en la mesa los demás también construyen y sabotean.*'
};
const NOMBRE_ENANO = { buscador: '⛏️ Buscador', saboteador: '🕵️ Saboteador', azul: '🔵 Buscador azul', verde: '🟢 Buscador verde' };
const OBJETIVO = { buscador: 'quieres llegar al oro', saboteador: 'quieres que no se llegue al oro', azul: 'quieres que tu equipo llegue al oro (sin puertas verdes)', verde: 'quieres que tu equipo llegue al oro (sin puertas azules)' };
// Musa (comun/guardar.js) es global del script clásico: no cuelga de window
const musa = () => (typeof Musa === 'undefined' ? null : Musa);

export function montar(contenedor, { base, reglas }) {
  cargarEstilos(base);
  // Spec 072: "🧍 Solo" (la mina para ti) o "👥 Con rivales" (la mesa con enanos de la máquina)
  // Spec 080: siempre empieza con rivales (y en ⚔️ Equipos); pasar a Solo no se recuerda
  let modo = reglas ? 'rivales' : 'solo';
  const rivales = reglas ? crearRivales({ base, reglas, alCambiar: () => pintar() }) : null;
  // Spec 080: Con rivales / Solo como un interruptor de dos partes
  const chipsModo = () => rivales ? `<div class="mesa-segmento" role="group" aria-label="Cómo practicar">${[['rivales', '👥 Con rivales'], ['solo', '🧍 Solo']]
    .map(([v, t]) => `<button class="${modo === v ? 'mesa-segmento--activo' : ''}" data-modo="${v}" aria-pressed="${modo === v}">${t}</button>`).join('')}</div>` : '';
  let piezas = [];          // piezas prendidas (spec 070); sin ninguna es el juego base
  let avisoPiezas = '';
  let equipo = 'azul';      // tu equipo cuando hay Equipos y no hay postal
  let conecto = 'tuyo';     // quién puso la última carta (panel final)
  const nueva = () => nuevaPartida(Math.random, mazoDePiezas(piezas), piezas);
  let estado = nueva();
  let elegida = null;       // índice de la carta elegida en la mano
  let girada = false;
  let poniendoEnano = false;   // peaje: elegiste "Poner enano" y falta tocar el extremo

  const hayEquipos = () => piezas.includes('equipos');
  const hayPostal = () => piezas.includes('disfraces') || piezas.includes('fiesta');
  const cartaElegida = () => {
    if (elegida === null) return null;
    const c = estado.mano[elegida];
    return girada ? girar(c) : c;
  };

  function casilla(k) {
    if (k === INICIO) return `<span class="mina-carta"><img src="${base}cartas/camino-escalera.webp" alt="Carta de inicio"></span>`;
    const meta = estado.metas[k];
    if (meta) {
      if (meta.abierta) return `<span class="mina-carta mina-meta--abierta"><img src="${base}cartas/${meta.oro ? 'meta-oro' : 'meta-roca-negra'}.webp" alt="${meta.oro ? 'Oro' : 'Roca'}"></span>`;
      return `<button class="mina-carta mina-meta" data-casilla="${k}" aria-label="Meta boca abajo">${meta.vista ? (meta.oro ? '🥇' : '🪨') : '?'}</button>`;
    }
    const enano = estado.peaje?.enanos.find(e => e.casilla === k);
    if (enano) return `<button class="mina-carta mina-enano mina-enano--${enano.dueno}" data-casilla="${k}" aria-label="Enano del peaje (${enano.dueno === 'tu' ? 'tuyo' : 'del rival'})"><img src="${base}cartas/peaje-enano-${enano.id}.webp" alt=""></button>`;
    const carta = estado.tablero[k];
    if (carta?.forma === 'postal') return `<span class="mina-carta mina-postal" style="background-image:url('${base}cartas/postal-${carta.postal}.webp');background-position:${carta.mitad ? 'right' : 'left'} center" aria-label="Postal"></span>`;
    if (carta) return `<button class="mina-carta mina-puesta" data-casilla="${k}" aria-label="${nombreCarta(carta)} puesto">${dibujo(carta)}</button>`;
    return `<button class="mina-hueco" data-casilla="${k}" aria-label="Espacio vacío"></button>`;
  }

  function panelFinal() {
    if (!estado.fin) return '';
    const quien = { tuyo: equipo, otro: equipo === 'azul' ? 'verde' : 'azul', neutral: 'neutral' }[conecto];
    const r = quienGana(estado, quien);
    const opciones = hayEquipos() && !hayPostal() && estado.fin === 'oro' ? `
      <p class="mina-pregunta">¿Quién puso la última carta?</p>
      <div class="chips mina-chips">${[['tuyo', `Tu equipo (${equipo})`], ['otro', 'El otro equipo'], ['neutral', 'Alguien sin equipo']]
        .map(([v, t]) => `<button class="chip${conecto === v ? ' chip--activo' : ''}" data-conecto="${v}">${t}</button>`).join('')}</div>` : '';
    const tabla = hayEquipos() ? `<p class="mina-nota">Fichas por enano según cuántos ganan: 1 → 5 · 2 → 4 · 3 → 3 · 4 → 2 · 5 o más → 1.</p>` : '';
    return `
      <div class="mina-fin">
        <p>${estado.fin === 'oro' ? `🏆 <b>¡Llegaste al oro!</b> Usaste ${estado.jugadas} cartas.` : '😵 Se acabaron las cartas sin llegar al oro.'}</p>
        <div class="mina-gana">
          <h4>¿Quién gana?</h4>
          ${opciones}
          ${r.motivo.map(m => `<p>${negrita(m)}</p>`).join('')}
          ${tabla}
        </div>
        <button class="boton" data-accion="otra">Otra mina</button>
      </div>`;
  }

  function pintarRivales() {
    const { tablero, arriba, abajo, mina, compacto, juego, resto } = rivales.partes();
    contenedor.innerHTML = grande ? `
      <section class="regla mina mina--grande mesa">
        <div class="mesa-top">
          <button class="mesa-icono" data-accion="piezas" aria-expanded="${mostrarPiezas}" aria-label="Ajustes de la mesa">⚙</button>
          <div class="mesa-stats">${rivales.resumen()}</div>
          <button class="mesa-icono" data-accion="salir" aria-label="Salir de pantalla completa">✕</button>
        </div>
        ${mostrarPiezas ? `<div class="mina-panel-piezas">${chipsModo()}${rivales.ajustesHtml()}<button class="boton" data-accion="piezas">Listo</button></div>` : ''}
        <div class="mina-cuerpo mesa-grande">
          <div class="mesa-zona-compacto">${compacto}</div>
          <div class="mina-izq">${mina}</div>
          <div class="mesa-zona-juego">${juego}</div>
          <div class="mesa-zona-resto">${resto}</div>
        </div>
      </section>` : `
      <section class="regla mina mesa">
        <div class="mesa-top">
          ${chipsModo()}
          <button class="mesa-icono" data-accion="piezas" aria-expanded="${mostrarPiezas}" aria-label="Ajustes de la mesa">⚙</button>
          <button class="mesa-icono" data-accion="grande" aria-label="Pantalla completa">⛶</button>
        </div>
        <div class="mesa-stats">${rivales.resumen()}</div>
        ${mostrarPiezas ? `<div class="mina-panel-piezas">${rivales.ajustesHtml()}<button class="boton" data-accion="piezas">Listo</button></div>` : ''}
        ${arriba}
        ${tablero}
        ${abajo}
      </section>`;
  }

  function pintar() {
    if (modo === 'rivales') { pintarRivales(); return; }
    const carta = cartaElegida();
    const validos = new Set(poniendoEnano ? extremosAbiertos(estado) : carta?.tipo === 'camino' ? espaciosValidos(estado, carta) : []);
    const filas = [];
    for (let f = FILA_MIN; f <= FILA_MAX; f++) for (let c = 0; c < COLUMNAS; c++) filas.push(clave(c, f));
    const tipo = carta?.tipo;
    const ayuda = estado.fin ? ''
      : poniendoEnano ? 'Toca un extremo <b>verde</b> para poner el enano del peaje.'
      : tipo === 'camino' ? 'Toca un espacio <b>verde</b> para poner el camino. ¿No encaja? Gírala.'
      : tipo === 'mapa' ? 'Toca una <b>meta</b> boca abajo para mirarla en secreto.'
      : tipo === 'derrumbe' ? 'Toca un <b>camino puesto</b> para quitarlo.'
      : 'Elige una carta de tu mano.';
    const oro = estado.peaje ? ` · 🪙 Tú: <b>${estado.peaje.oro.tu}</b> · Rival: <b>${estado.peaje.oro.rival}</b>` : '';
    const enanoTuyo = estado.enanos ? `<p class="mina-tu-enano">Tu enano: <b>${NOMBRE_ENANO[estado.enanos.tuyo]}</b> — ${OBJETIVO[estado.enanos.tuyo]}</p>` : '';
    const resumen = `${['Juego base', ...piezas.map(p => PIEZAS[p].nombre)].join(' + ')}: <b>${mazoDePiezas(piezas).length}</b> cartas` +
      (hayPostal() ? `; enanos: ${[...new Set(enanosDe(piezas))].map(e => NOMBRE_ENANO[e].split(' ').slice(1).join(' ')).join(', ')}` : '');
    const libres = estado.peaje ? estado.peaje.enanos.filter(e => !e.usado && !e.casilla).length : 0;
    const panelPiezas = `
        <p class="mina-etiqueta">Piezas en juego (prende las que quieras):</p>
        <div class="chips mina-chips mina-modos" role="group" aria-label="Piezas">${Object.entries(PIEZAS).map(([id, m]) =>
          `<button class="chip${piezas.includes(id) ? ' chip--activo' : ''}" data-pieza="${id}" aria-pressed="${piezas.includes(id)}">${piezas.includes(id) ? '✓ ' : ''}${m.icono} ${m.nombre}</button>`).join('')}</div>
        ${piezas.length ? '<div class="chips mina-chips"><button class="chip" data-atajo="base">⛏️ Solo juego base</button></div>' : ''}
        ${avisoPiezas ? `<p class="mina-aviso-piezas">${avisoPiezas}</p>` : ''}
        ${piezas.length ? `<div class="mina-modo-ayuda">${piezas.map(p => `<p>${negrita(AYUDA_PIEZA[p])}</p>`).join('')}</div>` : '<p class="mina-modo-ayuda">Arma un túnel desde el inicio hasta el oro.</p>'}`;
    const equipoHtml = hayEquipos() && !hayPostal() ? `<div class="chips mina-chips" role="group" aria-label="Tu equipo"><span class="mina-etiqueta">Tu equipo:</span>${['azul', 'verde'].map(e =>
          `<button class="chip${e === equipo ? ' chip--activo' : ''}" data-equipo="${e}">${e === 'azul' ? '🔵 Azul' : '🟢 Verde'}</button>`).join('')}</div>` : '';
    const tablero = `<div class="mina-tablero" style="--columnas:${COLUMNAS}">
          ${filas.map(k => `<div class="mina-celda${validos.has(k) ? ' mina-celda--valida' : ''}${tipo === 'mapa' && estado.metas[k] && !estado.metas[k].abierta ? ' mina-celda--valida' : ''}">${casilla(k)}</div>`).join('')}
        </div>`;
    const juego = `
        <p class="mina-aviso" aria-live="polite">${estado.aviso ? `<b>${negrita(estado.aviso)}</b> ` : ''}${ayuda}</p>
        ${carta && !estado.fin ? `<p class="mina-quehace">${negrita(queHace(carta))}</p>` : ''}
        ${estado.fin ? panelFinal() : `
          <div class="mina-mano mesa-abanico-mano" style="--n:${estado.mano.length}">
            ${estado.mano.map((c, i) => { const d = i - (estado.mano.length - 1) / 2; return `<button class="mina-mano-carta${i === elegida ? ' mina-mano-carta--elegida' : ''}" data-mano="${i}" aria-label="${nombreCarta(c)}"
              style="--giro:${(d * 4).toFixed(1)}deg;--baja:${(d * d * 1.6).toFixed(1)}px">
              ${c.tipo === 'camino' ? dibujo(i === elegida && girada ? girar(c) : c) : `<img src="${base}${IMAGEN[c.tipo]}" alt="">`}
            </button>`; }).join('')}
          </div>
          <div class="mesa-acciones">
            <button class="mesa-btn" data-accion="girar" ${tipo === 'camino' ? '' : 'disabled'}><span class="mesa-btn-ico" aria-hidden="true">↻</span>Girar</button>
            <button class="mesa-btn" data-accion="descartar" ${elegida === null ? 'disabled' : ''}><span class="mesa-btn-ico" aria-hidden="true">🗑️</span>Descartar</button>
            ${estado.peaje ? `<button class="mesa-btn" data-accion="enano" ${elegida === null || !libres ? 'disabled' : ''}><span class="mesa-btn-ico" aria-hidden="true">🚧</span>Poner enano (${libres})</button>` : ''}
          </div>
          <button class="mesa-nueva" data-accion="otra">🔄 Otra mina</button>`}`;
    const cuenta = `<p class="mina-cuenta">🃏 Mazo: <b>${estado.mazo.length}</b> · Jugadas: <b>${estado.jugadas}</b>${oro}</p>`;
    // Spec 071: en pantalla completa, la mina a un lado (o arriba) y el resto al otro; las piezas, en "⚙ Piezas"
    contenedor.innerHTML = grande ? `
      <section class="regla mina mina--grande">
        <div class="mesa-top">
          <button class="mesa-icono" data-accion="piezas" aria-expanded="${mostrarPiezas}" aria-label="Piezas">⚙</button>
          <span class="mina-resumen">${resumen}</span>
          <button class="mesa-icono" data-accion="salir" aria-label="Salir de pantalla completa">✕</button>
        </div>
        ${mostrarPiezas ? `<div class="mina-panel-piezas">${chipsModo()}${panelPiezas}<button class="boton" data-accion="piezas">Listo</button></div>` : ''}
        <div class="mina-cuerpo">
          <div class="mina-izq">${tablero}</div>
          <div class="mina-der">${enanoTuyo}${equipoHtml}${cuenta}${juego}</div>
        </div>
      </section>` : `
      <section class="regla mina">
        <div class="mesa-top">${chipsModo()}<button class="mesa-icono" data-accion="grande" aria-label="Pantalla completa">⛶</button></div>
        ${panelPiezas}
        <p class="mina-resumen">${resumen}</p>
        ${equipoHtml}
        ${enanoTuyo}
        ${cuenta}
        ${tablero}
        ${juego}
      </section>`;
  }

  // --- Pantalla completa (spec 071): la del navegador si se puede; si no, una vista que cubre la página ---
  let grande = false, cubre = false, mostrarPiezas = false;
  const entrar = () => {
    grande = true; mostrarPiezas = false;
    const pedir = contenedor.requestFullscreen ?? contenedor.webkitRequestFullscreen;
    const usarCubierta = () => { cubre = true; contenedor.classList.add('mina-cubre'); document.body.classList.add('mina-sin-scroll'); history.pushState({ minaGrande: true }, ''); pintar(); };
    if (pedir && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled)) {
      try { Promise.resolve(pedir.call(contenedor)).catch(() => {}); } catch { /* sin permiso */ }
      // Si el navegador no la activó (algunos visores y celulares la ignoran), se usa la vista que cubre la página
      setTimeout(() => { if (grande && !cubre && !(document.fullscreenElement || document.webkitFullscreenElement)) usarCubierta(); }, 400);
    } else usarCubierta();
    pintar();
  };
  const salir = (desdeHistorial = false) => {
    if (!grande) return;
    grande = false; mostrarPiezas = false;
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
    if (cubre) {
      cubre = false; contenedor.classList.remove('mina-cubre'); document.body.classList.remove('mina-sin-scroll');
      if (!desdeHistorial && history.state?.minaGrande) history.back();
    }
    pintar();
  };
  const alCambiarPantalla = () => { if (grande && !cubre && !(document.fullscreenElement || document.webkitFullscreenElement)) salir(); };
  document.addEventListener('fullscreenchange', alCambiarPantalla);
  document.addEventListener('webkitfullscreenchange', alCambiarPantalla);
  window.addEventListener('popstate', () => { if (cubre) salir(true); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && cubre) salir(); });

  const reiniciar = () => { estado = nueva(); elegida = null; girada = false; conecto = 'tuyo'; poniendoEnano = false; };
  // Después de cada jugada tuya, el rival de práctica puede poner un enano del peaje
  const jugo = nuevo => { const jugada = nuevo.jugadas > estado.jugadas; estado = jugada && piezas.includes('peaje') ? turnoRival(nuevo, Math.random) : nuevo; return jugada; };

  contenedor.onclick = ev => {
    const boton = ev.target.closest('button');
    if (!boton) return;
    if (boton.dataset.accion === 'grande') { entrar(); return; }
    if (boton.dataset.accion === 'salir') { salir(); return; }
    if (boton.dataset.accion === 'piezas') { mostrarPiezas = !mostrarPiezas; pintar(); return; }
    if (boton.dataset.modo) {
      modo = boton.dataset.modo;
      if (modo === 'rivales') rivales.activar(); else rivales.detener();
      pintar(); return;
    }
    if (modo === 'rivales') { if (rivales.click(boton)) pintar(); return; }
    if (boton.dataset.pieza) {
      const r = cambiarPieza(piezas, boton.dataset.pieza, !piezas.includes(boton.dataset.pieza));
      piezas = r.piezas; avisoPiezas = r.aviso; reiniciar();
    } else if (boton.dataset.atajo) {
      piezas = []; avisoPiezas = ''; reiniciar();
    }
    else if (boton.dataset.equipo) { equipo = boton.dataset.equipo; }
    else if (boton.dataset.conecto) { conecto = boton.dataset.conecto; }
    else if (boton.dataset.mano !== undefined) {
      const i = Number(boton.dataset.mano);
      elegida = elegida === i ? null : i;
      girada = false; poniendoEnano = false;
    } else if (boton.dataset.accion === 'girar') {
      girada = !girada;
    } else if (boton.dataset.accion === 'enano' && elegida !== null) {
      poniendoEnano = !poniendoEnano;
    } else if (boton.dataset.accion === 'descartar' && elegida !== null) {
      jugo(pasar(estado, elegida)); elegida = null; girada = false; poniendoEnano = false;
    } else if (boton.dataset.casilla && poniendoEnano && elegida !== null) {
      if (jugo(ponerPeaje(estado, elegida, boton.dataset.casilla))) { elegida = null; girada = false; poniendoEnano = false; }
    } else if (boton.dataset.accion === 'otra') {
      reiniciar();
    } else if (boton.dataset.casilla && elegida !== null) {
      const k = boton.dataset.casilla;
      const tipo = estado.mano[elegida].tipo;
      const nuevo = tipo === 'camino' ? ponerCamino(estado, elegida, k, girada)
        : tipo === 'mapa' ? usarMapa(estado, elegida, k) : usarDerrumbe(estado, elegida, k);
      if (jugo(nuevo)) { elegida = null; girada = false; }
    } else return;
    pintar();
  };

  if (modo === 'rivales') rivales.activar();
  pintar();
}
