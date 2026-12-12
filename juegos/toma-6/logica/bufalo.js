// Toma 6, "Retos del Búfalo" (spec 065, manual págs. 18 a 27): situaciones del juego cooperativo donde el equipo
// decide si usa una carta especial y cómo. Lógica pura: sin DOM ni Date.now(); el azar se inyecta.
//
// Un reto: { filas, jugadas: [{ quien, carta }], manos: { quien: [cartas] }, especiales: [tipo, tipo], fuente? }
// "quien" es 'Tú', 'Ana', 'Beto' (el equipo) o 'Búfalo'. Una acción: { tipo: null } (no usar) o { tipo, ...datos }.
import { MAZO, FILAS, MAX_FILA, sumaCabezas, revolver, colocar, filasMasBaratas } from './filas.js';

export const BUFALO = 'Búfalo';
export const EQUIPO = ['Tú', 'Ana', 'Beto'];
export const TIPOS = ['toma7', 'alto', 'cambia', 'mete', 'empuja', 'primera', 'ultima', 'ordena'];
export const NOMBRE = {
  toma7: 'Toma 7', alto: 'Alto', cambia: 'Cambia', mete: 'Mete', empuja: 'Empuja',
  primera: 'Primera carta', ultima: 'Última carta', ordena: 'Ordena'
};
export const FOTO = {
  toma7: 'cartas/bufalo-toma-7.webp', alto: 'cartas/bufalo-alto.webp', cambia: 'cartas/bufalo-cambia.webp',
  mete: 'cartas/bufalo-mete.webp', empuja: 'cartas/bufalo-empuja.webp', primera: 'cartas/bufalo-primera.webp',
  ultima: 'cartas/bufalo-ultima.webp', ordena: 'cartas/bufalo-ordena.webp'
};
export const AYUDA = {
  toma7: 'La fila que elijas se lleva con la **7.ª** carta, no con la 6.ª.',
  alto: 'Bloquea una fila: nadie puede poner ahí en esta ronda.',
  cambia: 'Un compañero recoge su carta y juega otra de su mano, que se coloca **de inmediato**.',
  mete: 'Una carta de tu equipo va **entre dos cartas** o al principio de cualquier fila (en orden). Si la fila estaba llena, se la lleva y la última carta queda como primera.',
  empuja: 'Antes de colocar, mueves una carta de la mesa a otra fila (en orden). Si llega a una fila llena, el equipo se la lleva. Una fila vacía recibe la siguiente carta.',
  primera: 'Eliges qué carta de tu equipo se coloca **primero**.',
  ultima: 'Eliges qué carta de tu equipo se coloca **de última**.',
  ordena: 'Decides el **orden** en que se colocan todas las cartas jugadas, también la del búfalo.'
};

const esEquipo = quien => quien !== BUFALO;

// Fila que se lleva una carta baja: la de menos cabezas; si empatan, la que termina más alto (regla del búfalo, pág. 20).
// En los retos el equipo usa la misma regla.
function filaBaja(filas, bloqueada) {
  let mejor = -1;
  filas.forEach((f, i) => {
    if (i === bloqueada || !f.length) return;
    const a = sumaCabezas(f), b = mejor < 0 ? Infinity : sumaCabezas(filas[mejor]);
    if (a < b || (a === b && f.at(-1) > filas[mejor].at(-1))) mejor = i;
  });
  return mejor;
}

// Fila a la que va una carta: una fila vacía (por Empuja) la recibe primero; si no, la regla de siempre, sin la bloqueada
function filaDe(filas, carta, bloqueada) {
  const vacia = filas.findIndex((f, i) => i !== bloqueada && f.length === 0);
  if (vacia >= 0) return vacia;
  let mejor = -1;
  filas.forEach((f, i) => {
    if (i === bloqueada || f.at(-1) >= carta) return;
    if (mejor < 0 || f.at(-1) > filas[mejor].at(-1)) mejor = i;
  });
  return mejor;
}

// Huecos válidos para meter una carta en una fila: 0 = al principio, k = entre la k-1 y la k (en orden ascendente).
// conFinal: también al final (Empuja lo permite; Mete solo entre cartas o al principio).
export function huecos(fila, carta, conFinal = false) {
  const lista = [];
  const hasta = conFinal ? fila.length : fila.length - 1;
  for (let k = 0; k <= hasta; k++) {
    const antes = k === 0 || fila[k - 1] < carta;
    const despues = k === fila.length || carta < fila[k];
    if (antes && despues && fila.length) lista.push(k);
  }
  if (!fila.length && conFinal) lista.push(0);
  return lista;
}

// Mete una carta en un hueco; si la fila ya tenía 5 (o el límite), se la lleva quien la metió y la última queda primera
function meterEn(fila, k, carta, tope) {
  const nueva = [...fila.slice(0, k), carta, ...fila.slice(k)];
  if (fila.length >= tope) return { fila: nueva.slice(-1), llevadas: nueva.slice(0, -1) };
  return { fila: nueva, llevadas: [] };
}

// Resuelve la ronda del reto con una acción. Devuelve { pasos, filas, equipo, bufalo } (cabezas de cada montón).
// antesDe: se detiene justo antes de colocar esa carta y devuelve la mesa de ese momento.
export function resolver(reto, accion = { tipo: null }, { antesDe } = {}) {
  let filas = reto.filas.map(f => [...f]);
  const tope = filas.map(() => MAX_FILA);
  let bloqueada = -1;
  const pasos = [];
  let equipo = 0, bufalo = 0;
  const anotar = (quien, carta, fila, llevadas, motivo) => {
    pasos.push({ quien, carta, fila, llevadas, motivo });
    if (esEquipo(quien)) equipo += sumaCabezas(llevadas); else bufalo += sumaCabezas(llevadas);
  };
  const t = accion.tipo;
  if (t === 'toma7') tope[accion.fila] = MAX_FILA + 1;
  if (t === 'alto') bloqueada = accion.fila;

  let jugadas = reto.jugadas.map(j => ({ ...j }));
  // Empuja: antes de colocar, una carta de la mesa cambia de fila
  if (t === 'empuja') {
    const { desde, pos, hacia, hueco } = accion;
    const carta = filas[desde][pos];
    filas[desde] = filas[desde].filter((_, k) => k !== pos);
    const r = meterEn(filas[hacia], hueco, carta, tope[hacia]);
    filas[hacia] = r.fila;
    if (r.llevadas.length) anotar('Tú', carta, hacia, r.llevadas, 'empujada');
  }
  // Cambia: un compañero juega otra carta de su mano, que se coloca de inmediato
  let primero = [];
  if (t === 'cambia') {
    jugadas = jugadas.filter(j => j.quien !== accion.quien);
    primero = [{ quien: accion.quien, carta: accion.nueva }];
  }
  // Orden de colocación: de menor a mayor, salvo Primera / Última carta u Ordena
  let orden = [...jugadas].sort((a, b) => a.carta - b.carta);
  if (t === 'primera') orden = [...orden.filter(j => j.carta === accion.carta), ...orden.filter(j => j.carta !== accion.carta)];
  if (t === 'ultima') orden = [...orden.filter(j => j.carta !== accion.carta), ...orden.filter(j => j.carta === accion.carta)];
  if (t === 'ordena') orden = accion.orden.map(c => jugadas.find(j => j.carta === c));

  for (const j of [...primero, ...orden]) {
    if (j.carta === antesDe) return { pasos, filas, equipo, bufalo, antes: true };
    if (t === 'mete' && j.carta === accion.carta) {
      const r = meterEn(filas[accion.fila], accion.hueco, j.carta, tope[accion.fila]);
      filas[accion.fila] = r.fila;
      anotar(j.quien, j.carta, accion.fila, r.llevadas, r.llevadas.length ? 'llena' : 'metida');
      continue;
    }
    let i = filaDe(filas, j.carta, bloqueada);
    if (i < 0) {
      i = filaBaja(filas, bloqueada);
      anotar(j.quien, j.carta, i, filas[i], 'baja');
      filas[i] = [j.carta];
    } else if (filas[i].length >= tope[i]) {
      anotar(j.quien, j.carta, i, filas[i], 'llena');
      filas[i] = [j.carta];
    } else {
      filas[i] = [...filas[i], j.carta];
      anotar(j.quien, j.carta, i, [], 'normal');
    }
  }
  return { pasos, filas, equipo, bufalo };
}

export const valor = r => r.bufalo - r.equipo;   // cuanto más alto, mejor para el equipo

// La mesa cuando le toca a una carta (sin especiales antes de ella): ahí es donde se usa Mete
export const mesaAntesDe = (reto, carta) => resolver(reto, { tipo: null }, { antesDe: carta }).filas;

const permutaciones = lista => lista.length <= 1 ? [lista] : lista.flatMap((x, i) => permutaciones([...lista.slice(0, i), ...lista.slice(i + 1)]).map(p => [x, ...p]));

// Todas las formas de usar una carta especial en este reto
export function acciones(reto, tipo) {
  const equipo = reto.jugadas.filter(j => esEquipo(j.quien));
  const filas = reto.filas;
  switch (tipo) {
    case 'toma7': case 'alto': return filas.map((_, fila) => ({ tipo, fila }));
    case 'primera': case 'ultima': return equipo.map(j => ({ tipo, carta: j.carta }));
    case 'ordena': return permutaciones(reto.jugadas.map(j => j.carta)).map(orden => ({ tipo, orden }));
    case 'cambia': return equipo.flatMap(j => (reto.manos?.[j.quien] ?? []).map(nueva => ({ tipo, quien: j.quien, vieja: j.carta, nueva })));
    case 'mete': return equipo.flatMap(j => mesaAntesDe(reto, j.carta).flatMap((f, fila) => huecos(f, j.carta).map(hueco => ({ tipo, carta: j.carta, fila, hueco }))));
    case 'empuja': return filas.flatMap((f, desde) => f.flatMap((carta, pos) => filas.flatMap((g, hacia) =>
      hacia === desde ? [] : huecos(g, carta, true).map(hueco => ({ tipo, desde, pos, carta, hacia, hueco })))));
    default: return [];
  }
}

// La mejor jugada del reto (probando todas): { accion, resultado, sin } — sin: el resultado de no usar nada
export function mejorJugada(reto) {
  const sin = resolver(reto);
  let mejor = { accion: { tipo: null }, resultado: sin };
  for (const tipo of reto.especiales) {
    for (const a of acciones(reto, tipo)) {
      const r = resolver(reto, a);
      if (valor(r) > valor(mejor.resultado)) mejor = { accion: a, resultado: r };
    }
  }
  return { ...mejor, sin };
}

// Cómo se cuenta una acción (textos con **negrita**)
export function describir(reto, a) {
  if (!a?.tipo) return 'No usar ninguna carta especial';
  const de = carta => { const j = reto.jugadas.find(x => x.carta === carta); return j ? (j.quien === 'Tú' ? `tu ${carta}` : `el ${carta} de ${j.quien}`) : `el ${carta}`; };
  const hueco = (fila, k, carta) => !fila.length ? 'en la fila vacía' : k === 0 ? `al principio (antes del ${fila[0]})` : k >= fila.length ? `al final (después del ${fila.at(-1)})` : `entre el ${fila[k - 1]} y el ${fila[k]}`;
  switch (a.tipo) {
    case 'toma7': return `**Toma 7** en la fila ${a.fila + 1}`;
    case 'alto': return `**Alto** en la fila ${a.fila + 1}`;
    case 'primera': return `**Primera carta**: ${de(a.carta)} se coloca primero`;
    case 'ultima': return `**Última carta**: ${de(a.carta)} se coloca de último`;
    case 'ordena': return `**Ordena**: ${a.orden.join(', ')}`;
    case 'cambia': return `**Cambia**: ${a.quien === 'Tú' ? 'juegas tu' : `${a.quien} juega su`} ${a.nueva} en vez del ${a.vieja}`;
    case 'mete': return `**Mete** ${de(a.carta)} en la fila ${a.fila + 1}, ${hueco(mesaAntesDe(reto, a.carta)[a.fila], a.hueco)}`;
    case 'empuja': return `**Empuja** el ${a.carta} de la fila ${a.desde + 1} a la fila ${a.hacia + 1}, ${hueco(reto.filas[a.hacia].filter(c => c !== a.carta), a.hueco)}`;
    default: return '';
  }
}

// --- Retos ---------------------------------------------------------------------------------------------------

// Los ejemplos del manual, armados para que la carta del ejemplo sea la mejor jugada (págs. 21 a 26)
export const RETOS_MANUAL = [
  { fuente: 'pág. 21', especiales: ['toma7', 'alto'], filas: [[3, 5, 11, 13, 17], [30, 34], [60], [80]],
    jugadas: [{ quien: 'Tú', carta: 20 }, { quien: 'Ana', carta: 70 }, { quien: 'Beto', carta: 90 }, { quien: BUFALO, carta: 25 }] },
  { fuente: 'pág. 22', especiales: ['alto', 'primera'], filas: [[2, 4, 6, 8, 10], [21], [40], [60]],
    jugadas: [{ quien: 'Tú', carta: 45 }, { quien: 'Ana', carta: 65 }, { quien: 'Beto', carta: 70 }, { quien: BUFALO, carta: 25 }] },
  { fuente: 'pág. 23', especiales: ['cambia', 'primera'], filas: [[3, 5, 11, 13, 17], [10], [40], [60]],
    jugadas: [{ quien: 'Tú', carta: 45 }, { quien: 'Ana', carta: 25 }, { quien: 'Beto', carta: 65 }, { quien: BUFALO, carta: 30 }],
    manos: { 'Tú': [99], Ana: [15, 98], Beto: [97] } },
  { fuente: 'pág. 23', especiales: ['mete', 'ultima'], filas: [[3, 5, 11, 13], [30], [50], [70]],
    jugadas: [{ quien: 'Tú', carta: 35 }, { quien: 'Ana', carta: 55 }, { quien: 'Beto', carta: 10 }, { quien: BUFALO, carta: 14 }] },
  { fuente: 'pág. 24', especiales: ['empuja', 'primera'], filas: [[1, 3, 5, 9], [6, 7], [40], [60]],
    jugadas: [{ quien: 'Tú', carta: 45 }, { quien: 'Ana', carta: 65 }, { quien: 'Beto', carta: 70 }, { quien: BUFALO, carta: 15 }] },
  { fuente: 'pág. 25', especiales: ['primera', 'ultima'], filas: [[96], [20, 30], [40, 50], [60, 70]],
    jugadas: [{ quien: 'Tú', carta: 45 }, { quien: 'Ana', carta: 100 }, { quien: 'Beto', carta: 75 }, { quien: BUFALO, carta: 3 }] },
  { fuente: 'pág. 25', especiales: ['ultima', 'primera'], filas: [[85, 88, 90, 92, 96], [10], [20], [30]],
    jugadas: [{ quien: 'Tú', carta: 100 }, { quien: 'Ana', carta: 40 }, { quien: 'Beto', carta: 50 }, { quien: BUFALO, carta: 103 }] },
  { fuente: 'pág. 26', especiales: ['ordena', 'primera'], filas: [[10, 20, 30], [41, 44, 47, 50], [70, 74], [90]],
    jugadas: [{ quien: 'Tú', carta: 55 }, { quien: 'Ana', carta: 68 }, { quien: 'Beto', carta: 80 }, { quien: BUFALO, carta: 72 }] }
].map(r => ({ manos: { 'Tú': [], Ana: [], Beto: [] }, ...r, manual: true }));

// Un reto al azar donde "tipo" está boca arriba y usarlo bien mejora lo que pasa sin especiales.
// Se arma la mesa jugando cartas al azar, se reparten las jugadas y 3 cartas de mano a cada uno (para Cambia).
export function nuevoReto(azar, tipo = TIPOS[Math.floor(azar() * TIPOS.length)], intentos = 400) {
  for (let n = 0; n < intentos; n++) {
    const mazo = revolver(Array.from({ length: MAZO }, (_, i) => i + 1), azar);
    let filas = mazo.splice(0, FILAS).map(c => [c]);
    const previas = 4 + Math.floor(azar() * 12);
    for (let k = 0; k < previas; k++) filas = colocar(filas, mazo.shift(), filasMasBaratas(filas)[0]).filas;
    const jugadas = [...EQUIPO, BUFALO].map(quien => ({ quien, carta: mazo.shift() }));
    const manos = Object.fromEntries(EQUIPO.map(q => [q, mazo.splice(0, 3).sort((a, b) => a - b)]));
    const otros = TIPOS.filter(x => x !== tipo);
    const especiales = [tipo, otros[Math.floor(azar() * otros.length)]];
    if (azar() < 0.5) especiales.reverse();
    const reto = { filas, jugadas, manos, especiales };
    const m = mejorJugada(reto);
    if (m.accion.tipo === tipo && valor(m.resultado) > valor(m.sin)) return reto;
  }
  return null;
}
