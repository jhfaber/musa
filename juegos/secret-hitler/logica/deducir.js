// Secret Hitler, La Comisión (spec 102): lo que se puede deducir con lo que sabe un jugador.
// Recorre todos los equipos fascistas posibles (Hitler incluido) y les da un peso según lo público: cuántos nein salió
// en cada comisión (los liberales solo ponen ja!), cómo votó cada uno y qué dijeron los investigadores.
// Después se quedan los que no contradicen lo que sabe quien mira (su rol y lo que vio al investigar).
import { malos } from './comision.js';

const Q_NEIN = 0.55;     // qué tan seguido un fascista dentro de una comisión pone nein (para pesar, no es una regla)
const MENTIRA_LIBERAL = 0.03;

const contar = m => { let c = 0; for (; m; m &= m - 1) c++; return c; };
const mascara = lista => lista.reduce((m, j) => m | (1 << j), 0);
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

function combinaciones(n, k) {
  const out = [];
  const ir = (desde, m, quedan) => {
    if (!quedan) { out.push(m); return; }
    for (let j = desde; j <= n - quedan; j++) ir(j + 1, m | (1 << j), quedan - 1);
  };
  ir(0, 0, k);
  return out;
}

// Peso de un equipo de malos según lo público. Los votos se leen como los leería una persona (spec 108): votar nein a
// una comisión que salió limpia, o ja! (desde afuera) a una que sacó nein, suma un poco de sospecha. Nada más: no se
// supone cómo vota la máquina.
const POR_VOTO = { neinALimpia: 1.3, jaASucia: 1.15 };
function peso(m, historial, dichos) {
  let w = 1;
  for (const h of historial) {
    if (h.nein === null) continue;            // rechazada: no se sabe qué tenía
    const cm = mascara(h.comision);
    const dentro = contar(m & cm);
    if (h.nein > dentro) return 0;
    w *= binom(dentro, h.nein) * Q_NEIN ** h.nein * (1 - Q_NEIN) ** (dentro - h.nein);
    for (let j = 0; j < h.votos.length; j++) {
      if (!(m & (1 << j))) continue;
      if (h.nein === 0 && h.votos[j] === false) w *= POR_VOTO.neinALimpia;
      if (h.nein > 0 && h.votos[j] === true && !(cm & (1 << j))) w *= POR_VOTO.jaASucia;
    }
  }
  for (const d of dichos) {
    const esMalo = !!(m & (1 << d.a));
    if (m & (1 << d.quien)) w *= esMalo ? (d.dice === 'liberal' ? 0.9 : 0.1) : 0.5;
    else w *= (d.dice === 'fascista') === esMalo ? 1 : MENTIRA_LIBERAL;
  }
  return w;
}

// Los pesos de todos los equipos solo dependen de lo público: se calculan una vez por estado de la mesa
const memo = new WeakMap();
function publicos(n, historial, dichos) {
  let porDichos = memo.get(historial);
  if (!porDichos) { porDichos = new WeakMap(); memo.set(historial, porDichos); }
  let r = porDichos.get(dichos);
  if (!r) {
    r = combinaciones(n, malos(n)).map(m => ({ m, w: peso(m, historial, dichos) })).filter(x => x.w > 0);
    porDichos.set(dichos, r);
  }
  return r;
}

// v: la vista de un jugador (comision.js). Con publico = true, lo que deduce alguien que no sabe nada secreto
// (cómo ve la mesa a cada uno). Devuelve la probabilidad de ser malo (fascista o Hitler) y de ser Hitler.
export function deducir(v, { publico = false } = {}) {
  const { n, yo } = v;
  let seguros = [], fuera = [];   // malos y liberales que sabe quien mira
  if (!publico) {
    if (v.rol === 'liberal') fuera.push(yo); else seguros.push(yo);
    if (v.rol === 'fascista') {
      seguros = Object.keys(v.conocidos).map(Number);
      fuera = [...Array(n).keys()].filter(j => !(j in v.conocidos));
    }
    for (const [k, b] of Object.entries(v.investigue || {})) (b === 'liberal' ? fuera : seguros).push(Number(k));
  }
  const ms = mascara(seguros), mf = mascara(fuera);
  const mundos = publicos(n, v.historial, v.dichos).filter(x => (x.m & ms) === ms && !(x.m & mf));
  const total = mundos.reduce((s, x) => s + x.w, 0) || 1;
  const malo = Array(n).fill(0), hitler = Array(n).fill(0);
  const muertos = v.vivos.flatMap((x, j) => (x ? [] : [j]));
  for (const { m, w } of mundos) {
    // Hitler es uno de los malos que siguen vivos (si hubieran ejecutado a Hitler, la partida ya habría terminado)
    const candidatos = [];
    for (let j = 0; j < n; j++) if (m & (1 << j)) { malo[j] += w; if (!muertos.includes(j)) candidatos.push(j); }
    const yoHitler = !publico && v.rol === 'hitler';
    if (yoHitler) hitler[yo] += w;
    else if (v.rol === 'fascista' && !publico) { const h = Number(Object.keys(v.conocidos).find(k => v.conocidos[k] === 'hitler')); hitler[h] += w; }
    else candidatos.forEach(j => { hitler[j] += w / candidatos.length; });
  }
  return { malo: malo.map(x => x / total), hitler: hitler.map(x => x / total), mundos, total };
}

// Probabilidad de que una comisión no tenga los malos suficientes para sacar una ley fascista
export function pLimpia(d, comision, req) {
  const cm = mascara(comision);
  let s = 0;
  for (const { m, w } of d.mundos) if (contar(m & cm) < req) s += w;
  return s / d.total;
}

