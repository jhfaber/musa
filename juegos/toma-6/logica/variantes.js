// Toma 6, cartas de fans (spec 065, manual págs. 10 a 17): las reglas de cada variante como estrategias que se
// enchufan en la colocación de cartas. Lógica pura: sin DOM ni Date.now(); el azar se inyecta; nada cambia lo que recibe.
//
// Una "mesa" es { variante, filas, esp } donde esp es la carta especial puesta (o null en la variante normal):
//   paridad: { fila, lado: 'par' | 'impar' }   montana: { fila, dir: 'arriba' | 'abajo' }   vaca: { fila }
// "Dedos al revés" no pone nada en la mesa: cambia el valor con que se ordena y se coloca una carta (voltear).
import { MAX_FILA, MAZO, FILAS, filasMasBaratas, sumaCabezas, revolver } from './filas.js';

export const VARIANTES = ['normal', 'paridad', 'montana', 'vaca', 'dedos'];
export const NOMBRE = { normal: 'Normal', paridad: 'Par / Impar', montana: 'Montaña', vaca: 'Vaca', dedos: 'Dedos al revés' };

const par = n => n % 2 === 0;
const ladoDe = n => (par(n) ? 'par' : 'impar');
const indiceMin = (lista, valor, filtro = () => true) =>
  lista.reduce((mejor, x, i) => (filtro(i) && (mejor < 0 || valor(x) < valor(lista[mejor])) ? i : mejor), -1);

// --- Dedos al revés: 31 → 13, 90 → 9 (se lee 09). Del 1 al 9 y de tres cifras no se voltea.
export const sePuedeVoltear = n => n >= 10 && n <= 99;
export const voltear = n => (sePuedeVoltear(n) ? (n % 10) * 10 + Math.floor(n / 10) : n);

// Prepara la mesa con la carta especial en su sitio (manual: Par/Impar a la izquierda de la carta más baja, por su
// lado; Montaña a la izquierda de la 4.ª fila con flechas arriba; Vaca a la derecha de la carta más baja)
export function nuevaMesa(filas, variante = 'normal') {
  const copia = filas.map(f => [...f]);
  const baja = indiceMin(copia, f => f[0]);
  const esp = variante === 'paridad' ? { fila: baja, lado: ladoDe(copia[baja][0]) }
    : variante === 'montana' ? { fila: FILAS - 1, dir: 'arriba' }
    : variante === 'vaca' ? { fila: baja }
    : null;
  return { variante, filas: copia, esp };
}

// Cuántas cartas numeradas caben en una fila antes de que la siguiente se la lleve (la vaca ocupa un puesto)
export const limite = (mesa, i) => (mesa.variante === 'vaca' && mesa.esp.fila === i ? MAX_FILA - 1 : MAX_FILA);

// ¿Puede ir una carta de valor v a la fila i? Devuelve la distancia (menor = más cerca) o null si no cabe
function distancia(mesa, i, v) {
  const ultima = mesa.filas[i].at(-1);
  const { variante, esp } = mesa;
  if (variante === 'montana' && esp.fila === i) return v < ultima ? ultima - v : null;
  if (v <= ultima) return null;
  if (variante === 'paridad' && esp.fila === i && ladoDe(v) !== esp.lado) return null;
  return v - ultima;
}

// La fila a la que va una carta de valor v según la variante (-1 si es más baja que todas / no cabe en ninguna).
// Empate de distancia: gana la fila de la montaña (manual, pág. 12).
export function filaPara(mesa, v) {
  let mejor = -1, d = Infinity;
  mesa.filas.forEach((_, i) => {
    const x = distancia(mesa, i, v);
    if (x === null) return;
    const montana = mesa.variante === 'montana' && mesa.esp.fila === i;
    if (x < d || (x === d && montana)) { mejor = i; d = x; }
  });
  return mejor;
}

// Mueve la carta especial después de que alguien se lleva una fila (o, la vaca, cuando le ponen una carta).
// Devuelve { mesa, extra: [{ fila, llevadas }], mov: texto corto o '' }
function moverEspecial(mesa, filaTocada, seLlevo) {
  const { variante } = mesa;
  let esp = mesa.esp && { ...mesa.esp };
  const filas = mesa.filas.map(f => [...f]);
  const extra = [];
  let mov = '';
  if (variante === 'paridad' && seLlevo) {
    const destino = indiceMin(filas, f => f.at(-1), i => i !== esp.fila);
    esp = { fila: destino, lado: ladoDe(filas[destino].at(-1)) };
    mov = `Par / Impar pasa a la fila ${destino + 1} (termina en ${filas[destino].at(-1)}: lado **${esp.lado}**).`;
  } else if (variante === 'montana' && seLlevo) {
    const fila = esp.dir === 'arriba' ? esp.fila - 1 : esp.fila + 1;
    const dir = fila === 0 ? 'abajo' : fila === FILAS - 1 ? 'arriba' : esp.dir;
    esp = { fila, dir };
    mov = `La montaña pasa a la fila ${fila + 1}${dir !== mesa.esp.dir ? ' y se voltea' : ''}.`;
  } else if (variante === 'vaca' && filaTocada === esp.fila) {
    // La vaca salta a la fila con la última carta más baja; si allí queda con 6 (5 cartas y ella), se lleva esa fila
    // también quien jugó: la carta más alta se queda como primera, y la vaca vuelve a saltar (manual, pág. 14).
    const saltos = [];
    for (let vueltas = 0; vueltas < FILAS; vueltas++) {
      const destino = indiceMin(filas, f => f.at(-1), i => i !== esp.fila);
      esp = { fila: destino };
      saltos.push(destino + 1);
      if (filas[destino].length < MAX_FILA) break;
      extra.push({ fila: destino, llevadas: filas[destino].slice(0, -1) });
      filas[destino] = filas[destino].slice(-1);
    }
    mov = `La vaca salta a la fila ${saltos.join(' y luego a la ')}${extra.length ? `: quien jugó se lleva también ${extra.map(e => `la fila ${e.fila + 1}`).join(' y ')}` : ''}.`;
  }
  return { mesa: { ...mesa, filas, esp }, extra, mov };
}

// Pone una carta. valor: con el que se ordena y busca fila (Dedos al revés); elegida: la fila que se lleva una carta
// baja. Devuelve { mesa, fila, llevadas, extra, motivo: 'normal' | 'llena' | 'baja', mov }
export function colocarEn(mesa, carta, { valor = carta, elegida } = {}) {
  const filas = mesa.filas.map(f => [...f]);
  let i = filaPara(mesa, valor);
  let llevadas = [], motivo = 'normal';
  if (i < 0) {
    if (!(elegida >= 0 && elegida < filas.length)) throw new Error('Carta baja: falta elegir qué fila llevarse');
    i = elegida; llevadas = filas[i]; filas[i] = [carta]; motivo = 'baja';
  } else if (filas[i].length >= limite(mesa, i)) {
    llevadas = filas[i]; filas[i] = [carta]; motivo = 'llena';
  } else filas[i].push(carta);
  const r = moverEspecial({ ...mesa, filas }, i, motivo !== 'normal');
  return { mesa: r.mesa, fila: i, llevadas, extra: r.extra, motivo, mov: r.mov };
}

// Todas las cartas que se lleva quien jugó (la fila y, con la vaca, las que se llevó de rebote)
export const todasLlevadas = r => [...r.llevadas, ...r.extra.flatMap(e => e.llevadas)];

// La fila que conviene llevarse con una carta baja (la de menos cabezas)
export const filaBarata = mesa => filasMasBaratas(mesa.filas)[0];

// --- Practica "¿En qué fila va?" con variante -----------------------------------------------------------------

// Explica por qué la fila tocada está bien o mal (textos con **negrita**). volteada: si usaste Dedos al revés.
export function revisarEn(mesa, carta, tocada, { volteada = false } = {}) {
  const v = volteada ? voltear(carta) : carta;
  const nombre = volteada ? `**${carta}** volteado (vale **${v}**)` : `**${carta}**`;
  const correcta = filaPara(mesa, v);
  const { variante, esp } = mesa;
  const r = colocarEn(mesa, carta, { valor: v, elegida: correcta < 0 ? tocada : undefined });
  const puntos = sumaCabezas(todasLlevadas(r));
  const consejoDedos = () => {
    if (variante !== 'dedos' || !sePuedeVoltear(carta)) return '';
    const otra = colocarEn(mesa, carta, { valor: volteada ? carta : voltear(carta), elegida: filaBarata(mesa) });
    const p2 = sumaCabezas(todasLlevadas(otra));
    if (p2 < puntos) return volteada ? ` Sin voltear te llevabas **${p2} 🐮**: no convenía.` : ` Volteado valía **${voltear(carta)}** y te llevabas **${p2} 🐮**: convenía voltear.`;
    return '';
  };
  if (correcta < 0) {
    const baratas = filasMasBaratas(mesa.filas);
    const ok = baratas.includes(tocada);
    const consejo = consejoDedos();
    return { ok: true, baja: true, mejor: ok && !consejo, texto: `${nombre} no cabe en ninguna fila: te llevas la fila ${tocada + 1} (**${puntos} 🐮**).${ok ? ' Era la más barata.' : ` La más barata era la fila **${baratas[0] + 1}**.`}${consejo}` };
  }
  if (tocada === correcta) {
    const ultima = mesa.filas[tocada].at(-1);
    let porque = variante === 'montana' && esp.fila === tocada
      ? `En la montaña las cartas **bajan**: va bajo el ${ultima} (diferencia ${ultima - v}).`
      : `Va detrás del **${ultima}**: es la diferencia más pequeña (${v - ultima}).`;
    if (r.motivo === 'llena') {
      porque += variante === 'vaca' && esp.fila === tocada
        ? ` Pero la **vaca ocupa un puesto**: con ${mesa.filas[tocada].length} cartas y la vaca, la tuya es la 6.ª y te llevas **${puntos} 🐮**.`
        : ` Pero es la **6.ª carta**: te llevas **${puntos} 🐮**.`;
    } else if (puntos) porque += ` La vaca, al saltar, llenó otra fila: te llevas **${puntos} 🐮**.`;
    return { ok: true, mejor: !consejoDedos(), texto: `${porque}${consejoDedos()}` };
  }
  // Por qué no va en la fila tocada
  const ultima = mesa.filas[tocada].at(-1);
  const buena = mesa.filas[correcta].at(-1);
  let porque;
  if (variante === 'paridad' && esp.fila === tocada && v > ultima && ladoDe(v) !== esp.lado) porque = `Esa fila es **${esp.lado}**: el ${v} no entra.`;
  else if (variante === 'montana' && esp.fila === tocada && v > ultima) porque = `En la montaña las cartas **bajan**: tendría que ser menor que el ${ultima}.`;
  else if (variante === 'montana' && esp.fila === correcta) porque = `La montaña está más cerca: ${buena} − ${v} = **${buena - v}**${v > ultima ? `, contra ${v - ultima}` : ''}. En la montaña va si es menor${buena - v === v - ultima ? ', y en empate gana la montaña' : ''}.`;
  else if (v <= ultima) porque = `El ${v} es menor que el **${ultima}**: ahí no cabe (de menor a mayor).`;
  else porque = `Cabe, pero el **${buena}** está más cerca (${Math.abs(v - buena)} contra ${v - ultima}).`;
  return { ok: false, texto: `${porque} Iba en la fila **${correcta + 1}**.${consejoDedos()}` };
}

// ¿La variante importa para esta carta? (para que las preguntas sirvan para aprender la regla)
function importa(mesa, carta) {
  const { variante, esp } = mesa;
  const normal = nuevaMesa(mesa.filas, 'normal');
  if (variante === 'dedos') {
    if (!sePuedeVoltear(carta)) return false;
    const a = sumaCabezas(todasLlevadas(colocarEn(mesa, carta, { elegida: filaBarata(mesa) })));
    const b = sumaCabezas(todasLlevadas(colocarEn(mesa, carta, { valor: voltear(carta), elegida: filaBarata(mesa) })));
    return a !== b;
  }
  const i = filaPara(mesa, carta);
  return i !== filaPara(normal, carta) || i === esp?.fila;
}

// Una pregunta con variante: se arma la mesa jugando cartas al azar con esa regla y se elige una carta que la ponga
// a prueba (3 de cada 4 veces, si aparece una en 40 intentos).
export function nuevaPreguntaEn(azar, variante) {
  const mazo = revolver(Array.from({ length: MAZO }, (_, i) => i + 1), azar);
  let mesa = nuevaMesa(mazo.splice(0, FILAS).map(n => [n]), variante);
  const jugadas = 3 + Math.floor(azar() * 14);
  for (let k = 0; k < jugadas; k++) mesa = colocarEn(mesa, mazo.shift(), { elegida: filaBarata(mesa) }).mesa;
  let carta = mazo[0];
  if (variante !== 'normal' && azar() < 0.75) {
    const buena = mazo.slice(0, 40).find(c => importa(mesa, c));
    if (buena !== undefined) carta = buena;
  }
  return { mesa, carta };
}
