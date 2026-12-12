// Toma 6 (specs 058, 061 y 065): pinta una fila de la mesa como botón (6 puestos y las cabezas a la derecha) y la carta
// especial de las variantes. La comparten los modos de Practica. Solo arma HTML: no decide reglas.
import { sumaCabezas, MAX_FILA } from './logica/filas.js';
import { cartaSVG } from './dibujo.js';
import { NOMBRE } from './logica/variantes.js';

export const negrita = t => t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

// Fotos de las cartas especiales de fans (las de John); el lado que no tiene foto se dibuja con una marca
export const FOTO = { paridad: 'cartas/fans-par.webp', montana: 'cartas/fans-montana.webp', vaca: 'cartas/fans-vaca.webp', dedos: 'cartas/fans-dedos.webp' };
export const REGLA = {
  normal: 'Las reglas de siempre.',
  paridad: 'En la fila marcada solo entran cartas **pares** o **impares**, según el lado. Cuando alguien se lleva una fila, la carta pasa a la fila que **termina más bajo** y muestra su lado.',
  montana: 'En la fila de la montaña las cartas **bajan**: solo entra una carta **menor** que la última. En empate de distancia gana la montaña. Cuando alguien se lleva una fila, sube o baja una fila.',
  vaca: 'La vaca **ocupa un puesto** al final de su fila (con 4 cartas y la vaca, la fila está llena). Cuando alguien juega en su fila, **salta** a la fila que termina más bajo.',
  dedos: 'Una vez puedes **voltear los dígitos** de tu carta: el 31 vale 13, el 90 vale 9. Del 1 al 9 y los de tres cifras no se voltean. Ya puesta, vuelve a su valor.'
};

// La marca a la izquierda de una fila (Par/Impar o Montaña), o el número de la fila
function marca(mesa, i) {
  const esp = mesa?.esp;
  if (mesa?.variante === 'paridad' && esp.fila === i) return `<span class="t6-marca t6-marca--${esp.lado}" title="Fila ${esp.lado}">${esp.lado === 'par' ? 'PAR' : 'IMPAR'}</span>`;
  if (mesa?.variante === 'montana' && esp.fila === i) return `<span class="t6-marca t6-marca--montana" title="Montaña: las cartas bajan">⛰️${esp.dir === 'arriba' ? '↑' : '↓'}</span>`;
  return `<span class="t6-num">${i + 1}</span>`;
}

// cartas: la fila; i: su número; clase: 't6-fila--va' | 't6-fila--mal' | 't6-fila--toca'; nueva: la carta a resaltar
// (borde dorado); animar: si además entra con animación (solo justo al ponerla); mesa: para dibujar la carta especial
export function filaHTML(cartas, i, { clase = '', tocable = true, nueva = null, animar = true, mesa = null, base = 'juegos/toma-6/' } = {}) {
  const vaca = mesa?.variante === 'vaca' && mesa.esp.fila === i;
  const puestos = [];
  for (let k = 0; k <= MAX_FILA; k++) {
    const n = cartas[k];
    if (n !== undefined) puestos.push(`<span class="t6-puesto${n === nueva && animar ? ' t6-puesto--nueva' : ''}">${cartaSVG(n, { resalte: n === nueva ? 'nueva' : '' })}</span>`);
    else if (vaca && k === cartas.length) puestos.push(`<span class="t6-puesto t6-vaca"><img src="${base}${FOTO.vaca}" alt="La vaca"></span>`);
    else puestos.push(`<span class="t6-puesto t6-hueco${k === MAX_FILA ? ' t6-hueco--sexto' : ''}">${k === MAX_FILA ? '6.ª' : ''}</span>`);
  }
  return `<button class="t6-fila${clase ? ` ${clase}` : ''}${mesa && mesa.variante !== 'normal' ? ' t6-fila--variante' : ''}" data-fila="${i}" ${tocable ? '' : 'disabled'} aria-label="Fila ${i + 1}, termina en ${cartas.at(-1)}">
      ${marca(mesa, i)}${puestos.join('')}<span class="t6-suma">${sumaCabezas(cartas)}<small>🐮</small></span>
    </button>`;
}

// Selector de variante (chips) y la tarjeta con la foto y la regla de la variante elegida
export const selectorVariantes = (variantes, actual) => `<div class="chips t6-variantes" role="radiogroup" aria-label="Variante">${variantes.map(v =>
  `<button class="chip${v === actual ? ' chip--activo' : ''}" data-variante="${v}" role="radio" aria-checked="${v === actual}">${NOMBRE[v]}</button>`).join('')}</div>`;

export const tarjetaVariante = (variante, base = 'juegos/toma-6/') => variante === 'normal' ? '' : `
  <div class="t6-regla-variante">
    <img src="${base}${FOTO[variante]}" alt="${NOMBRE[variante]}">
    <p><b>${NOMBRE[variante]}.</b> ${negrita(REGLA[variante])}</p>
  </div>`;
