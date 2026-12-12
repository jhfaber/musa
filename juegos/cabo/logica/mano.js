// Cabo, Practica (specs 074 y 075): una mano y la partida hasta 100. Lógica pura: sin DOM ni Date.now(); el azar se inyecta
// y nada cambia lo que recibe (cada acción devuelve un estado nuevo).
//
// Cada jugador tiene su cuadro: un arreglo de lugares (0-1 arriba, 2-3 abajo). Un lugar es { v, abierta } o null
// (hueco que dejó un cambio múltiple: el cuadro no se mueve). Cada jugador tiene también su memoria: lo que sabe de
// cada lugar ("jugador:lugar" → valor). La memoria siempre dice la verdad: cuando una carta se mueve, se mueve con
// ella; cuando sale, se borra. Los rivales deciden solo con su memoria (rival.js).
//
// "numeros" son los números del Reglamento (bloque "numeros" de reglas.json): castigo, limite, justo, baja_a,
// kamikaze { mano, otros } y poderes { "7": "propia" | "ajena" | "cambio", ... }.
//
// Reglas de la casa (spec 075): el Spy (ajena) se muestra a todos; el Swap (cambio) primero mira la carta del otro y
// después decide; y después de cada descarte se puede "pegar" una carta del mismo número (una sola persona; si se
// equivoca, la carta queda a la vista de todos en su sitio y roba 1 de castigo).

export const TU = 0;
export const NOMBRES = ['Ana', 'Beto', 'Caro'];
export const MIN_JUGADORES = 2;
export const MAX_JUGADORES = 4;
export const ABAJO = [2, 3];   // las dos que se miran al empezar

const copia = e => structuredClone(e);
const clave = (j, s) => `${j}:${s}`;

export function nuevoMazo() {
  const m = [0, 0, 13, 13];
  for (let v = 1; v <= 12; v++) m.push(v, v, v, v);
  return m;
}

export function revolver(cartas, azar) {
  const a = [...cartas];
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(azar() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
}

export const poderDe = (numeros, v) => numeros.poderes[String(v)] ?? null;
export const lugares = cuadro => cuadro.map((c, s) => c ? s : -1).filter(s => s >= 0);
export const suma = cuadro => cuadro.reduce((t, c) => t + (c ? c.v : 0), 0);

// Lo que el jugador "quien" sabe de la carta en (j, s): el valor o undefined
export function sabe(e, quien, j, s) {
  const c = e.cuadros[j][s];
  if (!c) return undefined;
  if (c.abierta) return c.v;
  return e.memoria[quien][clave(j, s)];
}

export function nuevaPartida(azar, jugadores, numeros) {
  const n = Math.min(MAX_JUGADORES, Math.max(MIN_JUGADORES, jugadores));
  const base = {
    numeros, nombres: ['Tú', ...NOMBRES.slice(0, n - 1)],
    totales: Array(n).fill(0), bajo50: Array(n).fill(false), numeroMano: 0, finPartida: false
  };
  return repartir(base, azar);
}

export function otraMano(e, azar) {
  if (e.finPartida) throw new Error('La partida ya terminó');
  return repartir({ ...copia(e), numeroMano: e.numeroMano + 1 }, azar);
}

function repartir(base, azar) {
  const n = base.nombres.length;
  const mazo = revolver(nuevoMazo(), azar);
  const cuadros = Array.from({ length: n }, () => mazo.splice(0, 4).map(v => ({ v, abierta: false })));
  const memoria = Array.from({ length: n }, (_, j) => Object.fromEntries(ABAJO.map(s => [clave(j, s), cuadros[j][s].v])));
  const descarte = [mazo.pop()];
  return {
    ...base, cuadros, memoria, mazo, descarte,
    turno: base.numeroMano % n, fase: 'robar', robada: null, poder: null,
    cabo: null, quedan: null, turnos: 0, mirando: true, log: [], fin: null, visto: null, pegable: null, descarto: false
  };
}

// Ya miraste tus dos cartas de abajo (la pantalla las tapa)
export const listo = e => ({ ...copia(e), mirando: false });

const anotar = (e, jugador, texto, por = '') => { e.log.push({ jugador, texto, por }); };

export function cantarCabo(e, por = '') {
  if (e.fase !== 'robar' || e.cabo !== null) throw new Error('Ahora no se puede cantar Cabo');
  const r = copia(e);
  r.cabo = r.turno;
  r.pegable = null;
  r.quedan = r.nombres.length - 1;
  anotar(r, r.turno, 'cantó «¡Cabo!»', por);
  return siguiente(r);
}

export function robar(e, de, azar, por = '') {
  if (e.fase !== 'robar') throw new Error('Ahora no se roba');
  const r = copia(e);
  r.visto = null;
  r.pegable = null;   // empieza el turno: ya no se puede pegar
  if (de === 'descarte') {
    if (!r.descarte.length) throw new Error('El descarte está vacío');
    r.robada = { v: r.descarte.pop(), de };
  } else {
    if (!r.mazo.length) r.mazo = revolver(r.descarte.splice(0, r.descarte.length - 1), azar);
    if (!r.mazo.length) return terminar(r);   // no queda nada que robar (casi imposible): se cuenta así
    r.robada = { v: r.mazo.pop(), de: 'mazo' };
  }
  r.fase = 'decidir';
  r.porRobo = por;
  return r;
}

// Cambia la robada por uno o varios lugares propios. Si son varios y no todos iguales, quedan boca arriba en su sitio
// y la robada va a un lugar nuevo (una carta más).
export function cambiar(e, elegidos, por = '') {
  if (e.fase !== 'decidir') throw new Error('No tienes carta robada');
  const j = e.turno;
  const ss = [...new Set(elegidos)];
  if (!ss.length || ss.some(s => !e.cuadros[j][s])) throw new Error('Esos lugares no tienen carta');
  const r = copia(e);
  const cuadro = r.cuadros[j];
  const { v, de } = r.robada;
  const valores = ss.map(s => cuadro[s].v);
  const iguales = valores.every(x => x === valores[0]);
  const desde = de === 'descarte' ? 'del descarte' : 'del mazo';
  const olvidar = s => r.memoria.forEach(m => { delete m[clave(j, s)]; });
  if (iguales) {
    ss.forEach(s => { olvidar(s); r.descarte.push(cuadro[s].v); cuadro[s] = null; });
    r.descarto = true;
    cuadro[ss[0]] = { v, abierta: false };
    r.memoria[j][clave(j, ss[0])] = v;
    if (de === 'descarte') r.memoria.forEach(m => { m[clave(j, ss[0])] = v; });
    anotar(r, j, ss.length > 1
      ? `cambió ${ss.length} cartas de ${valores[0]} (${ss.map(nombreLugar).join(', ')}) por una ${desde}`
      : `robó ${desde} y la cambió por su carta ${nombreLugar(ss[0])} (al descarte va un ${valores[0]})`, por || r.porRobo);
  } else {
    ss.forEach(s => { cuadro[s].abierta = true; });
    cuadro.push({ v, abierta: false });
    const nuevo = cuadro.length - 1;
    r.memoria[j][clave(j, nuevo)] = v;
    if (de === 'descarte') r.memoria.forEach(m => { m[clave(j, nuevo)] = v; });
    anotar(r, j, `intentó cambiar ${ss.length} cartas que no eran iguales (${valores.join(', ')}): quedan boca arriba y se queda con una más`, por || r.porRobo);
  }
  r.robada = null;
  return siguiente(r);
}

// Descarta la robada del mazo. Si tiene poder, pasa a la fase "poder" (se usa o se deja).
export function descartar(e, por = '') {
  if (e.fase !== 'decidir' || e.robada.de !== 'mazo') throw new Error('Solo se descarta una carta robada del mazo');
  const r = copia(e);
  const v = r.robada.v;
  r.descarte.push(v);
  r.descarto = true;
  r.robada = null;
  const poder = poderDe(r.numeros, v);
  const podria = poder && objetivos(r, poder).length;
  anotar(r, r.turno, `robó del mazo y descartó un ${v}`, por || r.porRobo);
  if (podria) { r.fase = 'poder'; r.poder = { tipo: poder, v }; return r; }
  return siguiente(r);
}

// A qué cartas se le puede aplicar un poder ahora: [{ jugador, lugar }] (para "cambio", las ajenas)
export function objetivos(e, tipo) {
  const j = e.turno;
  const todos = e.cuadros.flatMap((c, k) => lugares(c).map(s => ({ jugador: k, lugar: s })));
  if (tipo === 'propia') return todos.filter(o => o.jugador === j && !e.cuadros[j][o.lugar].abierta);
  if (tipo === 'ajena') return todos.filter(o => o.jugador !== j && !e.cuadros[o.jugador][o.lugar].abierta);
  if (e.cabo === j) return [];   // quien cantó Cabo no juega más (no debería pasar)
  if (e.poder?.mirada) return todos.filter(o => o.jugador === j);   // Swap mirando: ya miró; ahora elige una suya
  return todos.filter(o => o.jugador !== j && o.jugador !== e.cabo);
}

// Usa el poder. propia: { lugar }; ajena: { jugador, lugar }; cambio: { lugar, jugador, lugarAjeno }.
export function usarPoder(e, o, por = '') {
  if (e.fase !== 'poder') throw new Error('No hay poder para usar');
  const r = copia(e);
  const j = r.turno;
  const { tipo, v } = r.poder;
  if (tipo === 'propia') {
    const c = r.cuadros[j][o.lugar];
    if (!c || c.abierta) throw new Error('Esa carta no se puede mirar');
    r.memoria[j][clave(j, o.lugar)] = c.v;
    r.visto = { quien: j, jugador: j, lugar: o.lugar, v: c.v };
    anotar(r, j, `usó el ${v} y miró su carta ${nombreLugar(o.lugar)}`, por);
  } else if (tipo === 'ajena') {
    const c = r.cuadros[o.jugador][o.lugar];
    if (o.jugador === j || !c || c.abierta) throw new Error('Esa carta no se puede mirar');
    r.memoria.forEach(m => { m[clave(o.jugador, o.lugar)] = c.v; });   // 🏠 Spy público: la ven todos
    r.visto = { quien: j, jugador: o.jugador, lugar: o.lugar, v: c.v, publico: true };
    anotar(r, j, `usó el ${v} y mostró a todos la carta ${nombreLugar(o.lugar)} de ${quienEs(r, o.jugador)}: es un ${c.v}`, por);
  } else {
    const m = r.poder.mirada;
    if (!m) throw new Error('Primero mira la carta del otro');
    if (o.jugador !== m.jugador || o.lugarAjeno !== m.lugar) throw new Error('Solo puedes cambiar la carta que miraste');
    const a = r.cuadros[j][o.lugar], b = r.cuadros[o.jugador]?.[o.lugarAjeno];
    if (!a || !b || o.jugador === j || o.jugador === r.cabo) throw new Error('Ese cambio no se puede');
    r.cuadros[j][o.lugar] = b;
    r.cuadros[o.jugador][o.lugarAjeno] = a;
    const ka = clave(j, o.lugar), kb = clave(o.jugador, o.lugarAjeno);
    r.memoria.forEach(m => {   // lo que cada uno sabía se mueve con la carta
      const va = m[ka], vb = m[kb];
      delete m[ka]; delete m[kb];
      if (vb !== undefined) m[ka] = vb;
      if (va !== undefined) m[kb] = va;
    });
    anotar(r, j, `usó el ${v}: miró la carta ${nombreLugar(o.lugarAjeno)} de ${quienEs(r, o.jugador)} y la cambió por su carta ${nombreLugar(o.lugar)}`, por);
  }
  r.poder = null;
  return siguiente(r);
}

export function dejarPoder(e, por = '') {
  if (e.fase !== 'poder') throw new Error('No hay poder para usar');
  const r = copia(e);
  const m = r.poder.mirada;
  if (m) anotar(r, r.turno, `usó el ${r.poder.v}, miró la carta ${nombreLugar(m.lugar)} de ${quienEs(r, m.jugador)} y no la cambió`, por);
  return siguiente({ ...r, poder: null });
}

// 🏠 Swap mirando: primero miras (solo tú) la carta del otro que podrías llevarte; después cambias o la dejas
export function mirarParaCambiar(e, o) {
  if (e.fase !== 'poder' || e.poder.tipo !== 'cambio' || e.poder.mirada) throw new Error('Ahora no se mira para cambiar');
  const j = e.turno;
  const c = e.cuadros[o.jugador]?.[o.lugar];
  if (!c || o.jugador === j || o.jugador === e.cabo) throw new Error('Esa carta no se puede mirar');
  const r = copia(e);
  r.memoria[j][clave(o.jugador, o.lugar)] = c.v;
  r.poder.mirada = { jugador: o.jugador, lugar: o.lugar, v: c.v };
  r.visto = { quien: j, jugador: o.jugador, lugar: o.lugar, v: c.v };
  return r;
}

// 🏠 Pegar: tras un descarte, quien tenga una carta del mismo número la pega encima (una sola persona por descarte).
// Si acierta, la carta va al descarte; si no, queda a la vista de todos en su sitio y roba 1 de castigo (sin mirarla).
export const puedePegar = (e, quien) => e.pegable !== null && e.fase === 'robar' && quien !== e.cabo && lugares(e.cuadros[quien]).length > 0;
export function pegar(e, quien, lugar, azar, por = '') {
  if (!puedePegar(e, quien)) throw new Error('Ahora no se puede pegar');
  const c = e.cuadros[quien][lugar];
  if (!c) throw new Error('Ahí no hay carta');
  const r = copia(e);
  const v = r.pegable;
  r.pegable = null;
  if (c.v === v) {
    r.descarte.push(c.v);
    r.cuadros[quien][lugar] = null;
    r.memoria.forEach(m => { delete m[clave(quien, lugar)]; });
    anotar(r, quien, `pegó un ${v}: una carta menos 📌`, por);
    return r;
  }
  r.memoria.forEach(m => { m[clave(quien, lugar)] = c.v; });   // se mostró: todos la vieron
  if (!r.mazo.length) r.mazo = revolver(r.descarte.splice(0, r.descarte.length - 1), azar);
  if (r.mazo.length) r.cuadros[quien].push({ v: r.mazo.pop(), abierta: false });
  anotar(r, quien, `intentó pegar un ${c.v} sobre el ${v}: falló y robó 1 de castigo`, por);
  return r;
}
// Nadie más pega: se cierra el momento de pegar
export const cerrarPegar = e => (e.pegable === null ? e : { ...copia(e), pegable: null });

// Pasa al siguiente jugador; tras la vuelta final después del Cabo, termina la mano.
function siguiente(r) {
  r.fase = 'robar';
  r.porRobo = '';
  r.pegable = r.descarto ? r.descarte.at(-1) : null;
  r.descarto = false;
  r.turnos += 1;
  if (r.cabo !== null && r.turno !== r.cabo) r.quedan -= 1;
  if (r.cabo !== null && r.quedan <= 0) return terminar(r);
  r.turno = (r.turno + 1) % r.nombres.length;
  return r;
}

export function esKamikaze(numeros, cuadro) {
  const quiere = [...numeros.kamikaze.mano].sort((a, b) => a - b).join(',');
  return cuadro.filter(Boolean).map(c => c.v).sort((a, b) => a - b).join(',') === quiere;
}

// Puntos de la mano según el Reglamento: { sumas, puntos, kamikaze, caboGana }
export function puntosMano(numeros, cuadros, cabo) {
  const sumas = cuadros.map(suma);
  const kamikaze = cuadros.findIndex(c => esKamikaze(numeros, c));
  if (kamikaze >= 0) return { sumas, puntos: sumas.map((_, j) => j === kamikaze ? 0 : numeros.kamikaze.otros), kamikaze, caboGana: null };
  const minima = Math.min(...sumas);
  const caboGana = cabo === null ? null : sumas[cabo] <= Math.min(...sumas.filter((_, j) => j !== cabo));
  const puntos = sumas.map((s, j) => j !== cabo ? s : caboGana ? 0 : s + numeros.castigo);
  return { sumas, puntos, kamikaze: null, caboGana, minima };
}

function terminar(r) {
  const res = puntosMano(r.numeros, r.cuadros, r.cabo);
  const antes = [...r.totales];
  const bajaron = antes.map((t, j) => t + res.puntos[j] === r.numeros.justo && !r.bajo50[j]);
  r.totales = antes.map((t, j) => bajaron[j] ? r.numeros.baja_a : t + res.puntos[j]);
  r.bajo50 = r.bajo50.map((b, j) => b || bajaron[j]);
  r.cuadros.forEach(c => c.forEach(x => { if (x) x.abierta = true; }));
  r.fase = 'fin';
  r.pegable = null;
  r.finPartida = r.totales.some(t => t > r.numeros.limite);
  r.fin = { ...res, antes, bajaron };
  return r;
}

export const ganadores = e => {
  const m = Math.min(...e.totales);
  return e.totales.map((t, j) => t === m ? j : -1).filter(j => j >= 0);
};

const LUGAR = ['de arriba a la izquierda', 'de arriba a la derecha', 'de abajo a la izquierda', 'de abajo a la derecha'];
export const nombreLugar = s => LUGAR[s] ?? `extra (${s - 3})`;
export const quienEs = (e, j) => j === TU ? 'ti' : e.nombres[j];
