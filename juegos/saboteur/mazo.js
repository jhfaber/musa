// Armar el mazo del modo base (spec 082): cuántas cartas de cada tipo van, de 0 a lo que trae la caja.
// Lo usan Cómo jugar (paso "Separa las cartas", como módulo de sección) y la Practica (⚙ Mesa). Solo pinta y guarda:
// las cuentas del mazo son de la lógica (logica/mesa.js).
import { TIPOS_MAZO, cajaCasa, mazoInicial, cantidadesValidas, mazoCasa, tipoDe, MANO_CASA } from './logica/mesa.js';
import { dibujo, imagenCarta, cargarEstilos } from './practica-dibujo.js';

// Musa (comun/guardar.js) es global del script clásico: no cuelga de window
const musa = () => (typeof Musa === 'undefined' ? null : Musa);
const CLAVE = 'musa.saboteur.mazo.v1';
const CAMBIO = 'musa:saboteur-mazo';   // se avisa al cerrar el menú, para que el resumen de Cómo jugar se ponga al día
const GRUPOS = { caminos: '🛤️ Caminos', trabas: '⛔ Prohibiciones y reparaciones', acciones: '⚡ Acciones' };
// Siempre fuera del modo base: no sobran enanos para cambiar (spec 077)
const NUNCA = 'Cambio de sombreros';

export const leerMazo = () => cantidadesValidas(musa()?.leer(CLAVE, null) ?? undefined);
const guardarMazo = cantidades => musa()?.guardar(CLAVE, cantidades);
const total = cantidades => Object.values(cantidades).reduce((a, b) => a + b, 0);
const iguales = (a, b) => Object.keys(a).every(t => a[t] === b[t]);

// Una carta de muestra de cada tipo, para la miniatura
let muestras = null;
const muestra = t => {
  muestras ??= mazoCasa(cajaCasa()).reduce((m, c) => ({ ...m, [tipoDe(c)]: m[tipoDe(c)] ?? c }), {});
  return muestras[t];
};
const miniatura = (t, base) => { const c = muestra(t); return c.tipo === 'camino' ? dibujo(c) : `<img src="${base}${imagenCarta(c)}" alt="">`; };

// Lo que no va completo, en palabras: "no van: Robo, …" y "menos: Cruce 3 de 5"
function resumen(cantidades) {
  const caja = cajaCasa();
  const nombre = t => TIPOS_MAZO.find(x => x.id === t).nombre;
  const fuera = TIPOS_MAZO.filter(x => cantidades[x.id] === 0).map(x => x.nombre);
  const menos = TIPOS_MAZO.filter(x => cantidades[x.id] > 0 && cantidades[x.id] < caja[x.id]).map(x => `${nombre(x.id)} ${cantidades[x.id]} de ${caja[x.id]}`);
  return `Van <b>${total(cantidades)} cartas</b>. No van: ${[...fuera, NUNCA].join(', ')}.${menos.length ? ` Menos que en la caja: ${menos.join(', ')}.` : ''}`;
}

// El menú, en una ventana. alCerrar(cambio) avisa si el mazo quedó distinto de como estaba al abrir.
export function abrirMazo({ base, jugadores = 9, alCerrar = () => {} }) {
  const caja = cajaCasa();
  const alAbrir = leerMazo();
  let cantidades = { ...alAbrir };
  let n = jugadores;
  const dialogo = document.createElement('dialog');
  dialogo.className = 'mazo';
  dialogo.setAttribute('aria-label', 'Armar el mazo');
  document.body.appendChild(dialogo);

  function pintar() {
    const t = total(cantidades);
    const quedan = t - n * MANO_CASA;
    dialogo.innerHTML = `
      <header class="mazo-cab">
        <h3>🃏 Armar el mazo</h3>
        <button class="mesa-icono" data-mazo="listo" aria-label="Cerrar">✕</button>
      </header>
      <div class="mazo-total${quedan < 0 ? ' mazo-total--falta' : ''}" aria-live="polite">
        <b>${t} cartas</b>
        <span>con <button class="mazo-paso" data-mazo="menos-j" aria-label="Menos jugadores" ${n <= 3 ? 'disabled' : ''}>−</button> <b>${n}</b> <button class="mazo-paso" data-mazo="mas-j" aria-label="Más jugadores" ${n >= 12 ? 'disabled' : ''}>+</button> jugadores (${MANO_CASA} a cada uno)
        ${quedan < 0 ? `<b>faltan ${-quedan}</b> para repartir` : `quedan <b>${quedan}</b> para robar`}</span>
      </div>
      <div class="mazo-lista">
        ${Object.entries(GRUPOS).map(([g, titulo]) => {
          const tipos = TIPOS_MAZO.filter(x => x.grupo === g);
          return `<section class="mazo-grupo"><h4>${titulo} <small>${tipos.reduce((s, x) => s + cantidades[x.id], 0)}</small></h4>
            ${tipos.map(x => `<div class="mazo-fila${cantidades[x.id] ? '' : ' mazo-fila--fuera'}">
              <span class="mazo-mini" aria-hidden="true">${miniatura(x.id, base)}</span>
              <span class="mazo-nombre">${x.nombre}<small>la caja trae ${caja[x.id]}</small></span>
              <span class="mazo-cuenta">
                <button class="mazo-paso" data-mazo="menos" data-tipo="${x.id}" aria-label="Una ${x.nombre} menos" ${cantidades[x.id] ? '' : 'disabled'}>−</button>
                <b>${cantidades[x.id]}</b>
                <button class="mazo-paso" data-mazo="mas" data-tipo="${x.id}" aria-label="Una ${x.nombre} más" ${cantidades[x.id] < caja[x.id] ? '' : 'disabled'}>+</button>
              </span>
            </div>`).join('')}
          </section>`;
        }).join('')}
      </div>
      <footer class="mazo-pie">
        <button class="mesa-btn" data-mazo="como-viene" ${iguales(cantidades, mazoInicial()) ? 'disabled' : ''}>↺ Como viene</button>
        <button class="mesa-btn mesa-btn--principal" data-mazo="listo">Listo</button>
      </footer>`;
  }

  dialogo.onclick = ev => {
    const b = ev.target.closest('[data-mazo]');
    if (!b) return;
    const accion = b.dataset.mazo, t = b.dataset.tipo;
    if (accion === 'listo') { dialogo.close(); return; }
    if (accion === 'mas') cantidades = cantidadesValidas({ ...cantidades, [t]: cantidades[t] + 1 });
    else if (accion === 'menos') cantidades = cantidadesValidas({ ...cantidades, [t]: cantidades[t] - 1 });
    else if (accion === 'como-viene') cantidades = mazoInicial();
    else if (accion === 'mas-j') n = Math.min(12, n + 1);
    else if (accion === 'menos-j') n = Math.max(3, n - 1);
    guardarMazo(cantidades);
    const scroll = dialogo.querySelector('.mazo-lista')?.scrollTop ?? 0;
    pintar();
    dialogo.querySelector('.mazo-lista').scrollTop = scroll;
  };
  dialogo.addEventListener('close', () => { dialogo.remove(); alCerrar(!iguales(cantidades, alAbrir)); document.dispatchEvent(new Event(CAMBIO)); });
  pintar();
  dialogo.showModal();
}

// Cómo jugar → "Separa las cartas": el resumen del mazo armado y el botón que abre el menú
export function montar(caja, { base }) {
  cargarEstilos(base);
  const pintar = () => {
    caja.innerHTML = `<div class="mazo-resumen"><p>${resumen(leerMazo())}</p>
      <button class="mesa-btn mesa-btn--principal" data-abrir-mazo>🃏 Armar el mazo</button></div>`;
  };
  caja.onclick = ev => { if (ev.target.closest('[data-abrir-mazo]')) abrirMazo({ base }); };
  const alCambiar = () => { if (caja.isConnected) pintar(); else document.removeEventListener(CAMBIO, alCambiar); };
  document.addEventListener(CAMBIO, alCambiar);
  pintar();
}
