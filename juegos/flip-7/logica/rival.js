// Flip 7, Practica (spec 096): cómo juega un rival. Lógica pura con azar inyectado.
// No hace trampa: ve lo mismo que tú (las cartas boca arriba y cuáles quedan por salir), nunca el orden del mazo.
// Cada decisión lleva su "por qué" (se ve en el modo aprendiz).
import { decidir, resolver, opciones, quienActua, probQuemarse, puntos, puedePlantarse, quemaria, etiqueta } from './ronda.js';

// Hasta cuántos puntos sigue pidiendo y cuánto riesgo de quemarse acepta, según su estilo
const ESTILO = {
  prudente: { puntos: 20, riesgo: 0.22 },
  normal: { puntos: 27, riesgo: 0.32 },
  arriesgado: { puntos: 35, riesgo: 0.45 }
};

const quien = (e, j) => (j === 0 ? 'tú' : e.nombres[j]);
const pct = x => `${Math.round(x * 100)}%`;
// Qué tan adelante va j: lo que lleva más lo que tiene en la mesa
const fuerza = (e, j) => e.totales[j] + Math.max(0, puntos(e, j).total);
const mejor = (lista, valor) => lista.reduce((a, x) => (a === null || valor(x) > valor(a) ? x : a), null);
const carta = (e, j, id) => [...e.mesa[j].nums, ...e.mesa[j].mods].find(c => c.id === id);
// Qué tan buena es una carta para quien la tiene (las que restan y el Cero son malas)
function valorCarta(c) {
  if (c.tipo === 'resta') return -c.v;
  if (c.tipo === 'mitad') return -15;
  if (c.especial === 'cero') return -20;
  if (c.especial === 'mala7') return -5;
  return c.v;
}

// ¿Otra o me planto?
export function decidirRival(e, j, azar) {
  const est = ESTILO[e.estilos[j]] ?? ESTILO.normal;
  const p = probQuemarse(e, j);
  const tengo = puntos(e, j).total;
  const faltan = e.reglas.flip - e.mesa[j].nums.length;
  if (!puedePlantarse(e, j)) return { quiere: 'otra', por: 'Tiene el Cero: está obligado a seguir pidiendo.' };
  if (faltan === 1 && p < 0.6) return { quiere: 'otra', por: `Le falta un número para el Flip 7 y el riesgo es de ${pct(p)}.` };
  // Si alguien ya va a ganar la partida, se arriesga más
  const lider = Math.max(...e.juegan.filter(k => k !== j).map(k => fuerza(e, k)));
  const apurado = lider >= e.reglas.meta && e.totales[j] + tengo < lider;
  const umbral = est.puntos * (0.85 + azar() * 0.3);
  if (apurado && p < 0.7) return { quiere: 'otra', por: `Otro ya llega a ${e.reglas.meta}: tiene que arriesgarse (riesgo ${pct(p)}).` };
  if (p > est.riesgo) return { quiere: 'planto', por: `Riesgo de quemarse de ${pct(p)}: mucho para su estilo ${e.estilos[j]}.` };
  if (tengo >= umbral) return { quiere: 'planto', por: `Ya tiene ${tengo} puntos: le bastan.` };
  return { quiere: 'otra', por: `Tiene ${tengo} puntos y el riesgo es de ${pct(p)}: pide otra.` };
}

// Elige qué hacer con la carta pendiente
export function elegirRival(e, azar) {
  const { quien: q, carta: c } = e.pendientes[0];
  const op = opciones(e);
  const otros = op.filter(o => o.j !== undefined && o.j !== q);

  if (c.tipo === 'bono') {
    const rival = mejor(otros, o => fuerza(e, o.j));
    if (e.brutal && rival && fuerza(e, rival.j) > e.totales[q] + puntos(e, q).total)
      return { o: rival, por: `Quien va adelante (${quien(e, rival.j)}) pierde los 15 en vez de sumárselos él.` };
    return { o: { j: q }, por: 'Prefiere sumarse los 15.' };
  }
  if (c.tipo === 'resta' || c.tipo === 'mitad') {
    const o = mejor(otros, o => fuerza(e, o.j) + (e.mesa[o.j].estado === 'quemado' ? -1000 : 0));
    return o ? { o, por: `Se lo da a quien va más adelante (${quien(e, o.j)}).` } : { o: { j: q }, por: 'No hay a quién dárselo.' };
  }
  if (c.accion === 'una') {
    // A quien tenga más riesgo de quemarse con una carta más (y si nadie, a sí mismo si le conviene)
    const o = mejor(otros, o => probQuemarse(e, o.j) * (1 + puntos(e, o.j).total / 20) + azar() * 0.05);
    if (!o) return { o: { j: q }, por: 'Es el único que queda.' };
    return { o, por: `Riesgo de quemarse de ${quien(e, o.j)}: ${pct(probQuemarse(e, o.j))}. Además lo obliga a plantarse.` };
  }
  if (c.accion === 'cuatro') {
    const o = mejor(otros, o => probQuemarse(e, o.j) + fuerza(e, o.j) / 400 + azar() * 0.05);
    if (!o) return { o: { j: q }, por: 'Es el único que queda.' };
    return { o, por: `Cuatro cartas para la fila más peligrosa (${quien(e, o.j)}).` };
  }
  const mios = e.mesa[q].nums;
  if (c.accion === 'roba') {
    // La carta más alta que no lo queme; si no hay, la que menos le duela
    const o = mejor(op, o => {
      const x = carta(e, o.j, o.id);
      return (quemaria(mios, x) ? -100 : 0) + valorCarta(x) + fuerza(e, o.j) / 1000;
    });
    return { o, por: `Le sirve ${etiqueta(carta(e, o.j, o.id))} (de ${quien(e, o.j)}).` };
  }
  if (c.accion === 'bota') {
    // Bota su peor carta mala, o la mejor carta del que va adelante
    const o = mejor(op, o => {
      const x = carta(e, o.j, o.id);
      return o.j === q ? -valorCarta(x) - 3 : valorCarta(x) + fuerza(e, o.j) / 20;
    });
    return { o, por: o.j === q ? 'Se quita de encima una carta que le resta.' : `Le quita la mejor carta a quien va adelante (${quien(e, o.j)}).` };
  }
  // Cambia: lo que gana él (o lo que pierde el que va adelante)
  const o = mejor(op, ({ a, b }) => {
    const x = carta(e, a.j, a.id), y = carta(e, b.j, b.id);
    let v = 0;
    if (a.j === q) v += valorCarta(y) - valorCarta(x) - (quemaria(mios.filter(n => n.id !== x.id), y) ? 100 : 0);
    else if (b.j === q) v += valorCarta(x) - valorCarta(y) - (quemaria(mios.filter(n => n.id !== y.id), x) ? 100 : 0);
    else v += (Math.abs(valorCarta(x) - valorCarta(y))) / 2 - 1;
    return v + azar() * 0.01;
  });
  return { o, por: 'Es el cambio que más le conviene.' };
}

// Un paso del jugador que tiene que actuar (rival o, en las pruebas, también tú)
export function jugarRival(e, azar) {
  const j = quienActua(e);
  if (j === null) return e;
  if (e.pendientes.length) {
    const { o, por } = elegirRival(e, azar);
    return resolver(e, o, azar, por);
  }
  const { quiere, por } = decidirRival(e, j, azar);
  return decidir(e, j, quiere, azar, por);
}
