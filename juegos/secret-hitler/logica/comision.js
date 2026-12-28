// Secret Hitler, La Comisión (spec 102): las reglas de la guía de papel (documentos/secret-hitler), como funciones puras.
// El estado no se modifica: cada acción devuelve uno nuevo. El azar se inyecta; nada de DOM ni Date.now().
// Fases: canciller → comision → voto → sobre → poder → dicho (solo al investigar), y fin.

export const TU = 0;
export const MIN_JUGADORES = 10;
export const MAX_JUGADORES = 14;
// Cuántos de cada bando (Hitler aparte), como el cuadro de la guía. El equipo fascista (fascistas + Hitler) es
// la mitad menos 1, hacia arriba, como en la caja (spec 110)
export const REPARTO = { 10: [6, 3], 11: [6, 4], 12: [7, 4], 13: [7, 5], 14: [8, 5] };
export const equipoFascista = n => Math.ceil(n / 2) - 1;
export const META = { liberal: 6, fascista: 6 };   // 6 liberales en La Comisión (spec 106)
export const CASILLAS = 10;                     // las del tablero de la comisión; la 11.ª ley va fuera (spec 106)
export const DOS_NEIN = [4, 6, 7];              // leyes en las que hacen falta 2 nein (la 4 desde la spec 117)
export const HITLER_LEY = 8;                    // Hitler canciller gana si se aprueba cuando está en juego la ley 8 o más (specs 109 y 117)
// Poderes por casilla del tablero de la comisión (spec 111), sea la ley liberal o fascista: PODERES[número de la ley].
// Specs 113, 115 y 117: investigar de la 4 a la 8, ejecutar en la 9 y la 10; ninguno antes, ni en la 11, ni en la ley
// del 3.er rechazo. La elección especial ('especial') sigue en el código, pero ya no está en el tablero (spec 117).
export const PODERES = [null, null, null, null, 'investigar', 'investigar', 'investigar', 'investigar', 'investigar', 'ejecutar', 'ejecutar'];
// Cuadro de los poderes que dependen de cuántos juegan (spec 118): casilla → desde cuántos jugadores vale su poder
export const PODER_DESDE = { 4: 11 };
export const poderDe = (ley, n) => (n >= (PODER_DESDE[ley] ?? 0) ? PODERES[ley] ?? null : null);
export const ESTILOS = ['confiado', 'normal', 'desconfiado'];

export const mitad = n => Math.floor(n / 2);
// Tamaño de la comisión para la ley número `ley`: 3, 4, 4, M−1, M−1 y M desde la 6.ª
export const tamano = (ley, n) => (ley <= 5 ? [3, 4, 4, mitad(n) - 1, mitad(n) - 1][ley - 1] : mitad(n));
export const neinPara = ley => (DOS_NEIN.includes(ley) ? 2 : 1);
export const bando = rol => (rol === 'liberal' ? 'liberal' : 'fascista');
export const malos = n => REPARTO[n][1] + 1;

const cuenta = (e, b) => e.leyes.filter(l => l.bando === b).length;
export const liberales = e => cuenta(e, 'liberal');
export const fascistas = e => cuenta(e, 'fascista');
export const vivosLista = e => e.vivos.flatMap((v, j) => (v ? [j] : []));
export const leyQueSigue = e => e.leyes.length + 1;
export const tamanoAhora = e => Math.min(tamano(leyQueSigue(e), e.n), vivosLista(e).length);
export const neinAhora = e => neinPara(leyQueSigue(e));
export const zonaHitler = e => leyQueSigue(e) >= HITLER_LEY;

function barajar(lista, azar) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(azar() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
}

// miRol: 'liberal' | 'fascista' | 'hitler' | null (al azar)
export function nuevaPartida(azar, n, { miRol = null } = {}) {
  if (!REPARTO[n]) throw new Error(`La Comisión es de ${MIN_JUGADORES} a ${MAX_JUGADORES}`);
  const [l, f] = REPARTO[n];
  let roles = barajar([...Array(l).fill('liberal'), ...Array(f).fill('fascista'), 'hitler'], azar);
  if (miRol) {
    const k = roles.indexOf(miRol);
    [roles[TU], roles[k]] = [roles[k], roles[TU]];
    roles = [roles[TU], ...barajar(roles.slice(1), azar)];
  }
  const presidente = Math.floor(azar() * n);
  return {
    n, roles,
    estilos: roles.map(() => ESTILOS[Math.floor(azar() * ESTILOS.length)]),
    vivos: Array(n).fill(true),
    fase: 'canciller',
    presidente, turnoBase: presidente, proximo: null,
    canciller: null, comision: [], votos: Array(n).fill(null), sobre: {},
    ultimos: { presidente: null, canciller: null },
    rechazos: 0,
    leyes: [],            // { bando, nein, porRechazos } en el orden del tablero de la comisión
    historial: [],        // lo público de cada votación: { presidente, canciller, comision, votos, aprobada, nein, ley, req }
    secretos: [],         // las cartas del sobre de cada comisión aprobada (solo para el resumen final)
    sabe: Array.from({ length: n }, () => ({})),   // lo que vio cada uno al investigar
    investigados: [], dichos: [],                   // dichos: { quien, a, dice }
    poder: null, investigacion: null,
    fin: null,
    eventos: [{ tipo: 'inicio', presidente }]
  };
}

export function elegibles(e) {
  return vivosLista(e).filter(j => j !== e.presidente && j !== e.ultimos.presidente && j !== e.ultimos.canciller);
}

// Quiénes tienen que actuar ahora (en voto y sobre actúan varios a la vez)
export function pendientes(e) {
  switch (e.fase) {
    case 'canciller': case 'poder': return [e.presidente];
    case 'comision': return [e.canciller];
    case 'voto': return vivosLista(e).filter(j => e.votos[j] === null);
    case 'sobre': return e.comision.filter(j => !(j in e.sobre));
    case 'dicho': return [e.investigacion.quien];
    default: return [];
  }
}

const evento = (e, ev) => ({ ...e, eventos: [...e.eventos, ev] });
function exigir(cond, texto) { if (!cond) throw new Error(texto); }
function turno(e, j, fase) {
  exigir(e.fase === fase, `No es la fase de ${fase}`);
  exigir(pendientes(e).includes(j), 'No te toca');
}

function terminar(e, ganador, motivo) {
  return evento({ ...e, fase: 'fin', fin: { ganador, motivo } }, { tipo: 'fin', ganador, motivo });
}

function siguienteVivo(e, desde) {
  for (let k = 1; k <= e.n; k++) {
    const j = (desde + k) % e.n;
    if (e.vivos[j]) return j;
  }
  return desde;
}

// La presidencia pasa: a quien eligió la elección especial o, si no, a la izquierda del último presidente de turno
function nuevaRonda(e) {
  let turnoBase = e.turnoBase, presidente;
  if (e.proximo !== null) presidente = e.proximo;
  else { turnoBase = siguienteVivo(e, turnoBase); presidente = turnoBase; }
  return evento({
    ...e, fase: 'canciller', presidente, turnoBase, proximo: null,
    canciller: null, comision: [], votos: Array(e.n).fill(null), sobre: {}, poder: null, investigacion: null
  }, { tipo: 'presidente', presidente });
}

function ponerLey(e, ley) {
  e = evento({ ...e, leyes: [...e.leyes, ley], rechazos: 0 }, { tipo: 'ley', ...ley, numero: e.leyes.length + 1 });
  if (liberales(e) >= META.liberal) return terminar(e, 'liberal', 'leyes');
  if (fascistas(e) >= META.fascista) return terminar(e, 'fascista', 'leyes');
  return e;
}

export function elegirCanciller(e, j, c, por = null) {
  turno(e, j, 'canciller');
  exigir(elegibles(e).includes(c), 'Ese jugador no puede ser canciller');
  return evento({ ...e, fase: 'comision', canciller: c }, { tipo: 'canciller', presidente: j, canciller: c, por });
}

export function armarComision(e, j, lista, por = null) {
  turno(e, j, 'comision');
  const set = new Set(lista);
  exigir(set.size === lista.length && lista.length === tamanoAhora(e), `La comisión es de ${tamanoAhora(e)}`);
  exigir(set.has(e.canciller), 'El canciller va siempre');
  exigir(set.has(e.presidente), 'El presidente va siempre');   // spec 113
  exigir(lista.every(k => e.vivos[k]), 'Solo van los vivos');
  return evento({ ...e, fase: 'voto', comision: [...lista].sort((a, b) => a - b) },
    { tipo: 'comision', canciller: j, comision: [...lista].sort((a, b) => a - b), por });
}

export function votar(e, j, ja, por = null) {
  turno(e, j, 'voto');
  const votos = [...e.votos];
  votos[j] = !!ja;
  e = { ...e, votos };
  if (por) e = evento(e, { tipo: 'razon', jugador: j, por });
  if (pendientes(e).length) return e;
  const si = votos.filter(v => v === true).length;
  const aprobada = si > vivosLista(e).length / 2;
  const registro = {
    presidente: e.presidente, canciller: e.canciller, comision: e.comision, votos,
    aprobada, nein: null, ley: null, req: neinAhora(e), enZona: zonaHitler(e)
  };
  e = evento({ ...e, historial: [...e.historial, registro] }, { tipo: 'votos', votos, aprobada, si, no: vivosLista(e).length - si });
  if (!aprobada) {
    const rechazos = e.rechazos + 1;
    e = { ...e, rechazos };
    if (rechazos < 3) return nuevaRonda(e);
    e = evento({ ...e, ultimos: { presidente: null, canciller: null } }, { tipo: 'caos' });
    e = ponerLey(e, { bando: 'fascista', nein: null, porRechazos: true });
    return e.fin ? e : nuevaRonda(e);
  }
  e = { ...e, ultimos: { presidente: e.presidente, canciller: e.canciller } };
  if (zonaHitler(e) && e.roles[e.canciller] === 'hitler') return terminar(e, 'fascista', 'hitler');
  return { ...e, fase: 'sobre', sobre: {} };
}

export function ponerCarta(e, j, carta, por = null) {
  turno(e, j, 'sobre');
  exigir(carta === 'ja' || carta === 'nein', 'Carta ja o nein');
  exigir(carta === 'ja' || e.roles[j] !== 'liberal', 'Los liberales solo ponen ja!');
  const sobre = { ...e.sobre, [j]: carta };
  e = { ...e, sobre };
  if (por) e = evento(e, { tipo: 'razon', jugador: j, por, secreto: true });
  if (pendientes(e).length) return e;
  const nein = Object.values(sobre).filter(c => c === 'nein').length;
  const req = neinAhora(e);
  const ley = { bando: nein >= req ? 'fascista' : 'liberal', nein, porRechazos: false };
  const historial = [...e.historial];
  historial[historial.length - 1] = { ...historial[historial.length - 1], nein, ley: ley.bando };
  e = { ...e, historial, secretos: [...e.secretos, { ronda: historial.length - 1, cartas: sobre }] };
  e = ponerLey(e, ley);
  if (e.fin) return e;
  const poder = poderDe(e.leyes.length, e.n);
  if (poder) return evento({ ...e, fase: 'poder', poder }, { tipo: 'poder', poder, presidente: e.presidente });
  return nuevaRonda(e);
}

export function objetivos(e) {
  if (e.fase !== 'poder') return [];
  const otros = vivosLista(e).filter(j => j !== e.presidente);
  return e.poder === 'investigar' ? otros.filter(j => !e.investigados.includes(j)) : otros;
}

export function usarPoder(e, j, a, por = null) {
  turno(e, j, 'poder');
  exigir(objetivos(e).includes(a), 'No se puede elegir a ese jugador');
  if (e.poder === 'investigar') {
    const sabe = e.sabe.map((s, k) => (k === j ? { ...s, [a]: bando(e.roles[a]) } : s));
    return evento({ ...e, sabe, investigados: [...e.investigados, a], fase: 'dicho', investigacion: { quien: j, a } },
      { tipo: 'investiga', quien: j, a, por });
  }
  if (e.poder === 'especial') {
    return nuevaRonda(evento({ ...e, proximo: a }, { tipo: 'especial', quien: j, a, por }));
  }
  const vivos = e.vivos.map((v, k) => (k === a ? false : v));
  e = evento({ ...e, vivos }, { tipo: 'ejecuta', quien: j, a, hitler: e.roles[a] === 'hitler', por });
  if (e.roles[a] === 'hitler') return terminar(e, 'liberal', 'ejecutado');
  return nuevaRonda(e);
}

// Lo que dice quien investigó (puede mentir)
export function decir(e, j, dice, por = null) {
  turno(e, j, 'dicho');
  exigir(dice === 'liberal' || dice === 'fascista', 'Dice liberal o fascista');
  const d = { quien: j, a: e.investigacion.a, dice };
  return nuevaRonda(evento({ ...e, dichos: [...e.dichos, d] }, { tipo: 'dice', ...d, por }));
}

// Lo que sabe el jugador j en la mesa: lo único que reciben los rivales. Nada de roles ajenos (salvo lo que su rol
// conoce), ni votos ajenos antes de revelarlos, ni las cartas del sobre.
export function vista(e, j) {
  const rol = e.roles[j];
  const conocidos = { [j]: rol };
  if (rol === 'fascista') e.roles.forEach((r, k) => { if (r !== 'liberal') conocidos[k] = r; });
  return {
    yo: j, rol, estilo: e.estilos[j], n: e.n, conocidos, investigue: e.sabe[j],
    fase: e.fase, presidente: e.presidente, canciller: e.canciller, comision: e.comision,
    miVoto: e.votos[j], vivos: e.vivos, ultimos: e.ultimos, rechazos: e.rechazos,
    leyes: e.leyes, liberales: liberales(e), fascistas: fascistas(e), zonaHitler: zonaHitler(e),
    historial: e.historial, dichos: e.dichos, investigados: e.investigados,
    poder: e.poder, investigacion: e.investigacion && e.investigacion.quien === j ? { ...e.investigacion, vio: e.sabe[j][e.investigacion.a] } : null,
    tamano: tamanoAhora(e), req: neinAhora(e), elegibles: e.fase === 'canciller' ? elegibles(e) : [],
    objetivos: objetivos(e)
  };
}

// Aplica la acción que devuelve un rival (o la tuya): { accion, ... }
export function aplicar(e, j, a) {
  switch (a.accion) {
    case 'canciller': return elegirCanciller(e, j, a.canciller, a.por);
    case 'comision': return armarComision(e, j, a.comision, a.por);
    case 'votar': return votar(e, j, a.ja, a.por);
    case 'carta': return ponerCarta(e, j, a.carta, a.por);
    case 'poder': return usarPoder(e, j, a.a, a.por);
    case 'decir': return decir(e, j, a.dice, a.por);
    default: throw new Error(`Acción desconocida: ${a.accion}`);
  }
}
