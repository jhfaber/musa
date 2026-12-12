// Cabo, Practica (specs 074 y 075): cómo juega un rival. Lógica pura con azar inyectado.
// No hace trampa: decide solo con lo que sabe (su memoria y las cartas boca arriba, vía `sabe`); una carta que no
// conoce la estima por el promedio del mazo. A veces se le olvida una de sus cartas, como a una persona.
// Cada decisión lleva su "por qué" (se ve en el modo aprendiz).
import { robar, cambiar, descartar, usarPoder, dejarPoder, cantarCabo, objetivos, lugares, sabe, nombreLugar, mirarParaCambiar, puedePegar, pegar, cerrarPegar, TU } from './mano.js';

export const PROMEDIO = 6.5;   // promedio de las 52 cartas
const OLVIDO = 0.1;

const elegirUno = (lista, azar) => lista[Math.floor(azar() * lista.length)];

// Lo que el rival j cree de su cuadro
function miCuadro(e, j) {
  const todas = lugares(e.cuadros[j]).map(s => ({ s, v: sabe(e, j, j, s) }));
  const conocidas = todas.filter(c => c.v !== undefined);
  const peor = conocidas.reduce((a, c) => !a || c.v > a.v ? c : a, null);
  return {
    todas, conocidas, peor,
    desconocidas: todas.filter(c => c.v === undefined),
    estimada: todas.reduce((t, c) => t + (c.v ?? PROMEDIO), 0)
  };
}

// Juega el turno completo del rival que tiene el turno y devuelve el estado nuevo
export function jugarRival(e0, azar) {
  let e = structuredClone(e0);
  const j = e.turno;
  const n = e.nombres.length;

  // Olvido: a veces pierde de vista una de sus cartas tapadas
  const recordadas = Object.keys(e.memoria[j]).filter(k => k.startsWith(`${j}:`) && !e.cuadros[j][Number(k.split(':')[1])]?.abierta);
  if (recordadas.length && azar() < OLVIDO) delete e.memoria[j][elegirUno(recordadas, azar)];

  const yo = miCuadro(e, j);

  // ¡Cabo! cuando cree que su suma es baja (tras una vuelta, sabiendo casi todo su cuadro)
  const umbral = 5 + azar() * 5;
  if (e.cabo === null && e.turnos >= n && yo.desconocidas.length <= 1 && yo.estimada <= umbral) {
    return cantarCabo(e, `Cree que su suma es de unos ${Math.round(yo.estimada)}, baja para cantar.`);
  }

  // ¿Tomar el descarte? Solo si es bajo y mejora algo que sabe (o es bajísimo y tiene cartas sin ver)
  const arriba = e.descarte.at(-1);
  if (arriba !== undefined && arriba <= 4) {
    if (yo.peor && yo.peor.v > arriba + 1) {
      e = robar(e, 'descarte', azar);
      return cambiar(e, [yo.peor.s], `El ${arriba} del descarte es mejor que su ${yo.peor.v} ${nombreLugar(yo.peor.s)}.`);
    }
    if (arriba <= 2 && yo.desconocidas.length) {
      const s = elegirUno(yo.desconocidas, azar).s;
      e = robar(e, 'descarte', azar);
      return cambiar(e, [s], `Un ${arriba} es muy bajo: lo pone en una carta que no conoce (lo más probable es que sea peor).`);
    }
  }

  // Del mazo
  e = robar(e, 'mazo', azar);
  const v = e.robada.v;
  const grupos = {};
  yo.conocidas.forEach(c => { (grupos[c.v] ??= []).push(c.s); });
  const par = Object.entries(grupos).filter(([x, ss]) => ss.length >= 2 && Number(x) >= 6 && Number(x) > v).sort((a, b) => b[0] - a[0])[0];
  if (par) return cambiar(e, par[1], `Sabe que tiene ${par[1].length} cartas de ${par[0]}: las cambia todas por el ${v}.`);
  if (yo.peor && yo.peor.v > v + 1) return cambiar(e, [yo.peor.s], `El ${v} es mejor que su ${yo.peor.v} ${nombreLugar(yo.peor.s)}.`);
  if (v <= 4 && yo.desconocidas.length) {
    return cambiar(e, [elegirUno(yo.desconocidas, azar).s], `Un ${v} es bajo: lo pone en una carta que no conoce.`);
  }
  e = descartar(e, `El ${v} no le mejora nada.`);
  if (e.fase !== 'poder') return e;
  return usarPoderRival(e, j, azar);
}

function usarPoderRival(e, j, azar) {
  const { tipo } = e.poder;
  const posibles = objetivos(e, tipo);
  if (tipo === 'propia') {
    const sin = posibles.filter(o => sabe(e, j, j, o.lugar) === undefined);
    return sin.length ? usarPoder(e, elegirUno(sin, azar), 'Mira una de sus cartas que no conocía.') : dejarPoder(e);
  }
  if (tipo === 'ajena') {
    const sin = posibles.filter(o => sabe(e, j, o.jugador, o.lugar) === undefined);
    return sin.length ? usarPoder(e, elegirUno(sin, azar), 'Espía una carta de otro para saber qué le conviene cambiar.') : dejarPoder(e);
  }
  // 🏠 Swap mirando: mira primero una carta del otro (la que sabe más baja o, si no sabe ninguna, una al azar) y después decide
  const yo = miCuadro(e, j);
  if (!posibles.length || (yo.peor && yo.peor.v < 6 && !yo.desconocidas.length)) return dejarPoder(e);
  const conocidas = posibles.map(o => ({ ...o, v: sabe(e, j, o.jugador, o.lugar) })).filter(o => o.v !== undefined);
  const objetivo = conocidas.length ? conocidas.reduce((a, o) => (o.v < a.v ? o : a)) : elegirUno(posibles, azar);
  e = mirarParaCambiar(e, { jugador: objetivo.jugador, lugar: objetivo.lugar });
  const { v, jugador, lugar } = e.poder.mirada;
  const de = jugador === TU ? 'tuyo' : `de ${e.nombres[jugador]}`;
  if (yo.peor && yo.peor.v > v + 1) {
    return usarPoder(e, { lugar: yo.peor.s, jugador, lugarAjeno: lugar }, `Miró un ${v} ${de}: lo cambia por su ${yo.peor.v} ${nombreLugar(yo.peor.s)}.`);
  }
  if (v <= 3 && yo.desconocidas.length) {
    return usarPoder(e, { lugar: elegirUno(yo.desconocidas, azar).s, jugador, lugarAjeno: lugar }, `Miró un ${v} ${de}: muy bajo, lo cambia por una carta suya que no conoce.`);
  }
  return dejarPoder(e, `Miró un ${v} ${de}: no le conviene cambiarlo.`);
}

// 🏠 Pegar: después de un descarte, los rivales que recuerdan tener una carta igual la pegan (el más rápido; no siempre
// se dan cuenta). A veces uno se confunde y pega una que no conoce. Si nadie pega, se cierra el momento de pegar.
export function pegarRivales(e, azar) {
  if (e.pegable === null) return e;
  const v = e.pegable;
  const candidatos = [];
  for (let j = 0; j < e.nombres.length; j++) {
    if (j === TU || !puedePegar(e, j)) continue;
    const segura = lugares(e.cuadros[j]).find(s => sabe(e, j, j, s) === v);
    if (segura !== undefined && azar() < 0.8) candidatos.push({ j, s: segura, por: `Recordaba que su carta ${nombreLugar(segura)} es un ${v}.` });
    else {
      const dudosas = lugares(e.cuadros[j]).filter(s => sabe(e, j, j, s) === undefined);
      if (dudosas.length && azar() < 0.04) candidatos.push({ j, s: elegirUno(dudosas, azar), por: 'Creyó acordarse de un número igual… y se arriesgó.' });
    }
  }
  if (!candidatos.length) return cerrarPegar(e);
  const c = elegirUno(candidatos, azar);
  return pegar(e, c.j, c.s, azar, c.por);
}
