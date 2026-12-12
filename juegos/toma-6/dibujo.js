// Toma 6 (spec 058): la carta numerada dibujada en SVG, con la forma de las cartas de verdad: el número en las
// cuatro esquinas, las cabezas arriba y abajo y, en el centro, el número grande sobre un panel cuyo color dice
// cuántas cabezas vale (sin panel = 1, azul = 2, verde = 3, rojo = 5, amarillo = 7). La usan la Practica y
// herramientas/dibujar-toma-6.mjs (que genera los dibujos de los ejemplos).
import { cabezas } from './logica/filas.js';

// Por cantidad de cabezas: color del panel del centro (null = sin panel) y color del número grande
export const ESTILO = {
  1: { panel: null, numero: '#b38ae0' },
  2: { panel: '#8ea2ea', numero: '#4fae94' },
  3: { panel: '#73bf5f', numero: '#ecdf55' },
  5: { panel: '#df4f3c', numero: '#f4d34c' },
  7: { panel: '#f1cf3f', numero: '#e2483a' }
};
export const ANCHO = 50;
export const ALTO = 70;
const TINTA = '#3a2266';
const LETRA = 'font-family="system-ui, sans-serif" font-weight="800"';

// Una cabeza de toro sencilla (cara y dos cuernos), centrada en (x, y)
export const cabeza = (x, y, color = '#fff', escala = 1) =>
  `<g transform="translate(${x} ${y})${escala === 1 ? '' : ` scale(${escala})`}" fill="${color}"><circle cy=".7" r="2.1"/><path d="M-1.5-.5-3.6-2.8-1-1.7ZM1.5-.5 3.6-2.8 1-1.7Z"/></g>`;

// La fila de cabezas de la carta, centrada en x = 25
function filaCabezas(c, y, color) {
  const paso = c > 5 ? 3.3 : 4;
  const inicio = 25 - ((c - 1) * paso) / 2;
  return Array.from({ length: c }, (_, i) => cabeza(Math.round((inicio + i * paso) * 10) / 10, y, color, c > 5 ? .6 : .72)).join('');
}

// La carta. Con x, y, ancho se puede meter dentro de otro SVG; resalte: 'nueva' (borde dorado) o 'tenue' (apagada)
export function cartaSVG(n, { x, y, ancho = ANCHO, resalte = '', clase = '' } = {}) {
  const c = cabezas(n);
  const { panel, numero } = ESTILO[c];
  const lugar = x === undefined ? '' : ` x="${x}" y="${y}"`;
  const nueva = resalte === 'nueva';
  const esquinas = `<text x="4" y="10" ${LETRA} font-size="6.5" fill="${TINTA}">${n}</text><text x="46" y="10" text-anchor="end" ${LETRA} font-size="6.5" fill="${TINTA}">${n}</text>`;
  const arriba = `${esquinas}${filaCabezas(c, 7.2, c === 1 ? TINTA : numero)}`;
  return `<svg${lugar}${clase ? ` class="${clase}"` : ''} width="${ancho}" height="${(ancho * ALTO) / ANCHO}" viewBox="0 0 ${ANCHO} ${ALTO}"${resalte === 'tenue' ? ' opacity=".35"' : ''} role="img" aria-label="Carta ${n}, ${c} ${c === 1 ? 'cabeza' : 'cabezas'}">
    <rect x="1" y="1" width="48" height="68" rx="4.5" fill="#fbfaff" stroke="${nueva ? '#f2c14e' : '#d6cfe6'}" stroke-width="${nueva ? 3 : 1}"/>
    ${panel ? `<rect x="7" y="14" width="36" height="42" rx="2" fill="${panel}"/>` : ''}
    ${arriba}<g transform="rotate(180 25 35)">${arriba}</g>
    <text x="25" y="${n > 99 ? 42 : 44}" text-anchor="middle" ${LETRA} font-size="${n > 99 ? 16 : 21}" fill="${numero}" stroke="${TINTA}" stroke-width="1.3" paint-order="stroke" letter-spacing="-.5">${n}</text>
  </svg>`;
}
