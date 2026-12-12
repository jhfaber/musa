// Cuántos saboteadores hay en el modo base (spec 083): Automático (el cuadro del reglamento) o 0, 1, 2 o 3.
// Lo usan Cómo jugar (paso "Reparte los enanos", como módulo de sección) y la Practica (⚙ Mesa). Solo pinta y guarda:
// si una cantidad cabe y cómo quedan los equipos lo decide la lógica (logica/mesa.js).
import { repartoEquipos, saboteadoresPosibles, MAX_SABOTEADORES } from './logica/mesa.js';
import { cargarEstilos } from './practica-dibujo.js';

// Musa (comun/guardar.js) es global del script clásico: no cuelga de window
const musa = () => (typeof Musa === 'undefined' ? null : Musa);
const CLAVE = 'musa.saboteur.mesa.v1';
const CAMBIO = 'musa:saboteur-saboteadores';   // para que Cómo jugar y la Practica muestren lo mismo
const OPCIONES = [null, ...Array.from({ length: MAX_SABOTEADORES + 1 }, (_, s) => s)];

export function leerSaboteadores() {
  const s = musa()?.leer(CLAVE, null)?.saboteadores;
  return Number.isInteger(s) && s >= 0 && s <= MAX_SABOTEADORES ? s : null;
}
export function guardarSaboteadores(s) {
  musa()?.guardar(CLAVE, { ...(musa()?.leer(CLAVE, null) ?? {}), saboteadores: s });
  document.dispatchEvent(new Event(CAMBIO));
}
export const alCambiarSaboteadores = fn => document.addEventListener(CAMBIO, fn);

// Los botones. Con n (Practica), las cantidades que no caben con esos jugadores salen apagadas.
export function botonesHtml(n = null, etiqueta = true) {
  const elegida = leerSaboteadores();
  const posibles = n ? saboteadoresPosibles(n) : OPCIONES;
  return `<div class="chips mina-chips" role="group" aria-label="Cuántos saboteadores">${etiqueta ? '<span class="mina-etiqueta">🕵️ Saboteadores:</span>' : ''}${OPCIONES.map(s =>
    `<button class="chip${s === elegida ? ' chip--activo' : ''}" data-saboteadores="${s ?? 'auto'}" aria-pressed="${s === elegida}" ${s === null || posibles.includes(s) ? '' : 'disabled'}>${s ?? 'Automático'}</button>`).join('')}</div>`;
}
// Un toque en un botón: true si lo atendió
export function tocar(boton) {
  const v = boton.closest('[data-saboteadores]')?.dataset.saboteadores;
  if (v === undefined) return false;
  guardarSaboteadores(v === 'auto' ? null : Number(v));
  return true;
}

// Cómo jugar → "Reparte los enanos": los botones y, si no es automático, el cuadro armado para esa cantidad
export function montar(caja, { base }) {
  cargarEstilos(base);
  const pintar = () => {
    const s = leerSaboteadores();
    const filas = s === null ? '' : Array.from({ length: 10 }, (_, i) => i + 3).map(n => {
      const r = repartoEquipos(n, s);
      return `<tr${r ? '' : ' class="sab-no"'}><td>${n}</td>${r ? `<td>${r.azul}${r.azul !== r.verde ? '*' : ''}</td><td>${r.verde}</td><td>${s}</td>` : '<td colspan="3">no cabe</td>'}</tr>`;
    }).join('');
    caja.innerHTML = `<div class="sab-elegir">
      <p class="sab-pregunta">🕵️ ¿Cuántos saboteadores? <small>🏠 Automático es el cuadro de arriba.</small></p>
      ${botonesHtml(null, false)}
      ${s === null ? '' : `<table class="mesa-tabla sab-tabla"><thead><tr><th>👥</th><th>🔵 Azules</th><th>🟢 Verdes</th><th>🕵️</th></tr></thead><tbody>${filas}</tbody></table>
        <p class="mina-nota">* Si sobra uno, un equipo tiene uno más (se sortea cuál). Cada equipo, de 1 a 5 enanos.</p>`}
    </div>`;
  };
  caja.onclick = ev => tocar(ev.target);   // el aviso de cambio vuelve a pintar
  const alCambiar = () => { if (caja.isConnected) pintar(); else document.removeEventListener(CAMBIO, alCambiar); };
  alCambiarSaboteadores(alCambiar);
  pintar();
}
