// Rivales de la máquina de Virus! (spec 101). Solo miran lo público (los cuerpos y cuántas cartas tiene cada uno) y
// su propia mano; nunca el mazo ni las manos de otros. El azar se inyecta.
import {
  TU, jugar, descartar, pasar, responderTraje, redirigir, otrosObjetivos, todasLasJugadas, efecto, sanos, inmune,
  quienActua, victimas
} from './partida.js';

// Cada rival está más o menos pendiente de quién va ganando (se repite si hay más de 3 rivales)
const ATENCION = [0.75, 0.5, 0.3];
export const atencion = j => ATENCION[(j - 1) % ATENCION.length];
export const ESTILO = j => ({ 0.75: 'atento', 0.5: 'normal', 0.3: 'despistado' })[atencion(j)];

// Lo que vale un cuerpo: órganos sanos, protegidos y qué tan cerca está de ganar
export function valor(cuerpo, meta) {
  let v = 0;
  for (const s of cuerpo) v += s.organo.color === 'bionico' ? 18 : inmune(s) ? 24 : s.meds.length ? 15 : s.virus.length ? 4 : 10;
  const h = sanos(cuerpo);
  if (h >= meta) return 1000;
  if (h === meta - 1) v += 12;
  return v;
}

// Puntaje de una jugada para j y la razón (para el modo aprendiz)
export function puntuar(e, j, jug, atento) {
  const carta = e.manos[j].find(c => c.id === jug.id);
  const antes = e.cuerpos.map(c => valor(c, e.meta));
  const lider = (vals) => Math.max(...vals.filter((_, p) => p !== j));
  if (jug.k === 'guante') {
    const amenaza = e.cuerpos.some((c, p) => p !== j && sanos(c) >= e.meta - 1 && e.manos[p].length);
    return { s: amenaza ? 9 : -1, por: 'alguien está a un órgano de ganar: que bote la mano' };
  }
  if (jug.k === 'segunda') return { s: e.manos[jug.p].length >= 3 && e.manos[j].length <= 2 ? 1.5 : 0.2, por: 'cambia su mano por una más llena' };
  if (jug.k === 'horas') return { s: e.manos[j].length >= 2 ? 3 : 0, por: 'quiere jugar varias cartas en el mismo turno' };
  const r = efecto(e, j, jug, carta);
  const despues = r.cuerpos.map(c => valor(c, e.meta));
  const mio = despues[j] - antes[j];
  if (despues[j] >= 1000) return { s: 10000, por: 'con esto completa su cuerpo' };
  if (e.cuerpos.some((_, p) => p !== j && despues[p] >= 1000)) return { s: -10000, por: '' };
  let s, por;
  if (atento) {
    const freno = lider(antes) - lider(despues);
    s = mio + 0.5 * freno;
    const amenazado = e.cuerpos.findIndex((c, p) => p !== j && antes[p] > despues[p] && sanos(c) >= e.meta - 1);
    por = amenazado >= 0 ? `${amenazado === TU ? 'tú estabas' : `${e.nombres[amenazado]} estaba`} a un órgano de ganar: hay que frenar${amenazado === TU ? 'te' : 'la'}` : mio > 0 ? 'mejora su cuerpo' : 'le baja el ritmo al que va mejor';
  } else {
    let dano = 0;
    for (let p = 0; p < e.n; p++) if (p !== j) dano += Math.max(0, antes[p] - despues[p]);
    s = mio + 0.35 * dano;
    por = mio > 0 ? 'mejora su cuerpo' : 'molesta a cualquiera, sin mirar quién va ganando';
  }
  if (mio > 0 && jug.k === 'medicina') por = 'protege su cuerpo';
  return { s, por };
}

// Decide y hace lo que le toque al rival que actúa ahora (turno, Traje o nuevo objetivo)
export function jugarRival(e, azar, { tambienTu = false } = {}) {
  const j = quienActua(e);
  if (j === null || (j === TU && !tambienTu)) return e;
  if (e.espera?.tipo === 'traje') return responderTraje(e, usaTraje(e, j), azar);
  const atento = azar() < atencion(j);
  if (e.espera?.tipo === 'otro') {
    const ops = otrosObjetivos(e).map(jug => ({ jug, ...puntuar({ ...e, manos: e.manos.map((m, p) => p === j ? [...m, e.enJuego.carta] : m) }, j, jug, atento) }));
    ops.sort((a, b) => b.s - a.s);
    return redirigir(e, ops[0].jug, azar);
  }
  let mejor = null;
  for (const jug of todasLasJugadas(e, j)) {
    const p = puntuar(e, j, jug, atento);
    p.s += azar() * 1.5;
    if (!mejor || p.s > mejor.s) mejor = { jug, ...p };
  }
  if (e.extra) return mejor && mejor.s > 0.6 ? jugar(e, j, mejor.jug, azar, mejor.por) : pasar(e, azar);
  if (mejor && mejor.s > 0.6) return jugar(e, j, mejor.jug, azar, mejor.por);
  // Nada vale la pena: bota lo que no le sirve (el Traje se guarda)
  const util = new Map(e.manos[j].map(c => [c.id, -Infinity]));
  for (const jug of todasLasJugadas(e, j)) util.set(jug.id, Math.max(util.get(jug.id), puntuar(e, j, jug, atento).s));
  let fuera = e.manos[j].filter(c => c.trat !== 'traje' && util.get(c.id) <= 0.6).map(c => c.id);
  if (!fuera.length) {
    const resto = e.manos[j].filter(c => c.trat !== 'traje');
    fuera = [(resto.length ? resto : e.manos[j]).reduce((a, b) => (util.get(a.id) <= util.get(b.id) ? a : b)).id];
  }
  return descartar(e, j, fuera, azar, 'bota lo que no le sirve ahora');
}

// Usa el Traje si la carta le hace daño de verdad
function usaTraje(e, j) {
  const { jug, carta } = e.enJuego;
  if (jug.k === 'guante' || jug.k === 'segunda') return e.manos[j].length >= 2;
  if (!victimas(e, e.turno, jug).includes(j)) return false;
  const r = efecto(e, e.turno, jug, carta, e.enJuego.excluir);
  return valor(r.cuerpos[j], e.meta) < valor(e.cuerpos[j], e.meta);
}
