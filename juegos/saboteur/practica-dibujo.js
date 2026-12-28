// Dibujo de las cartas de la mina (specs 053, 067 y 072): lo usan la práctica Solo y la práctica Con rivales.
import { tramos } from './logica/mina.js';

export const NOMBRE = { mapa: 'Mapa del tesoro', derrumbe: 'Derrumbe' };
export const IMAGEN = { mapa: 'cartas/accion-mapa-tesoro.webp', derrumbe: 'cartas/accion-derrumbe.webp' };
// La imagen de una carta que no es camino (sabotaje, reparación o acción)
const IMAGEN_ACCION = { robo: 'accion-robo', quitamanos: 'accion-quita-las-manos', atrapado: 'accion-atrapado', libertad: 'accion-libertad',
  inspeccion: 'accion-inspeccion', sombreros: 'accion-cambio-sombreros', manos: 'accion-cambio-manos', tregua: 'accion-tregua' };
export const imagenCarta = c => c.tipo === 'sabotaje' ? `cartas/sabotaje-${c.herramienta}.webp` : c.tipo === 'reparar' ? `cartas/reparacion-${c.arregla.join('-')}.webp`
  : IMAGEN_ACCION[c.tipo] ? `cartas/${IMAGEN_ACCION[c.tipo]}.webp` : IMAGEN[c.tipo];
// Los estilos de la práctica (también los usan el menú del mazo y los saboteadores en Cómo jugar): se cargan una vez
export function cargarEstilos(base) {
  if (document.querySelector('link[data-practica-mina]')) return;
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = `${base}practica.css`; css.dataset.practicaMina = '';
  document.head.appendChild(css);
}
export const negrita = t => t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');

export function nombreCarta(c) {
  if (c.tipo !== 'camino') return NOMBRE[c.tipo];
  if (c.escalera) return 'Escalera';
  if (c.puerta) return `Puerta ${c.puerta}`;
  if (c.forma === 'puente') return 'Puente';
  if (c.forma === 'curva-doble') return 'Curva doble';
  if (c.cristales) return 'Cristales';
  return c.pasa ? 'Camino' : 'Sin salida';
}
export function queHace(c) {
  if (c.tipo === 'mapa') return 'Mira en secreto una meta boca abajo.';
  if (c.tipo === 'derrumbe') return 'Quita un camino puesto (también una escalera), nunca el inicio.';
  if (c.escalera) return '**Escalera:** queda unida a la carta de inicio y a las otras escaleras, aunque esté lejos. Va junto a cualquier camino, **nunca junto a una meta**.';
  if (c.puerta) return `**Puerta ${c.puerta}:** es un camino, pero al final solo deja pasar al equipo ${c.puerta}.`;
  if (c.forma === 'puente') return '**Puente:** los dos caminos se cruzan **sin unirse**. Basta con que uno quede conectado al inicio.';
  if (c.forma === 'curva-doble') return '**Curva doble:** dos curvas que **no se tocan**. Basta con que una quede conectada al inicio.';
  if (c.cristales) return `**Cristales:** camino normal con ${c.cristales} cristal${c.cristales > 1 ? 'es' : ''}; aquí no cuentan para nada.`;
  return c.pasa ? 'Camino: todos sus lados deben coincidir con los de al lado.' : 'Sin salida: el túnel no pasa por el centro.';
}

// Carta de camino dibujada: roca gris y túneles claros. Callejón = roca en el centro; puente y curva doble = dos tramos separados.
export function dibujo(carta, extra = '') {
  const C = '#f2e2bf';   // spec 080: túnel de tierra clara sobre roca café
  const piezas = [];
  const grupos = tramos(carta);
  const separados = grupos.length > 1 && carta.pasa;
  const segmento = l => ({ n: '<rect x="17" y="0" width="16" height="35"/>', s: '<rect x="17" y="35" width="16" height="35"/>',
    e: '<rect x="25" y="27" width="25" height="16"/>', o: '<rect x="0" y="27" width="25" height="16"/>' }[l]);
  if (carta.forma === 'curva-doble') {
    const arco = { 'n,e': 'M25 0 Q25 31 50 35', 'n,o': 'M25 0 Q25 31 0 35', 's,e': 'M25 70 Q25 39 50 35', 's,o': 'M25 70 Q25 39 0 35' };
    for (const t of grupos) piezas.push(`<path d="${arco[[...t].sort((a, b) => 'nseo'.indexOf(a) - 'nseo'.indexOf(b)).join(',')]}" stroke="${C}" stroke-width="13" fill="none"/>`);
  } else if (separados) {   // puente: un tramo por debajo y otro encima con borde oscuro
    const [abajo, arriba] = grupos;
    piezas.push(`<g fill="${C}">${abajo.map(segmento).join('')}</g>`);
    const vertical = arriba.includes('n');
    piezas.push(vertical
      ? `<rect x="15" y="0" width="20" height="70" fill="#4a3a2c"/><rect x="17" y="0" width="16" height="70" fill="${C}"/>`
      : `<rect x="0" y="25" width="50" height="20" fill="#4a3a2c"/><rect x="0" y="27" width="50" height="16" fill="${C}"/>`);
  } else {
    const lados = Object.keys(carta.lados).filter(l => carta.lados[l]);
    piezas.push(`<g fill="${C}">${lados.map(segmento).join('')}${carta.pasa ? '<rect x="17" y="27" width="16" height="16"/>' : ''}</g>`);
    if (!carta.pasa) piezas.push('<circle cx="25" cy="35" r="11" fill="#4a3a2c" stroke="#2a1f16" stroke-width="2"/>');
  }
  if (carta.puerta) piezas.push(`<rect x="13" y="28" width="24" height="14" rx="3" fill="${carta.puerta === 'azul' ? '#2f6fd6' : '#2e9d55'}" stroke="#1b1b1b" stroke-width="1.5"/>`);
  if (carta.cristales) for (let i = 0; i < carta.cristales; i++) piezas.push(`<path d="M${8 + i * 9} 6 l4 5 -4 6 -4 -6z" fill="#7fd0ff" stroke="#2a6f99" stroke-width="1"/>`);
  if (carta.escalera) piezas.push('<g stroke="#8a4b22" stroke-width="2.5"><line x1="19" y1="22" x2="19" y2="48"/><line x1="31" y1="22" x2="31" y2="48"/><line x1="19" y1="28" x2="31" y2="28"/><line x1="19" y1="35" x2="31" y2="35"/><line x1="19" y1="42" x2="31" y2="42"/></g>');
  return `<svg class="mina-svg${extra}" viewBox="0 0 50 70" aria-hidden="true">
    <rect width="50" height="70" rx="4" fill="#7a6450"/>
    <g fill="#6a5644"><circle cx="8" cy="9" r="3"/><circle cx="41" cy="14" r="2.5"/><circle cx="7" cy="58" r="2.5"/><circle cx="42" cy="61" r="3"/><circle cx="40" cy="48" r="1.6"/><circle cx="10" cy="45" r="1.6"/></g>
    ${piezas.join('')}
    <rect x="1" y="1" width="48" height="68" rx="3.5" fill="none" stroke="#3b2d21" stroke-width="2"/>
  </svg>`;
}
