// Secret Hitler, La Comisión (spec 102): cómo piensan los rivales de la máquina.
// Cada uno recibe solo vista(e, j): su rol, lo que su rol conoce y lo público. Devuelve una acción { accion, ..., por };
// "por" explica la jugada para el modo aprendiz (@3 = el nombre del jugador 3, lo pone la pantalla).
import { META, pendientes, vista, aplicar, TU } from './comision.js';
import { deducir, pLimpia } from './deducir.js';

const pct = x => `${Math.round(x * 100)}%`;
const vivos = v => v.vivos.flatMap((x, j) => (x ? [j] : []));
const ruido = (azar, v) => (azar() - 0.5) * (v.estilo === 'normal' ? 0.08 : 0.14);
const menor = (lista, f) => lista.reduce((a, b) => (f(b) < f(a) ? b : a));
const PELIGRO_HITLER = { confiado: 0.2, normal: 0.15, desconfiado: 0.1 };
const ATREVIDO = { confiado: 0.9, normal: 0.8, desconfiado: 0.65 };     // fascistas: qué tan seguido se arriesgan
// Spec 108: cuánto más que el promedio tiene que sospechar de alguien para que sea "un problema" en la comisión
const MARGEN = { confiado: 0.25, normal: 0.15, desconfiado: 0.08 };

// El voto de quien piensa como liberal (spec 108): aprueba si no hay problemas. Problema = alguien de la comisión
// del que sospecha bastante más que del promedio (nein en comisiones, acusaciones, votos raros) o, desde la ley 8
// fascista, un canciller que puede ser Hitler. Que no lo incluyan no es razón. d: lo que deduce; sinMi: excluirse.
function votoLiberal(v, d, estilo, sinMi = true) {
  const otros = vivos(v).filter(j => !(sinMi && j === v.yo));
  // Desde la ley 8 (specs 109 y 117), el canciller tiene que ser de los que menos pueden ser Hitler (bajo el promedio)
  if (v.zonaHitler && v.canciller !== v.yo) {
    const promedioH = otros.reduce((s, j) => s + d.hitler[j], 0) / otros.length;
    if (d.hitler[v.canciller] > promedioH * (1 - MARGEN[estilo])) {
      return { ja: false, por: `@${v.canciller} puede ser Hitler (${pct(d.hitler[v.canciller])}; el promedio es ${pct(promedioH)})` };
    }
  }
  const promedio = otros.reduce((s, j) => s + d.malo[j], 0) / otros.length;
  const sospechoso = v.comision.filter(j => !(sinMi && j === v.yo))
    .map(j => ({ j, p: d.malo[j] })).sort((a, b) => b.p - a.p)[0];
  const margen = MARGEN[estilo] + (v.rechazos === 2 ? 0.2 : 0);       // con 2 rechazos, otro regala una ley fascista
  if (sospechoso && sospechoso.p > promedio + margen) {
    return { ja: false, por: `@${sospechoso.j} es un problema: ${pct(sospechoso.p)} de ser fascista (el promedio es ${pct(promedio)})` };
  }
  return { ja: true, por: v.rechazos === 2 ? 'otro rechazo sería ley fascista y no hay nada claro en contra' : 'no hay nada en contra: aprueba' };
}

// La comisión que armaría quien mira: el canciller y los que menos sospecha
// El canciller y el presidente van siempre (spec 113): se eligen solo los demás
function mejorComision(v, d, canciller, azar) {
  const fijos = [canciller, v.presidente];
  const otros = vivos(v).filter(j => !fijos.includes(j))
    .map(j => ({ j, s: d.malo[j] + (j === v.yo && v.rol === 'liberal' ? -1 : 0) + ruido(azar, v) }))
    .sort((a, b) => a.s - b.s).slice(0, v.tamano - fijos.length).map(x => x.j);
  return [...fijos, ...otros];
}

// ---------------------------------------------------------------- liberales (y Hitler, que juega como uno)
function liberal(v, azar) {
  const d = deducir(v);
  const peligro = j => (v.zonaHitler ? 2 * d.hitler[j] : 0);
  switch (v.fase) {
    case 'canciller': {
      const c = menor(v.elegibles, j => d.malo[j] + peligro(j) + ruido(azar, v));
      return { accion: 'canciller', canciller: c, por: `@${c} es de los que menos sospecha (${pct(d.malo[c])} de ser fascista)` };
    }
    case 'comision': {
      const com = mejorComision(v, d, v.yo, azar);
      return { accion: 'comision', comision: com, por: `lleva a los que menos sospecha: queda limpia con ${pct(pLimpia(d, com, v.req))}` };
    }
    case 'voto': {
      if (v.rol === 'hitler' && v.canciller === v.yo && v.zonaHitler) return { accion: 'votar', ja: true, por: 'es Hitler y lo hacen canciller' };
      // Hitler no sabe quiénes son los suyos: vota como liberal, pero mira la mesa como la ve cualquiera
      const { ja, por } = votoLiberal(v, v.rol === 'hitler' ? deducir(v, { publico: true }) : d, v.estilo, v.rol !== 'hitler');
      return { accion: 'votar', ja, por };
    }
    case 'poder': {
      if (v.poder === 'investigar') {
        const a = menor(v.objetivos, j => -(d.malo[j] * (1 - d.malo[j]) + d.hitler[j]) + ruido(azar, v));
        return { accion: 'poder', a, por: `es de quien menos seguro está (${pct(d.malo[a])})` };
      }
      if (v.poder === 'especial') {
        const a = menor(v.objetivos, j => d.malo[j] + ruido(azar, v));
        return { accion: 'poder', a, por: `le da la presidencia a quien más confía (${pct(d.malo[a])})` };
      }
      const a = menor(v.objetivos, j => -(2 * d.hitler[j] + d.malo[j]) + ruido(azar, v));
      return { accion: 'poder', a, por: `es el más sospechoso: ${pct(d.malo[a])} fascista, ${pct(d.hitler[a])} Hitler` };
    }
    case 'dicho': {
      const vio = v.investigacion.vio;
      if (v.rol === 'hitler' && vio === 'fascista' && azar() < 0.7) return { accion: 'decir', dice: 'liberal', por: 'Hitler tapa a un fascista' };
      return { accion: 'decir', dice: vio, por: 'dice la verdad' };
    }
    case 'sobre': {
      if (v.rol === 'liberal') return { accion: 'carta', carta: 'ja', por: 'los liberales solo ponen ja!' };
      // Hitler no conoce a los suyos: pone nein a ratos para no delatarse
      const urge = v.liberales === META.liberal - 1 || v.fascistas === META.fascista - 1;
      const p = urge ? 0.95 : v.req === 2 ? 0.65 : (v.estilo === 'desconfiado' ? 0.45 : 0.6);
      const nein = azar() < p;
      return { accion: 'carta', carta: nein ? 'nein' : 'ja', por: nein ? 'Hitler se arriesga con un nein' : 'Hitler pone ja! para ganarse la confianza' };
    }
  }
  throw new Error(`Sin jugada para la fase ${v.fase}`);
}

// ---------------------------------------------------------------- fascistas (conocen a los suyos y a Hitler)
function fascista(v, azar) {
  const d = deducir(v, { publico: true });           // cómo ve la mesa a cada uno
  const malo = j => j in v.conocidos;
  const hitler = Number(Object.keys(v.conocidos).find(k => v.conocidos[k] === 'hitler'));
  const libres = lista => lista.filter(j => !malo(j));
  const confiable = j => d.malo[j] + ruido(azar, v);
  const atrevido = ATREVIDO[v.estilo];
  switch (v.fase) {
    case 'canciller': {
      if (v.zonaHitler && v.elegibles.includes(hitler) && d.malo[hitler] < 0.6) {
        return { accion: 'canciller', canciller: hitler, por: `con ${v.fascistas} leyes fascistas, si aprueban a Hitler ganan` };
      }
      // Antes de la ley 8, Hitler de canciller no sirve: arma comisiones como liberal
      const suyos = v.elegibles.filter(j => malo(j) && (j !== hitler || v.zonaHitler) && d.malo[j] < 0.55);
      if (suyos.length && azar() < atrevido) {
        const c = menor(suyos, confiable);
        return { accion: 'canciller', canciller: c, por: `elige a un fascista que la mesa no sospecha (${pct(d.malo[c])})` };
      }
      const c = menor(libres(v.elegibles).length ? libres(v.elegibles) : v.elegibles, confiable);
      return { accion: 'canciller', canciller: c, por: 'elige a alguien de confianza para no delatarse' };
    }
    case 'comision': {
      const fijos = [v.yo, v.presidente];   // spec 113: el presidente va siempre
      const yaDentro = fijos.filter(malo).length;
      const otrosMalos = vivos(v).filter(j => malo(j) && !fijos.includes(j)).sort((a, b) => confiable(a) - confiable(b));
      const meter = otrosMalos.slice(0, Math.max(0, v.req - yaDentro));
      const resto = libres(vivos(v)).filter(j => !fijos.includes(j)).sort((a, b) => confiable(a) - confiable(b));
      const com = [...fijos, ...meter, ...resto].slice(0, v.tamano);
      return { accion: 'comision', comision: com, por: meter.length ? `mete a otro fascista para llegar a ${v.req} nein` : 'llena con los que la mesa más confía' };
    }
    case 'voto': {
      if (v.zonaHitler && v.canciller === hitler) return { accion: 'votar', ja: true, por: 'Hitler de canciller: si pasa, ganan' };
      // Spec 108: lo que votaría un liberal con lo público es la tapadera; se aparta de ella solo cuando no se nota
      const tapadera = votoLiberal(v, d, v.estilo, false);
      const dentro = v.comision.filter(malo).length;
      if (dentro >= v.req) {
        return tapadera.ja || azar() < 0.4
          ? { accion: 'votar', ja: true, por: `hay ${dentro} fascistas adentro` }
          : { accion: 'votar', ja: false, por: 'la mesa la ve sucia: vota nein como votaría un liberal' };
      }
      if (!tapadera.ja) return { accion: 'votar', ja: false, por: 'es limpia y la mesa ya duda de ella: nein sin llamar la atención' };
      // Al comienzo, un nein a una comisión limpia lo marcaría (y más si es el único): ja!
      const frenar = v.leyes.length > 0 && azar() < (v.rechazos === 2 ? 0.35 : 0.2) * (ATREVIDO[v.estilo] / 0.8);
      return frenar
        ? { accion: 'votar', ja: false, por: 'sabe que es limpia: la frena con un nein (se arriesga a que lo noten)' }
        : { accion: 'votar', ja: true, por: 'es limpia, pero votar nein lo marcaría: ja! como un liberal' };
    }
    case 'sobre': {
      const dentro = v.comision.filter(malo).length;
      if (dentro < v.req) return { accion: 'carta', carta: 'ja', por: `solos no llegan a ${v.req} nein: mejor no delatarse` };
      const urge = v.liberales === META.liberal - 1 || v.fascistas === META.fascista - 1;
      const temprano = v.leyes.length < 2 && v.estilo === 'desconfiado';
      const p = urge ? 1 : dentro > v.req ? 0.6 : temprano ? 0.5 : atrevido;
      const nein = azar() < p;
      return { accion: 'carta', carta: nein ? 'nein' : 'ja', por: nein ? 'pone nein' : 'pone ja! para ganarse la confianza' };
    }
    case 'poder': {
      if (v.poder === 'investigar') {
        const a = menor(libres(v.objetivos).length ? libres(v.objetivos) : v.objetivos, confiable);
        return { accion: 'poder', a, por: 'investiga a un liberal de confianza para poder hundirlo' };
      }
      if (v.poder === 'especial') {
        const suyos = v.objetivos.filter(malo);
        const a = suyos.length ? menor(suyos, confiable) : menor(v.objetivos, confiable);
        return { accion: 'poder', a, por: 'le pasa la presidencia a un fascista' };
      }
      const a = menor(libres(v.objetivos).length ? libres(v.objetivos) : v.objetivos, confiable);
      return { accion: 'poder', a, por: 'ejecuta al liberal en quien más confía la mesa' };
    }
    case 'dicho': {
      const { a, vio } = v.investigacion;
      if (vio === 'fascista') return { accion: 'decir', dice: 'liberal', por: 'tapa a uno de los suyos' };
      const miente = d.malo[a] > 0.2 && azar() < (v.estilo === 'confiado' ? 0.65 : 0.45);
      return { accion: 'decir', dice: miente ? 'fascista' : 'liberal', por: miente ? 'miente para hundir a un liberal' : 'dice la verdad para ganarse la confianza' };
    }
  }
  throw new Error(`Sin jugada para la fase ${v.fase}`);
}

export function decidirRival(v, azar) {
  return v.rol === 'fascista' ? fascista(v, azar) : liberal(v, azar);
}

// Juega todo lo que les toca a los rivales ahora (en voto y sobre, todos a la vez). Con todos = true juega
// también tu asiento (para las pruebas).
export function jugarRivales(e, azar, { todos = false } = {}) {
  for (const j of pendientes(e)) {
    if (!todos && j === TU) continue;
    if (e.fase === 'fin' || !pendientes(e).includes(j)) break;
    e = aplicar(e, j, decidirRival(vista(e, j), azar));
  }
  return e;
}
