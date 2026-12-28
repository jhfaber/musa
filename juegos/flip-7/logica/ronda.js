// Flip 7 With a Vengeance, Practica (spec 096): las reglas de una partida. Lógica pura: sin DOM ni Date.now(),
// el azar se inyecta. Cada función recibe el estado y devuelve uno nuevo (no toca el que recibe).
// Las cantidades del mazo y los números (200, 15, 7) vienen de reglas.json ("practica"), no se escriben aquí.

export const TU = 0;
export const MIN_JUGADORES = 3;
export const MAX_JUGADORES = 6;
export const NOMBRES = ['Tú', 'Ana', 'Beto', 'Caro', 'Dani', 'Eva'];
export const ESTILOS = [null, 'normal', 'prudente', 'arriesgado', 'normal', 'arriesgado'];

const NOMBRE_ACCION = { una: 'Una más', cuatro: 'Voltea cuatro', cambia: 'Cambia', roba: 'Roba', bota: 'Bota' };
const NOMBRE_ESPECIAL = { cero: 'el Cero', mala7: 'el 7 de la mala suerte', suerte13: 'el 13 de la suerte' };

// ---------- Cartas ----------

export function nuevoMazo(practica) {
  let id = 0;
  return practica.mazo.flatMap(({ cant, ...c }) => Array.from({ length: cant }, () => ({ id: id++, ...c })));
}

export function barajar(lista, azar) {
  const m = [...lista];
  for (let i = m.length - 1; i > 0; i--) {
    const k = Math.floor(azar() * (i + 1));
    [m[i], m[k]] = [m[k], m[i]];
  }
  return m;
}

export function etiqueta(c) {
  if (c.tipo === 'numero') return NOMBRE_ESPECIAL[c.especial] ?? `un ${c.v}`;
  if (c.tipo === 'resta') return `el −${c.v}`;
  if (c.tipo === 'mitad') return 'el ÷2';
  if (c.tipo === 'accion') return `«${NOMBRE_ACCION[c.accion]}»`;
  return 'el bono';
}
export const nombreAccion = a => NOMBRE_ACCION[a];

// ¿Esta fila de números quema? Dos iguales queman; con el 13 de la suerte se permiten dos 13 (el tercero quema)
export function quema(nums) {
  const cuenta = {};
  nums.forEach(c => { cuenta[c.v] = (cuenta[c.v] ?? 0) + 1; });
  const suerte = nums.some(c => c.especial === 'suerte13');
  return Object.entries(cuenta).some(([v, k]) => k > 1 && !(Number(v) === 13 && suerte && k === 2));
}

// ¿Esta carta te quemaría si te llegara ahora? (el 7 de la mala suerte nunca quema: bota lo demás primero)
export function quemaria(nums, c) {
  return c.tipo === 'numero' && c.especial !== 'mala7' && quema([...nums, c]);
}

// Probabilidad de quemarse con la próxima carta: solo con lo que se sabe (qué cartas quedan por salir, no su orden)
export function probQuemarse(e, j) {
  const pozo = e.mazo.length ? e.mazo : e.descarte;
  if (!pozo.length) return 0;
  return pozo.filter(c => quemaria(e.mesa[j].nums, c)).length / pozo.length;
}

// ---------- Textos (lo tuyo se dice de tú) ----------

const dice = (e, j, el, tu) => ({ jugador: j, texto: j === TU ? tu : el });
const aQuien = (e, j) => (j === TU ? 'ti' : e.nombres[j]);
const anotar = (e, j, el, tu, por) => { e.log.push({ ...dice(e, j, el, tu), ...(por ? { por } : {}) }); };
const aviso = (e, texto) => e.log.push({ jugador: null, texto });

// ---------- Partida y ronda ----------

export function nuevaPartida(azar, jugadores, practica, { brutal = false } = {}) {
  const n = Math.min(MAX_JUGADORES, Math.max(MIN_JUGADORES, jugadores));
  const e = {
    reglas: { meta: practica.meta, bono: practica.bono, flip: practica.flip },
    nombres: NOMBRES.slice(0, n),
    estilos: ESTILOS.slice(0, n),
    brutal,
    totales: Array(n).fill(0),
    juegan: Array.from({ length: n }, (_, j) => j),
    ronda: 0,
    repartidor: n - 1,   // en la primera ronda reparte el último: la primera carta es la tuya
    mazo: barajar(nuevoMazo(practica), azar),
    descarte: [],
    log: [],
    ganador: null
  };
  return empezar(e, azar);
}

export function siguienteRonda(e0, azar) {
  const e = structuredClone(e0);
  if (e.fase !== 'fin' || e.ganador !== null) throw new Error('La ronda no ha terminado');
  e.repartidor = (e.repartidor + 1) % e.nombres.length;
  return empezar(e, azar);
}

function empezar(e, azar) {
  // Las cartas de la ronda anterior se apartan, sin barajarlas en el mazo
  (e.mesa ?? []).forEach(m => e.descarte.push(...m.nums, ...m.mods));
  const n = e.nombres.length;
  e.ronda++;
  e.mesa = e.nombres.map((_, j) => ({ nums: [], mods: [], estado: e.juegan.includes(j) ? 'activo' : 'fuera' }));
  e.pendientes = [];
  e.flip7 = null;
  e.bono = null;      // modo brutal: a quién fue el bono del Flip 7
  e.fin = null;
  e.fase = 'jugar';
  e.turno = null;
  e.ultima = null;    // la última carta volteada (para resaltarla)
  e.porRepartir = Array.from({ length: n }, (_, k) => (e.repartidor + 1 + k) % n).filter(j => e.juegan.includes(j));
  aviso(e, `Ronda ${e.ronda}: reparte ${e.repartidor === TU ? 'tú' : e.nombres[e.repartidor]}.`);
  return avanzar(e, azar);
}

// Toma la carta de arriba; si se acabó el mazo, se barajan los descartes (lo que está en la mesa se queda)
function robarCarta(e, azar) {
  if (!e.mazo.length) {
    if (!e.descarte.length) return null;
    e.mazo = barajar(e.descarte, azar);
    e.descarte = [];
    aviso(e, 'Se acabó el mazo: se barajan los descartes.');
  }
  return e.mazo.pop();
}

// Un número llega a la fila de j (volteado, robado o cambiado)
function ponerNumero(e, j, c) {
  const m = e.mesa[j];
  if (c.especial === 'mala7' && (m.nums.length || m.mods.length)) {
    e.descarte.push(...m.nums, ...m.mods);
    m.nums = []; m.mods = [];
    anotar(e, j, 'bota todo lo que tenía: solo le queda el 7.', 'botas todo lo que tenías: solo te queda el 7.');
  }
  m.nums.push(c);
  if (quema(m.nums)) {
    m.estado = 'quemado';
    anotar(e, j, `💥 se quemó con ${etiqueta(c)} repetido.`, `💥 te quemaste con ${etiqueta(c)} repetido.`);
  } else if (m.nums.length >= e.reglas.flip && e.flip7 === null) {
    e.flip7 = j;
    anotar(e, j, `🎉 ¡hizo Flip 7!`, `🎉 ¡hiciste Flip 7!`);
  }
}

// j voltea una carta. Las acciones y las que restan quedan pendientes (o guardadas, en un Voltea cuatro)
function voltear(e, j, azar, guardadas = null) {
  const c = robarCarta(e, azar);
  if (!c) return false;
  e.ultima = c.id;
  anotar(e, j, `volteó ${etiqueta(c)}.`, `volteaste ${etiqueta(c)}.`);
  if (c.tipo === 'numero') ponerNumero(e, j, c);
  else if (guardadas) guardadas.push(c);
  else e.pendientes.unshift({ quien: j, carta: c });
  return true;
}

const vivos = e => e.juegan.filter(j => e.mesa[j].estado !== 'quemado');
const conCero = (e, j) => e.mesa[j].nums.some(c => c.especial === 'cero');
export const puedePlantarse = (e, j) => !conCero(e, j);

function siguienteActivo(e, desde) {
  const n = e.nombres.length;
  for (let k = 1; k <= n; k++) {
    const j = (desde + k) % n;
    if (e.mesa[j].estado === 'activo') return j;
  }
  return null;
}

// Sigue solo hasta que alguien tenga que decidir algo (o termine la ronda)
function avanzar(e, azar) {
  for (let pasos = 0; pasos < 1000; pasos++) {
    if (e.fase === 'fin') return e;
    if (e.flip7 !== null) {
      if (e.brutal && e.bono === null) {
        if (e.pendientes[0]?.carta.tipo !== 'bono') {
          e.descarte.push(...e.pendientes.map(p => p.carta));
          e.pendientes = [{ quien: e.flip7, carta: { tipo: 'bono' } }];
        }
      } else return terminar(e);
    }
    if (e.pendientes.length) {
      const op = opciones(e);
      if (op.length > 1) return e;
      e = aplicar(e, op[0] ?? null, azar);
      continue;
    }
    if (e.porRepartir.length) {
      const j = e.porRepartir.shift();
      if (e.mesa[j].estado === 'activo' && !voltear(e, j, azar)) return terminar(e);
      continue;
    }
    if (e.turno === null || e.mesa[e.turno].estado !== 'activo') e.turno = siguienteActivo(e, e.turno ?? e.repartidor);
    if (e.turno === null) return terminar(e);
    return e;
  }
  throw new Error('La ronda no avanza');
}

// ---------- Decisiones ----------

// Quién tiene que hacer algo ahora (null si nadie: terminó la ronda)
export function quienActua(e) {
  if (e.fase === 'fin') return null;
  return e.pendientes.length ? e.pendientes[0].quien : e.turno;
}

// Otra carta o me planto
export function decidir(e0, j, quiere, azar, por) {
  let e = structuredClone(e0);
  if (e.fase === 'fin' || e.pendientes.length || e.turno !== j) throw new Error('No es tu turno');
  if (quiere === 'planto') {
    if (!puedePlantarse(e, j)) throw new Error('Con el Cero tienes que seguir pidiendo');
    e.mesa[j].estado = 'plantado';
    anotar(e, j, '✋ se plantó.', '✋ te plantaste.', por);
  } else {
    if (por) e.log.push({ jugador: j, texto: j === TU ? 'pides otra.' : 'pide otra.', por });
    if (!voltear(e, j, azar)) return terminar(e);
  }
  e.turno = siguienteActivo(e, j);
  return avanzar(e, azar);
}

const cartasDe = (e, j) => [...e.mesa[j].nums, ...e.mesa[j].mods];

// Lo que se puede elegir para la carta pendiente
export function opciones(e) {
  const p = e.pendientes[0];
  if (!p) return [];
  const { quien, carta: c } = p;
  const vivo = vivos(e);
  if (c.tipo === 'bono') return e.juegan.map(j => ({ j }));
  if (c.tipo === 'resta' || c.tipo === 'mitad') return (e.brutal ? e.juegan : vivo).map(j => ({ j }));
  if (c.accion === 'una' || c.accion === 'cuatro') return vivo.map(j => ({ j }));
  if (c.accion === 'roba') return vivo.filter(j => j !== quien).flatMap(j => cartasDe(e, j).map(x => ({ j, id: x.id })));
  if (c.accion === 'bota') return vivo.flatMap(j => cartasDe(e, j).map(x => ({ j, id: x.id })));
  if (c.accion === 'cambia') {
    const todas = vivo.flatMap(j => cartasDe(e, j).map(x => ({ j, id: x.id })));
    return todas.flatMap((a, i) => todas.slice(i + 1).filter(b => b.j !== a.j).map(b => ({ a, b })));
  }
  return [];
}

const igual = (x, y) => JSON.stringify(x) === JSON.stringify(y);

// Resuelve la carta pendiente con la opción elegida (la de un jugador o la de un rival)
export function resolver(e0, opcion, azar, por) {
  const e = structuredClone(e0);
  if (e.fase === 'fin' || !e.pendientes.length) throw new Error('No hay nada que resolver');
  if (!opciones(e).some(o => igual(o, opcion))) throw new Error('Esa jugada no se puede');
  return avanzar(aplicar(e, opcion, azar, por), azar);
}

function quitar(e, j, id) {
  const m = e.mesa[j];
  for (const fila of [m.nums, m.mods]) {
    const i = fila.findIndex(c => c.id === id);
    if (i >= 0) return fila.splice(i, 1)[0];
  }
  throw new Error('Esa carta no está');
}

function recibir(e, j, c) {
  if (c.tipo === 'numero') ponerNumero(e, j, c);
  else e.mesa[j].mods.push(c);
}

// Aplica la opción a la carta pendiente (null: no hay a quién, se descarta). Muta e (ya es una copia)
function aplicar(e, o, azar, por) {
  const { quien: q, carta: c } = e.pendientes.shift();
  const yo = j => j === q;
  if (c.tipo === 'bono') {
    e.bono = o.j;
    if (yo(o.j)) anotar(e, q, `se suma los ${e.reglas.bono} del Flip 7.`, `te sumas los ${e.reglas.bono} del Flip 7.`, por);
    else anotar(e, q, `le quita ${e.reglas.bono} a ${aQuien(e, o.j)} en vez de sumárselos.`, `le quitas ${e.reglas.bono} a ${aQuien(e, o.j)} en vez de sumártelos.`, por);
    return e;
  }
  if (!o) {
    e.descarte.push(c);
    anotar(e, q, `bota ${etiqueta(c)}: no hay cartas sobre las cuales usarlo.`, `botas ${etiqueta(c)}: no hay cartas sobre las cuales usarlo.`);
    return e;
  }
  if (c.tipo === 'resta' || c.tipo === 'mitad') {
    e.mesa[o.j].mods.push(c);
    if (yo(o.j)) anotar(e, q, `se queda con ${etiqueta(c)}.`, `te quedas con ${etiqueta(c)}.`, por);
    else anotar(e, q, `le dio ${etiqueta(c)} a ${aQuien(e, o.j)}.`, `le diste ${etiqueta(c)} a ${aQuien(e, o.j)}.`, por);
    return e;
  }
  e.descarte.push(c);   // las acciones se usan una vez y se botan
  const nom = NOMBRE_ACCION[c.accion];
  if (c.accion === 'una') {
    anotar(e, q, `usó ${nom} con ${yo(o.j) ? 'sí mismo' : aQuien(e, o.j)}.`, `usaste ${nom} con ${yo(o.j) ? 'ti' : aQuien(e, o.j)}.`, por);
    const t = o.j;
    if (voltear(e, t, azar) && e.mesa[t].estado === 'activo') e.mesa[t].estado = 'plantado';
    return e;
  }
  if (c.accion === 'cuatro') {
    anotar(e, q, `usó ${nom} con ${yo(o.j) ? 'sí mismo' : aQuien(e, o.j)}.`, `usaste ${nom} con ${yo(o.j) ? 'ti' : aQuien(e, o.j)}.`, por);
    const t = o.j, guardadas = [];
    for (let k = 0; k < 4 && e.mesa[t].estado !== 'quemado' && e.flip7 === null; k++) {
      if (!voltear(e, t, azar, guardadas)) break;
    }
    if (e.mesa[t].estado === 'quemado' || e.flip7 !== null) e.descarte.push(...guardadas);
    else e.pendientes.unshift(...guardadas.map(x => ({ quien: t, carta: x })));
    return e;
  }
  if (c.accion === 'roba') {
    const x = quitar(e, o.j, o.id);
    anotar(e, q, `le robó ${etiqueta(x)} a ${aQuien(e, o.j)}.`, `le robaste ${etiqueta(x)} a ${aQuien(e, o.j)}.`, por);
    recibir(e, q, x);
    return e;
  }
  if (c.accion === 'bota') {
    const x = quitar(e, o.j, o.id);
    e.descarte.push(x);
    if (yo(o.j)) anotar(e, q, `botó su ${etiqueta(x).replace(/^(un|el) /, '')}.`, `botaste tu ${etiqueta(x).replace(/^(un|el) /, '')}.`, por);
    else anotar(e, q, `hizo botar ${etiqueta(x)} a ${aQuien(e, o.j)}.`, `hiciste botar ${etiqueta(x)} a ${aQuien(e, o.j)}.`, por);
    return e;
  }
  // Cambia: las dos cartas salen y cada una entra en la fila del otro (si es un número repetido, quema)
  const x = quitar(e, o.a.j, o.a.id), y = quitar(e, o.b.j, o.b.id);
  anotar(e, q, `cambió ${etiqueta(x)} de ${aQuien(e, o.a.j)} por ${etiqueta(y)} de ${aQuien(e, o.b.j)}.`,
    `cambiaste ${etiqueta(x)} de ${aQuien(e, o.a.j)} por ${etiqueta(y)} de ${aQuien(e, o.b.j)}.`, por);
  recibir(e, o.a.j, y);
  recibir(e, o.b.j, x);
  return e;
}

// ---------- Puntos ----------

// Los puntos de la ronda de j, en el orden del Reglamento (suma → ÷2 → restas → +15). Sirve también a mitad de ronda.
export function puntos(e, j) {
  const m = e.mesa[j];
  const flip = e.flip7 === j;
  const quemado = m.estado === 'quemado';
  const sumaNumeros = m.nums.reduce((t, c) => t + c.v, 0);
  const cero = !quemado && !flip && conCero(e, j);
  let p = quemado || cero ? 0 : sumaNumeros;
  const mitad = m.mods.some(c => c.tipo === 'mitad');
  if (mitad) p = Math.floor(p / 2);
  const restas = m.mods.filter(c => c.tipo === 'resta').reduce((t, c) => t + c.v, 0);
  p -= restas;
  if (!e.brutal) p = Math.max(0, p);
  // El +15 del Flip 7; en el modo brutal quien lo hizo puede quitárselo a otro (e.bono dice a quién fue)
  let bono = 0;
  if (flip && (e.bono === null || e.bono === j)) bono = e.reglas.bono;
  else if (!flip && e.bono === j) bono = -e.reglas.bono;
  return { suma: sumaNumeros, quemado, cero, mitad, restas, bono, total: p + bono };
}

function terminar(e) {
  e.descarte.push(...e.pendientes.map(p => p.carta).filter(c => c.tipo !== 'bono'));
  e.pendientes = [];
  e.porRepartir = [];
  e.fase = 'fin';
  e.turno = null;
  e.fin = { puntos: e.nombres.map((_, j) => (e.juegan.includes(j) ? puntos(e, j) : null)) };
  e.fin.puntos.forEach((p, j) => { if (p) e.totales[j] += p.total; });
  const max = Math.max(...e.juegan.map(j => e.totales[j]));
  if (max >= e.reglas.meta) {
    const lideres = e.juegan.filter(j => e.totales[j] === max);
    if (lideres.length === 1) e.ganador = lideres[0];
    else {
      e.juegan = lideres;
      aviso(e, `Empate en ${max}: ${lideres.map(j => e.nombres[j]).join(' y ')} juegan otra ronda para desempatar.`);
    }
  }
  return e;
}

// Todas las cartas de la partida (para comprobar que nunca se pierde ninguna)
export function todasLasCartas(e) {
  return [...e.mazo, ...e.descarte, ...e.mesa.flatMap(m => [...m.nums, ...m.mods]), ...e.pendientes.map(p => p.carta).filter(c => c.tipo !== 'bono')];
}
