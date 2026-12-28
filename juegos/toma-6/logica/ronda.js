// Toma 6, Practica "Ronda" (specs 061 y 065): una ronda de 10 cartas contra rivales que juegan solos, con o sin una
// carta de fans (Par/Impar, Montaña, Vaca, Dedos al revés). Lógica pura: sin DOM ni Date.now(); el azar se inyecta.
// Nada cambia lo que recibe: siempre devuelve estados nuevos.
// El turno se resuelve paso a paso (colocarSiguiente) para que la pantalla pueda mostrar cada carta y, si tu carta
// es más baja que todas, preguntarte qué fila llevarte justo en ese momento (con las filas como estén entonces).
import { MAZO, FILAS, sumaCabezas, revolver } from './filas.js';
import { nuevaMesa, filaPara, colocarEn, limite, todasLlevadas, filaBarata, voltear, sePuedeVoltear } from './variantes.js';

export const MANO = 10;
export const NOMBRES = ['Ana', 'Beto', 'Caro', 'Dani', 'Eva'];
export const MIN_RIVALES = 2;
export const MAX_RIVALES = 5;
export const TU = 0;   // el jugador 0 eres tú

// La mesa de un estado (los estados de las pruebas viejas no traen variante: son "normal")
const mesaDe = e => ({ variante: e.variante ?? 'normal', filas: e.filas, esp: e.esp ?? null });

export function nuevaRonda(azar, rivales = 3, variante = 'normal') {
  const n = Math.min(MAX_RIVALES, Math.max(MIN_RIVALES, rivales));
  const mazo = revolver(Array.from({ length: MAZO }, (_, i) => i + 1), azar);
  const mesa = nuevaMesa(mazo.splice(0, FILAS).map(c => [c]), variante);
  const manos = Array.from({ length: n + 1 }, () => mazo.splice(0, MANO).sort((a, b) => a - b));
  return {
    ...mesa, manos, nombres: ['Tú', ...NOMBRES.slice(0, n)], cabezas: Array(n + 1).fill(0), turno: 0, fin: false,
    dedos: Array(n + 1).fill(variante === 'dedos')   // a quién le queda su carta «Dedos al revés»
  };
}

// Lo que costaría poner una carta (con valor v) ahora mismo, como si fuera la única jugada (lo que calcula un rival)
function costo(mesa, carta, v = carta) {
  const i = filaPara(mesa, v);
  const r = colocarEn(mesa, carta, { valor: v, elegida: i < 0 ? filaBarata(mesa) : undefined });
  const cabezas = sumaCabezas(todasLlevadas(r));
  if (r.motivo !== 'normal') return { cabezas, largo: 1, hueco: 0 };
  return { cabezas, largo: mesa.filas[i].length + 1 + (limite(mesa, i) < 5 ? 1 : 0), hueco: Math.abs(v - mesa.filas[i].at(-1)) };
}
const puntaje = c => c.cabezas * 10 + c.largo * 2 + c.hueco / 15;

// Cómo juega un rival: evita llevarse cabezas, prefiere filas cortas y cartas pegadas a la última (menos se le
// pueden meter delante). Con «Dedos al revés» la usa si le evita llevarse cabezas. A veces (1 de cada 5) juega una
// carta cualquiera: así se equivoca como una persona. Devuelve { carta, voltea }.
export function eligeJugadaRival(mesaOFilas, mano, azar, { dedos = false } = {}) {
  const mesa = Array.isArray(mesaOFilas) ? nuevaMesa(mesaOFilas) : mesaOFilas;
  if (azar() < 0.2) return { carta: mano[Math.floor(azar() * mano.length)], voltea: false };
  let mejor = { carta: mano[0], voltea: false }, puntos = Infinity;
  for (const carta of mano) {
    const c = costo(mesa, carta);
    if (puntaje(c) < puntos) { puntos = puntaje(c); mejor = { carta, voltea: false }; }
    if (dedos && sePuedeVoltear(carta)) {
      const cv = costo(mesa, carta, voltear(carta));
      if (cv.cabezas < c.cabezas && puntaje(cv) < puntos) { puntos = puntaje(cv); mejor = { carta, voltea: true }; }
    }
  }
  return mejor;
}
export const eligeRival = (mesaOFilas, mano, azar) => eligeJugadaRival(mesaOFilas, mano, azar).carta;

// Empieza un turno: tú juegas "tuya" (volteada si usas Dedos al revés), cada rival elige la suya, salen de las manos y
// quedan ordenadas por el valor con que juegan; si dos valen lo mismo por un volteo, va primero el que volteó.
export function empezarTurno(estado, tuya, azar, { voltea = false } = {}) {
  if (!estado.manos[TU].includes(tuya)) throw new Error(`No tienes el ${tuya}`);
  const mesa = mesaDe(estado);
  const dedos = estado.dedos ?? estado.manos.map(() => false);
  if (voltea && (!dedos[TU] || !sePuedeVoltear(tuya))) throw new Error('No puedes voltear esa carta');
  const jugadas = estado.manos.map((mano, j) => {
    const { carta, voltea: v } = j === TU ? { carta: tuya, voltea } : eligeJugadaRival(mesa, mano, azar, { dedos: dedos[j] });
    return { jugador: j, carta, valor: v ? voltear(carta) : carta, volteo: v };
  });
  const manos = estado.manos.map((mano, j) => mano.filter(c => c !== jugadas[j].carta));
  return {
    ...estado, manos,
    dedos: dedos.map((d, j) => d && !jugadas[j].volteo),
    inicio: { ...mesa, filas: mesa.filas.map(f => [...f]) },
    pendientes: [...jugadas].sort((a, b) => a.valor - b.valor || b.volteo - a.volteo),
    pasos: [], pide: false
  };
}

// Coloca la siguiente carta pendiente. Si es tuya y más baja que todas, devuelve pide: true hasta que llegue "eleccion".
export function colocarSiguiente(turno, eleccion) {
  const [siguiente, ...resto] = turno.pendientes;
  if (!siguiente) return turno;
  const mesa = mesaDe(turno);
  const valor = siguiente.valor ?? siguiente.carta;
  const baja = filaPara(mesa, valor) < 0;
  if (baja && siguiente.jugador === TU && eleccion === undefined) return { ...turno, pide: true };
  const fila = baja ? (siguiente.jugador === TU ? eleccion : filaBarata(mesa)) : undefined;
  const r = colocarEn(mesa, siguiente.carta, { valor, elegida: fila });
  const cabezas = [...turno.cabezas];
  cabezas[siguiente.jugador] += sumaCabezas(todasLlevadas(r));
  const paso = { ...siguiente, valor, fila: r.fila, llevadas: r.llevadas, extra: r.extra, motivo: r.motivo, mov: r.mov };
  const nuevo = { ...turno, filas: r.mesa.filas, esp: r.mesa.esp, cabezas, pendientes: resto, pasos: [...turno.pasos, paso], pide: false };
  if (!resto.length) {
    nuevo.turno = turno.turno + 1;
    nuevo.fin = nuevo.manos[TU].length === 0;
    nuevo.resumen = explicar(nuevo);
  }
  return nuevo;
}

const lista = nombres => nombres.length < 2 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;
const llevo = p => sumaCabezas([...p.llevadas, ...(p.extra ?? []).flatMap(e => e.llevadas)]);

// Qué pasó en el turno, contado desde tu carta (textos con **negrita**)
export function explicar(turno) {
  const { pasos, nombres } = turno;
  const inicio = Array.isArray(turno.inicio) ? nuevaMesa(turno.inicio) : turno.inicio;
  const mio = pasos.find(p => p.jugador === TU);
  const k = pasos.indexOf(mio);
  const valor = mio.valor ?? mio.carta;
  const tuCarta = mio.volteo ? `**${mio.carta}** (volteado, **${valor}**)` : `**${mio.carta}**`;
  const antes = pasos.slice(0, k).filter(p => p.fila === mio.fila && p.motivo !== 'baja');
  const puntos = llevo(mio);
  let texto;
  if (mio.motivo === 'baja') {
    texto = `Tu ${tuCarta} era más baja que todas: te llevaste la fila ${mio.fila + 1} (**${puntos} 🐮**).`;
  } else {
    const plan = filaPara(inicio, valor);
    const detras = plan >= 0 ? inicio.filas[plan].at(-1) : null;
    const meten = pasos.slice(0, k).filter(p => p.fila === mio.fila || p.fila === plan);
    const cambio = meten.length > 0 && (plan !== mio.fila || antes.length > 0);
    if (mio.motivo === 'llena') {
      texto = cambio && detras !== null
        ? `Tu ${tuCarta} iba detrás del ${detras}, pero ${lista(meten.map(p => `${nombres[p.jugador]} jugó el ${p.carta}`))} antes: fue tu **6.ª carta** y te llevaste **${puntos} 🐮**.`
        : `Tu ${tuCarta} fue la **6.ª carta** de la fila ${mio.fila + 1}: te llevaste **${puntos} 🐮**.`;
    } else {
      const ultimaAntes = pasos[k - 1]?.fila === mio.fila ? pasos[k - 1].carta : null;
      texto = cambio && ultimaAntes !== null && detras !== ultimaAntes
        ? `Tu ${tuCarta} quedó detrás del ${ultimaAntes} de ${nombres[pasos[k - 1].jugador]}.`
        : `Tu ${tuCarta} fue a la fila ${mio.fila + 1}.`;
      texto += puntos ? ` La vaca saltó y te llevaste **${puntos} 🐮**.` : ' Sin cabezas.';
    }
  }
  const volteos = pasos.filter(p => p.jugador !== TU && p.volteo);
  if (volteos.length) texto += ' ' + volteos.map(p => `${nombres[p.jugador]} volteó su ${p.carta}: jugó un **${p.valor}**.`).join(' ');
  const otros = pasos.filter(p => p.jugador !== TU && llevo(p));
  if (otros.length) texto += ' ' + otros.map(p => `${nombres[p.jugador]} se llevó **${llevo(p)} 🐮**${p.motivo === 'baja' ? ' (carta baja)' : ''}.`).join(' ');
  const movs = pasos.filter(p => p.mov).map(p => p.mov);
  if (movs.length) texto += ' ' + movs.join(' ');
  return texto;
}

// Quién ganó la ronda: el o los que tienen menos cabezas
export function ganadores(estado) {
  const minimo = Math.min(...estado.cabezas);
  return estado.cabezas.flatMap((c, j) => (c === minimo ? [j] : []));
}
