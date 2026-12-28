// Practica de Toma 6 (specs 058, 061 y 065): el visor de reglas la carga al abrir la pestaña "Practica".
// Muestra los modos como chips y monta el elegido: "¿En qué fila va?" (vista-pregunta.js), "Ronda" (vista-ronda.js) o
// "Retos del Búfalo" (vista-bufalo.js).
import { montarPregunta } from './vista-pregunta.js';
import { montarRonda } from './vista-ronda.js';
import { montarBufalo } from './vista-bufalo.js';

const MODOS = [
  { id: 'pregunta', nombre: '¿En qué fila va?', montar: montarPregunta },
  { id: 'ronda', nombre: 'Ronda', montar: montarRonda },
  { id: 'bufalo', nombre: '🦬 Retos del Búfalo', montar: montarBufalo }
];

export function montar(contenedor, { base }) {
  if (!document.querySelector('link[data-practica-toma6]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `${base}practica.css`; css.dataset.practicaToma6 = '';
    document.head.appendChild(css);
  }
  contenedor.innerHTML = `
    <section class="regla t6">
      <div class="chips t6-modos" role="tablist">${MODOS.map((m, i) => `<button class="chip${i ? '' : ' chip--activo'}" data-modo="${m.id}" role="tab" aria-selected="${i ? 'false' : 'true'}">${m.nombre}</button>`).join('')}</div>
      <div class="t6-modo"></div>
    </section>`;
  const caja = contenedor.querySelector('.t6-modo');
  let limpiar = () => {};
  const elegir = id => {
    limpiar();
    contenedor.querySelectorAll('[data-modo]').forEach(b => {
      const activo = b.dataset.modo === id;
      b.classList.toggle('chip--activo', activo);
      b.setAttribute('aria-selected', activo ? 'true' : 'false');
    });
    limpiar = MODOS.find(m => m.id === id).montar(caja, { base });
  };
  contenedor.querySelector('.t6-modos').onclick = ev => {
    const b = ev.target.closest('[data-modo]');
    if (b) elegir(b.dataset.modo);
  };
  elegir(MODOS[0].id);
}
