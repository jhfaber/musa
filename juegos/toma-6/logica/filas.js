// Toma 6 (spec 058): reglas de colocar cartas en las filas, sin DOM ni Date.now(). El azar se inyecta
// (una función que devuelve un número en [0, 1)). Nada cambia lo que recibe: siempre devuelve filas nuevas.

export const MAZO = 104;
export const FILAS = 4;
export const MAX_FILA = 5;   // la 6.ª carta se lleva la fila

// Cabezas de toro (puntos en contra) según el manual: 55 → 7, dobles → 5, decenas → 3, terminan en 5 → 2, el resto → 1
export function cabezas(n) {
  if (n === 55) return 7;
  if (n % 11 === 0) return 5;
  if (n % 10 === 0) return 3;
  if (n % 5 === 0) return 2;
  return 1;
}
export const sumaCabezas = cartas => cartas.reduce((t, n) => t + cabezas(n), 0);

// Fila donde va una carta: la que termina en el número más alto que sea menor que ella. -1 si es más baja que todas.
export function dondeVa(filas, carta) {
  let mejor = -1;
  filas.forEach((fila, i) => {
    const ultima = fila.at(-1);
    if (ultima < carta && (mejor < 0 || ultima > filas[mejor].at(-1))) mejor = i;
  });
  return mejor;
}

// Las filas con menos cabezas (las que conviene llevarse con una carta baja)
export function filasMasBaratas(filas) {
  const sumas = filas.map(sumaCabezas);
  const minimo = Math.min(...sumas);
  return sumas.flatMap((s, i) => (s === minimo ? [i] : []));
}

// Pone la carta. Con una carta baja, "elegida" es la fila que el jugador decide llevarse.
// Devuelve { filas, fila, llevadas, motivo } con motivo 'normal' | 'llena' | 'baja'.
export function colocar(filas, carta, elegida) {
  const nuevas = filas.map(f => [...f]);
  const i = dondeVa(filas, carta);
  if (i < 0) {
    if (!(elegida >= 0 && elegida < filas.length)) throw new Error('Carta baja: falta elegir qué fila llevarse');
    nuevas[elegida] = [carta];
    return { filas: nuevas, fila: elegida, llevadas: [...filas[elegida]], motivo: 'baja' };
  }
  if (filas[i].length >= MAX_FILA) {
    nuevas[i] = [carta];
    return { filas: nuevas, fila: i, llevadas: [...filas[i]], motivo: 'llena' };
  }
  nuevas[i].push(carta);
  return { filas: nuevas, fila: i, llevadas: [], motivo: 'normal' };
}

// Revisa la fila que tocó el jugador y explica por qué está bien o mal (textos con **negrita**)
export function revisar(filas, carta, tocada) {
  const correcta = dondeVa(filas, carta);
  const ultima = filas[tocada].at(-1);
  if (correcta < 0) {
    const { llevadas } = colocar(filas, carta, tocada);
    const baratas = filasMasBaratas(filas);
    const puntos = sumaCabezas(llevadas);
    const consejo = baratas.includes(tocada)
      ? 'Era la de **menos cabezas**: buena elección.'
      : `La más barata era la fila **${baratas[0] + 1}** (${sumaCabezas(filas[baratas[0]])} 🐮).`;
    return { ok: true, baja: true, mejor: baratas.includes(tocada), texto: `El **${carta}** es más bajo que todas las filas: te llevas la fila ${tocada + 1} (**${puntos} 🐮**) y tu carta la empieza. ${consejo}` };
  }
  if (tocada === correcta) {
    const llena = filas[tocada].length >= MAX_FILA;
    const base = `Va detrás del **${ultima}**: es la diferencia más pequeña (${carta - ultima}).`;
    return { ok: true, texto: llena ? `${base} Pero es la **6.ª carta**: te llevas 5 cartas (**${sumaCabezas(filas[tocada])} 🐮**) y tu carta empieza la fila.` : base };
  }
  const buena = filas[correcta].at(-1);
  if (ultima > carta) return { ok: false, texto: `El **${carta}** es menor que el **${ultima}**: ahí no cabe (siempre de menor a mayor). Iba detrás del **${buena}**.` };
  return { ok: false, texto: `Cabe, pero el **${buena}** está más cerca (${carta - buena} contra ${carta - ultima}). Siempre va a la fila con la **diferencia más pequeña**.` };
}

// Revuelve una copia (Fisher-Yates) con el azar inyectado
export function revolver(lista, azar) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

// Una pregunta para practicar: se arma una mesa jugando algunas cartas al azar (como en una ronda de verdad)
// y luego sale la carta que te tocó. Así aparecen filas llenas y cartas bajas con naturalidad.
export function nuevaPregunta(azar) {
  const mazo = revolver(Array.from({ length: MAZO }, (_, i) => i + 1), azar);
  let filas = mazo.splice(0, FILAS).map(n => [n]);
  const jugadas = 3 + Math.floor(azar() * 14);
  for (let k = 0; k < jugadas; k++) {
    const carta = mazo.shift();
    filas = colocar(filas, carta, filasMasBaratas(filas)[0]).filas;
  }
  return { filas, carta: mazo.shift() };
}
