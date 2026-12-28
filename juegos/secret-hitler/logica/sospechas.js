// Secret Hitler, La Comisión (spec 107): la pantalla de sospechas del modo aprendiz, como funciones puras.
// Solo usa tu vista (lo público más lo que sabes tú): nunca lo que saben los fascistas de la máquina mientras se juega.
// Los textos usan @3 para el nombre del jugador 3 (lo pone la pantalla).
import { TU, vista } from './comision.js';
import { deducir } from './deducir.js';
import { decidirRival } from './rival.js';

const veces = (k, uno, varios) => (k === 1 ? uno : varios.replace('#', k));

// Por qué se sospecha (o se confía) de j, sacado del historial público y de lo que se dijo
export function razones(v, j) {
  const r = [];
  const jugadas = v.historial.filter(h => h.nein !== null);
  const conNein = jugadas.filter(h => h.nein > 0 && h.comision.includes(j)).length;
  const limpias = jugadas.filter(h => h.nein === 0 && h.comision.includes(j)).length;
  const canciller = jugadas.filter(h => h.nein > 0 && h.canciller === j).length;
  const jaAFascista = jugadas.filter(h => h.nein > 0 && h.votos[j] === true && !h.comision.includes(j)).length;
  const neinALimpia = jugadas.filter(h => h.nein === 0 && h.votos[j] === false).length;
  if (conNein) r.push({ peso: 3, texto: `estuvo en ${veces(conNein, 'una comisión', '# comisiones')} donde salió nein` });
  if (canciller) r.push({ peso: 2, texto: `armó ${veces(canciller, 'una comisión', '# comisiones')} donde salió nein` });
  if (jaAFascista) r.push({ peso: 1, texto: `votó ja! a ${veces(jaAFascista, 'una comisión', '# comisiones')} con nein (sin estar adentro)` });
  if (neinALimpia) r.push({ peso: 1, texto: `votó nein a ${veces(neinALimpia, 'una comisión que salió limpia', '# comisiones que salieron limpias')}` });
  if (limpias) r.push({ peso: -1, texto: `estuvo en ${veces(limpias, 'una comisión limpia', '# comisiones limpias')} (0 nein)` });
  for (const d of v.dichos) {
    if (d.a === j) r.push({ peso: d.dice === 'fascista' ? 3 : -1, texto: `@${d.quien} lo investigó y dijo que es ${d.dice}` });
    if (d.quien === j) r.push({ peso: 0, texto: `investigó a @${d.a} y dijo que es ${d.dice}` });
  }
  return r.sort((a, b) => b.peso - a.peso).map(x => x.texto);
}

// Lo que sabes tú de cada uno (sin deducir): tu rol, los tuyos si eres fascista y lo que viste al investigar
function loQueSabes(v, j) {
  if (j === v.yo) return 'tú';
  if (j in v.conocidos) return v.conocidos[j];
  if (v.investigue && j in v.investigue) return `investigado: ${v.investigue[j]}`;
  return null;
}

// Cómo se ve en palabras la jugada que propone la máquina
function enPalabras(a) {
  switch (a.accion) {
    case 'canciller': return `Propón a @${a.canciller} de canciller`;
    case 'comision': return `Arma la comisión con ${a.comision.map(j => `@${j}`).join(', ')}`;
    case 'votar': return `Vota ${a.ja ? 'ja!' : 'nein'}`;
    case 'carta': return `Pon ${a.carta === 'ja' ? 'ja!' : 'nein'} en el sobre`;
    case 'poder': return `Elige a @${a.a}`;
    case 'decir': return `Di que es ${a.dice}`;
    default: return '';
  }
}

// v: tu vista (vista(e, TU)). Si eres fascista, el % es cómo te ve la mesa a cada uno (lo público), y lo que te
// recomienda es lo que haría un liberal en tu lugar (para no delatarte).
export function sospechas(v, { tuTurno = false } = {}) {
  const fascista = v.rol === 'fascista';
  const d = deducir(v, { publico: fascista });
  const ranking = v.vivos.map((vivo, j) => ({
    j, vivo, malo: d.malo[j], hitler: d.hitler[j], sabes: loQueSabes(v, j), razones: razones(v, j)
  })).sort((a, b) => (a.j === v.yo) - (b.j === v.yo) || b.vivo - a.vivo || b.malo - a.malo || b.hitler - a.hitler);
  let recomendacion = null;
  if (tuTurno && v.fase !== 'fin') {
    const comoLiberal = fascista ? { ...v, rol: 'liberal', conocidos: { [v.yo]: 'liberal' } } : v;
    const a = decidirRival({ ...comoLiberal, estilo: 'normal' }, () => 0.5);
    if (!(fascista && (a.accion === 'carta' || a.accion === 'decir'))) {
      recomendacion = { texto: enPalabras(a), por: a.por, comoLiberal: fascista, accion: a };
    }
  }
  const peligroHitler = v.zonaHitler;
  return { ranking, recomendacion, peligroHitler, deLaMesa: fascista };
}

// Al terminar: de quién sospechaba cada rival (los fascistas lo sabían). Antes del final delataría roles.
export function opiniones(e) {
  if (e.fase !== 'fin') return [];
  return e.roles.flatMap((rol, j) => {
    if (j === TU) return [];
    const v = vista(e, j);
    if (rol === 'fascista') return [{ j, rol, sabia: true, top: [] }];
    const d = deducir(v);
    const top = d.malo.map((p, k) => ({ k, p })).filter(x => x.k !== j && e.vivos[x.k]).sort((a, b) => b.p - a.p).slice(0, 3);
    return [{ j, rol, sabia: false, top }];
  });
}
