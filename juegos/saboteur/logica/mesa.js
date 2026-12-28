// Practica con rivales (specs 072, 073 y 077): una partida con enanos de la máquina, del juego base, con las piezas de
// Saboteur 2 o en el modo de la casa "⚔️ Equipos" (077: azules contra verdes, acción y camino por turno, 15 minutos).
// Lógica pura: sin DOM ni Date.now(); el azar se inyecta. Reutiliza la mina (logica/mina.js) para poner caminos, derrumbar
// y saber quién gana. Todos (tú y los rivales) juegan por la misma puerta: jugar(mesa, quien, accion). Nadie ve cartas ajenas.
import {
  mazoDePiezas, barajar, girar, espaciosValidos, ponerCamino, usarDerrumbe, alcanzados, nuevaPartida as nuevaMina,
  posicion, clave, METAS, INICIO, COLUMNAS, FILA_MIN, FILA_MAX, PIEZAS, cambiarPieza, quienGanaPorRoles, CARTAS_S2
} from './mina.js';

export const HERRAMIENTAS = ['pico', 'linterna', 'carretilla'];
export const ICONO_HERRAMIENTA = { pico: '⛏️', linterna: '🔦', carretilla: '🛒' };
export const RONDAS = 3;
export const TU = 0;
export const RIVALES = [['Ana', '#e0677a'], ['Bruno', '#4fa3e0'], ['Coco', '#f0b44c'], ['Dani', '#6fcf8f'], ['Eva', '#b98ae6'],
  ['Fede', '#e68a4f'], ['Gabi', '#4fd1c5'], ['Hugo', '#d6d36a'], ['Isa', '#f08fc0'], ['Lalo', '#9fb4ff'], ['Mia', '#ff9f9f']];
export const NOMBRE_ENANO = { buscador: '⛏️ Buscador', saboteador: '🕵️ Saboteador', azul: '🔵 Buscador azul', verde: '🟢 Buscador verde', jefe: '🎩 Jefe' };
// Spec 100: en el modo base el enano es tu rol, con un cuadrito de su color (como en la tarjeta de papel)
export const NOMBRE_ROL = { azul: '🔵 Equipo azul', verde: '🟢 Equipo verde', saboteador: '🕵️ Saboteador', jefe: '🎩 Jefe' };
export const ETIQUETA_ROL = { azul: ['Azul', '#2d5fbe'], verde: ['Verde', '#2e8b57'], saboteador: ['Saboteur', '#b3261e'], jefe: ['Jefe', '#6e461e'] };
export const nombreDe = (enano, casa) => (casa ? NOMBRE_ROL[enano] : null) ?? NOMBRE_ENANO[enano];

// --- Piezas de la mesa (spec 073): las de Solo sin postal ni peaje, más las acciones nuevas de Saboteur 2 ---
// Spec 080: sin Jefe, Aprovechado ni Geólogo (y por eso sin "Saboteur 2 completo")
export const PIEZAS_MESA = {
  especiales: PIEZAS.especiales, equipos: PIEZAS.equipos,
  acciones: { nombre: 'Acciones de Saboteur 2', icono: '🃏' }
};
export const validas = piezas => Object.keys(PIEZAS_MESA).filter(p => piezas.includes(p));
// Prender o apagar una pieza con las mismas dependencias que en Solo
export function cambiarPiezaMesa(actuales, pieza, prender) {
  const acciones = pieza === 'acciones' ? prender : actuales.includes('acciones');
  const r = pieza === 'acciones' ? { piezas: actuales.filter(p => p !== 'acciones'), aviso: '' } : cambiarPieza(actuales.filter(p => p !== 'acciones'), pieza, prender);
  return { piezas: validas([...r.piezas, ...(acciones ? ['acciones'] : [])]), aviso: r.aviso };
}
export const limites = (cuadros, casa = false) => casa ? { min: cuadros.equipos.min, max: cuadros.equipos.max }
  : { min: cuadros.min, max: cuadros.max };

// --- Modo ⚔️ Equipos (spec 077, regla de la casa) ---
// Mazo: caminos especiales, puertas, caminos con cristales (aquí son solo caminos) y acciones de Saboteur 2, sin el Cambio
// de sombreros (no sobran enanos). La primera ronda dura 20 minutos y las demás 15: el reloj es un dato de la partida (la vista descuenta).
export const PIEZAS_CASA = ['especiales', 'equipos', 'acciones'];
export const RELOJ_RONDA = 15 * 60 * 1000;
export const RELOJ_PRIMERA = 20 * 60 * 1000;   // spec 094: la primera ronda dura 20 (mientras se explica)
export const MANO_CASA = 6;   // spec 080: en el modo base la mano es siempre de 6, juegue quien juegue
const PASO_NUEVO = { accion: false, camino: false, robar: 0 };
// Spec 093: más la tregua (1, la carta del enano de 2018); spec 099: se llama 🥖 Provisiones
const mazoCompletoCasa = () => [...mazoMesa(PIEZAS_CASA), ...CARTAS_S2.cristales(), { tipo: 'tregua' }].filter(c => c.tipo !== 'sombreros');

// --- Spec 082: el mazo del modo base se arma por tipo de carta (cuántas de cada una) ---
export const TIPOS_MAZO = [
  { id: 'cruce', nombre: 'Cruce', grupo: 'caminos' }, { id: 't', nombre: 'T', grupo: 'caminos' },
  { id: 'recto', nombre: 'Recto', grupo: 'caminos' }, { id: 'curva', nombre: 'Curva', grupo: 'caminos' },
  { id: 'sin-salida', nombre: 'Sin salida', grupo: 'caminos' }, { id: 'escalera', nombre: 'Escalera', grupo: 'caminos' },
  { id: 'puente', nombre: 'Puente', grupo: 'caminos' }, { id: 'curva-doble', nombre: 'Curva doble', grupo: 'caminos' },
  { id: 'puerta-azul', nombre: 'Puerta azul', grupo: 'caminos' }, { id: 'puerta-verde', nombre: 'Puerta verde', grupo: 'caminos' },
  { id: 'cristales', nombre: 'Cristales', grupo: 'caminos' },
  { id: 'sabotaje-pico', nombre: 'Pico roto', grupo: 'trabas' }, { id: 'sabotaje-linterna', nombre: 'Linterna rota', grupo: 'trabas' },
  { id: 'sabotaje-carretilla', nombre: 'Carretilla rota', grupo: 'trabas' },
  { id: 'reparar-pico', nombre: 'Repara pico', grupo: 'trabas' }, { id: 'reparar-linterna', nombre: 'Repara linterna', grupo: 'trabas' },
  { id: 'reparar-carretilla', nombre: 'Repara carretilla', grupo: 'trabas' },
  { id: 'reparar-pico-linterna', nombre: 'Repara pico o linterna', grupo: 'trabas' },
  { id: 'reparar-pico-carretilla', nombre: 'Repara pico o carretilla', grupo: 'trabas' },
  { id: 'reparar-linterna-carretilla', nombre: 'Repara linterna o carretilla', grupo: 'trabas' },
  { id: 'atrapado', nombre: 'Atrapado', grupo: 'trabas' }, { id: 'libertad', nombre: 'Libertad', grupo: 'trabas' },
  { id: 'mapa', nombre: 'Mapa del tesoro', grupo: 'acciones' }, { id: 'derrumbe', nombre: 'Derrumbe', grupo: 'acciones' },
  { id: 'inspeccion', nombre: 'Inspección', grupo: 'acciones' }, { id: 'manos', nombre: '🔄 Relevo', grupo: 'acciones' },
  { id: 'tregua', nombre: '🥖 Provisiones', grupo: 'acciones' },
  { id: 'robo', nombre: 'Robo', grupo: 'acciones' }, { id: 'quitamanos', nombre: '¡Quita las manos!', grupo: 'acciones' }
];
export function tipoDe(c) {
  if (c.tipo === 'camino') return c.puerta ? `puerta-${c.puerta}` : c.escalera ? 'escalera' : c.cristales ? 'cristales' : !c.pasa ? 'sin-salida' : c.forma;
  if (c.tipo === 'sabotaje') return `sabotaje-${c.herramienta}`;
  if (c.tipo === 'reparar') return `reparar-${c.arregla.join('-')}`;
  return c.tipo;
}
// Lo que trae la caja para el modo base: cuántas cartas hay de cada tipo
export const cajaCasa = () => mazoCompletoCasa().reduce((t, c) => ({ ...t, [tipoDe(c)]: (t[tipoDe(c)] ?? 0) + 1 }), {});
// Como viene: todo lo de la caja menos el Robo y ¡Quita las manos! (la segunda solo sirve contra el Robo), y sin
// reparaciones ni Libertad (ampliación de la 082): las trabas solo se quitan descartando 2, así el sabotaje se nota
// Spec 099: la Inspección tampoco viene (se puede volver a poner en ⚙)
export const FUERA_AL_EMPEZAR = ['inspeccion', 'robo', 'quitamanos', 'libertad', 'reparar-pico', 'reparar-linterna', 'reparar-carretilla',
  'reparar-pico-linterna', 'reparar-pico-carretilla', 'reparar-linterna-carretilla'];
export const mazoInicial = () => ({ ...cajaCasa(), ...Object.fromEntries(FUERA_AL_EMPEZAR.map(t => [t, 0])) });
// Cantidades válidas: solo tipos que existen, enteros entre 0 y lo que trae la caja; lo que falte, como viene
export function cantidadesValidas(cantidades = {}) {
  const caja = cajaCasa(), inicial = mazoInicial();
  return Object.fromEntries(Object.keys(caja).map(t => {
    const n = Number.isFinite(cantidades[t]) ? Math.round(cantidades[t]) : inicial[t];
    return [t, Math.min(caja[t], Math.max(0, n))];
  }));
}
// El mazo con esas cantidades; si de un tipo se piden menos, se toman repartidas entre sus formas (no siempre las primeras)
export function mazoCasa(cantidades) {
  const n = cantidadesValidas(cantidades);
  const porTipo = {};
  for (const c of mazoCompletoCasa()) (porTipo[tipoDe(c)] ??= []).push(c);
  return Object.entries(porTipo).flatMap(([t, lista]) => Array.from({ length: n[t] }, (_, i) => lista[Math.floor(i * lista.length / n[t])]));
}

// --- Cuadros del manual (decisión 0009): salen de reglas.json, no se escriben aquí ---

// "3 a 5" → [3, 4, 5]; "6 o 7" → [6, 7]; "4" → [4]; "5 o más" → [5] (y vale para más)
function cantidades(texto) {
  const n = String(texto).match(/\d+/g).map(Number);
  if (/\sa\s/.test(texto)) { const r = []; for (let i = n[0]; i <= n[1]; i++) r.push(i); return r; }
  return n;
}
function repartos(x, lista = []) {
  if (Array.isArray(x)) x.forEach(y => repartos(y, lista));
  else if (x && typeof x === 'object') { if (x.reparto?.filas) lista.push(x.reparto); Object.values(x).forEach(y => repartos(y, lista)); }
  return lista;
}
export function leerCuadros(reglas) {
  const todos = repartos(reglas);
  const buscar = col => todos.find(r => r.columnas?.[0] === col);
  const enanos = {}, mano = {}, pepitas = {}, fichas = {}, equipos = {};
  for (const [jug, , sab, busc] of buscar('Cartas de enano')?.filas ?? []) enanos[Number(jug)] = { saboteadores: Number(sab), buscadores: Number(busc) };
  for (const [jug, n] of buscar('Cartas a cada uno')?.filas ?? []) for (const j of cantidades(jug)) mano[j] = Number(n);
  // Spec 077: los enanos del modo equipos (la mano es siempre MANO_CASA, spec 080)
  // Spec 090: con la columna del Jefe (vacía o — si no hay)
  for (const [jug, az, ve, sab, jefe] of buscar('🔵 Azules')?.filas ?? []) equipos[Number(jug)] = { azul: Number(az), verde: Number(ve), saboteador: Number(sab), jefe: Number(jefe) || 0 };
  const claves = Object.keys(equipos).map(Number);
  equipos.min = Math.min(...claves); equipos.max = Math.max(...claves);
  for (const [sab, n] of buscar('Pepitas a cada uno')?.filas ?? []) for (const s of cantidades(sab)) pepitas[s] = Number(n);
  for (const [gan, n] of buscar('Fichas a cada uno')?.filas ?? []) for (const g of cantidades(gan)) fichas[g] = Number(n);
  return { enanos, mano, pepitas, fichas, equipos, min: Math.min(...Object.keys(enanos).map(Number)), max: Math.max(...Object.keys(enanos).map(Number)) };
}
const deCuadro = (tabla, n) => { const claves = Object.keys(tabla).map(Number); return tabla[Math.min(n, Math.max(...claves))] ?? 0; };

// --- Enanos y mazos ---

// Spec 083: en el modo base se puede elegir cuántos saboteadores hay (0 a 3); los demás van en dos equipos de 1 a 5
// enanos (la caja trae 5 de cada color). Spec 090: si sobra uno, ese es el 🎩 Jefe (los equipos quedan iguales). null si no cabe.
export const MAX_SABOTEADORES = 3;
export function repartoEquipos(n, saboteadores) {
  const resto = n - saboteadores;
  const jefe = resto % 2, cada = (resto - jefe) / 2;
  return saboteadores >= 0 && saboteadores <= MAX_SABOTEADORES && cada >= 1 && cada <= 5 ? { azul: cada, verde: cada, saboteador: saboteadores, jefe } : null;
}
export const saboteadoresPosibles = n => Array.from({ length: MAX_SABOTEADORES + 1 }, (_, s) => s).filter(s => repartoEquipos(n, s));
// Lo que se reparte en el modo base: la elección si cabe; si no (o es "automático", null), el cuadro del reglamento
const equiposDe = (cuadros, n, saboteadores) => (Number.isInteger(saboteadores) && repartoEquipos(n, saboteadores)) || cuadros.equipos[n];

// Los enanos que se reparten: sin Equipos, la mezcla del cuadro del juego base; con Equipos, los de Saboteur 2 (p. 10–11)
export function enanosEnJuego(piezas, cuadros, n, casa = false, saboteadores = null) {
  if (casa) { const c = equiposDe(cuadros, n, saboteadores); return ['azul', 'verde', 'saboteador', 'jefe'].flatMap(e => Array(c[e] ?? 0).fill(e)); }
  if (!piezas.includes('equipos')) {
    const c = cuadros.enanos[Math.min(n, cuadros.max)];
    return [...Array(c.saboteadores).fill('saboteador'), ...Array(c.buscadores).fill('buscador')];
  }
  return [...Array(4).fill('azul'), ...Array(4).fill('verde'), ...Array(3).fill('saboteador')];
}
export const papelesPosibles = (piezas, cuadros, n, casa = false, saboteadores = null) => [...new Set(enanosEnJuego(piezas, cuadros, n, casa, saboteadores))];

// Acciones del juego base (reparto aproximado: el manual no da el detalle): 9 sabotajes, 9 reparaciones, 6 mapas y 3 derrumbes
// (mazoDePiezas ya trae 3 mapas y 3 derrumbes). Con "acciones", las de Saboteur 2 con las cantidades de las págs. 14–15.
export const ACCIONES_S2 = { robo: 4, quitamanos: 3, atrapado: 3, libertad: 4, inspeccion: 2, sombreros: 2, manos: 2 };
export function mazoMesa(piezas = []) {
  const cartas = mazoDePiezas(validas(piezas));
  for (const h of HERRAMIENTAS) for (let i = 0; i < 3; i++) cartas.push({ tipo: 'sabotaje', herramienta: h });
  for (const h of HERRAMIENTAS) for (let i = 0; i < 2; i++) cartas.push({ tipo: 'reparar', arregla: [h] });
  for (const par of [['pico', 'linterna'], ['pico', 'carretilla'], ['linterna', 'carretilla']]) cartas.push({ tipo: 'reparar', arregla: par });
  for (let i = 0; i < 3; i++) cartas.push({ tipo: 'mapa' });
  if (piezas.includes('acciones')) for (const [tipo, n] of Object.entries(ACCIONES_S2)) for (let i = 0; i < n; i++) cartas.push({ tipo });
  return cartas;
}
// 28 cartas de oro del juego base (reparto aproximado): 16 de 1 pepita, 8 de 2 y 4 de 3
export const mazoOro = () => [...Array(16).fill(1), ...Array(8).fill(2), ...Array(4).fill(3)];

// --- Partida ---

export function nuevaPartida(azar, opciones, cuadros) {
  const casa = opciones.modo === 'equipos';
  const piezas = casa ? PIEZAS_CASA : validas(opciones.piezas ?? []);
  const { min, max } = limites(cuadros, casa);
  const n = Math.min(max, Math.max(min, opciones.jugadores));
  const base = { opciones: { ...opciones, piezas, jugadores: n }, cuadros, casa, ronda: 0, oro: Array(n).fill(0), mazoOro: barajar(mazoOro(), azar), empieza: TU };
  return armarRonda(azar, base);
}

export function siguienteRonda(azar, mesa) {
  if (!mesa.fin || (!mesa.casa && mesa.ronda >= RONDAS)) return mesa;   // en el modo equipos, las rondas que quieran
  return armarRonda(azar, { ...mesa, empieza: ((mesa.ultimo ?? TU) + 1) % mesa.jugadores.length });
}

function armarRonda(azar, previa) {
  const { opciones, cuadros } = previa;
  const { piezas, jugadores: n } = opciones;
  const casa = previa.casa;
  // Spec 083: con equipos desiguales se sortea cuál color es el grande
  const cambia = casa && azar() < 0.5 ? { azul: 'verde', verde: 'azul' } : {};
  let enanos = barajar(enanosEnJuego(piezas, cuadros, n, casa, opciones.saboteadores).map(e => cambia[e] ?? e), azar);
  if (opciones.papel && opciones.papel !== 'azar' && enanos.includes(opciones.papel)) {   // tu papel elegido (sandbox)
    enanos.splice(enanos.indexOf(opciones.papel), 1);
    enanos = [opciones.papel, ...enanos];
  }
  const mazo = barajar(casa ? mazoCasa(opciones.mazo) : mazoMesa(piezas), azar);
  const cartas = casa ? MANO_CASA : cuadros.mano[n];
  // Modo equipos: cada uno dice en voz alta su color; el saboteador dice uno cualquiera (miente). Spec 087: a veces un
  // rival de un equipo dice el color del otro (un infiltrado); tu color lo eliges tú al empezar (fase "decir").
  // (spec 091: el Jefe dice que es Jefe)
  const dice = enanos.slice(0, n).map(e => (casa ? (e === 'jefe' ? 'jefe' : equipoDe(e) ?? (azar() < 0.5 ? 'azul' : 'verde')) : null));
  if (casa) {
    const leales = dice.map((_, x) => x).filter(x => x !== TU && equipoDe(enanos[x]));
    if (leales.length >= 3 && azar() < 0.35) { const x = leales[Math.floor(azar() * leales.length)]; dice[x] = OTRO_EQUIPO[dice[x]]; }
  }
  const mina0 = nuevaMina(azar, [], []);
  const { tablero } = mina0;
  // Spec 087: en el modo base las metas son 🐉 dragón (de los azules), 🕷️ araña (de los verdes) y 🪨 roca, barajadas
  const tipos = casa ? barajar(Object.keys(NOMBRE_META), azar) : null;
  const metas = casa ? Object.fromEntries(METAS.map((k, i) => [k, { tipo: tipos[i], oro: false, abierta: false, vista: false }])) : mina0.metas;
  const jugadores = Array.from({ length: n }, (_, i) => ({
    nombre: i === TU ? 'Tú' : RIVALES[i - 1][0],
    color: i === TU ? '#f0be5a' : RIVALES[i - 1][1],
    enano: enanos[i],
    mano: mazo.splice(0, cartas),
    rotas: [],
    atrapado: false,
    robo: 0,                        // 0 = sin Robo; si no, en qué orden se jugó (para el orden de los robos)
    sabe: {},                       // metas que miró: { casilla: true si es oro } (modo base: { casilla: 'dragon' | 'arana' | 'roca' })
    vamos: null,                    // spec 087: la meta a la que dijo que hay que ir (puede ser mentira)
    conoce: {},                     // enanos que vio con la Inspección: { jugador: enano }
    dice: dice[i],                  // modo equipos: el color que dijo (puede ser mentira)
    // cuánto cree que cada uno es su enemigo (por lo que vio jugar); en el modo equipos parte de lo que cada uno dijo
    // (spec 078: el otro color es enemigo desde el principio; los del propio color, aliados mientras no hagan cosas raras)
    sospecha: sospechaInicial(enanos[i], i, dice, casa)
  }));
  return {
    ...previa,
    ronda: previa.ronda + 1,
    piezas,
    jugadores,
    sobrantes: enanos.slice(n),     // enanos sin repartir: el Cambio de sombreros toma de aquí
    mina: { piezas: [], tablero, metas },
    mazo,
    turno: previa.empieza,
    jugadas: 0,
    turnoN: 1,            // spec 078: número de turno de la ronda
    obras: [],            // spec 078: lo que se construyó y derrumbó, numerado { n, k, quien, texto, falta, derrumbe, derrumbada }
    numeros: {},          // spec 078: casilla → número de obra del camino que está puesto ahí
    robos: 0,
    fin: null,            // null | 'oro' | 'sin-cartas'
    conecto: null,
    conectoEnano: null,
    ultimo: null,
    registro: [],
    aviso: '',
    resultado: null,
    ...(casa ? { paso: PASO_NUEVO, reloj: { restante: previa.ronda === 0 ? RELOJ_PRIMERA : RELOJ_RONDA, agotado: false }, munecos: [null, null], usadas: {},
      fase: 'decir', capitan: { azul: null, verde: null }, ganador: null } : {})
  };
}
// Lo que cree al empezar uno de un equipo: el otro color es enemigo; los del propio color, aliados (spec 078)
// (spec 091: al que dice ser Jefe lo tienen como aliado: le sirve que llegue cualquiera)
const sospechaInicial = (enano, i, dice, casa) => dice.map((d, x) => (casa && equipoDe(enano) && x !== i ? (d === enano || d === 'jefe' ? -1 : 3) : 0));

// --- Spec 087: metas de cada equipo, capitanes y lo que cada uno dice ---
export const META_DE = { azul: 'dragon', verde: 'arana' };
export const NOMBRE_META = { dragon: '🐉 Dragón', arana: '🕷️ Araña', roca: '🪨 Roca' };
export const DONDE = ['de arriba', 'del medio', 'de abajo'];   // en el orden de METAS
const DUENO_META = { dragon: 'azul', arana: 'verde' };
const COLOR_DE = { azul: '🔵', verde: '🟢', jefe: '🎩' };
const anotar = (mesa, renglones) => ({ ...mesa, registro: [...renglones.reverse(), ...mesa.registro].slice(0, REGISTRO) });
const textoVamos = (mesa, x, k) => `🗣️ ${x === TU ? 'Dijiste' : `${mesa.jugadores[x].nombre} dice`}: «vamos a la meta ${DONDE[METAS.indexOf(k)]}».`;

// Al empezar la ronda dices tu color (puede ser mentira). Luego se sortea un capitán entre los que dicen cada color
// (el dado, si no se ponen de acuerdo) y cada capitán mira 1 meta en secreto. Si el capitán eres tú, eliges cuál (fase "mirar").
export function decirColor(mesa, color, azar) {
  // Spec 091: decir "Jefe" solo puede el Jefe
  if (!mesa.casa || mesa.fase !== 'decir' || !COLOR_DE[color] || (color === 'jefe' && mesa.jugadores[TU].enano !== 'jefe')) return mesa;
  const dice = mesa.jugadores.map((j, x) => (x === TU ? color : j.dice));
  let jugadores = mesa.jugadores.map((j, x) => ({ ...j, dice: dice[x], sospecha: x === TU ? j.sospecha : sospechaInicial(j.enano, x, dice, true).map((v, y) => (y === TU ? v : j.sospecha[y])) }));
  const capitan = {};
  for (const e of ['azul', 'verde']) {
    const dicen = dice.map((d, x) => (d === e ? x : -1)).filter(x => x >= 0);
    capitan[e] = dicen.length ? dicen[Math.floor(azar() * dicen.length)] : null;
  }
  const renglones = [
    { quien: TU, tipo: 'dice', clase: 'info', turno: 0, texto: `🗣️ Cada uno dijo su color: ${jugadores.map(j => `${j.nombre} ${COLOR_DE[j.dice]}`).join(' · ')}.` },
    { quien: TU, tipo: 'capitan', clase: 'info', turno: 0, texto: `👑 Capitanes (por dado): ${['azul', 'verde'].map(e => `${COLOR_DE[e]} ${capitan[e] === null ? 'nadie' : capitan[e] === TU ? 'Tú' : jugadores[capitan[e]].nombre}`).join(' · ')}.` }
  ];
  let siguiente = { ...mesa, jugadores, capitan, fase: capitan.azul === TU || capitan.verde === TU ? 'mirar' : null };
  for (const e of ['azul', 'verde']) {
    const x = capitan[e];
    if (x === null || x === TU) continue;
    const k = METAS[Math.floor(azar() * METAS.length)];
    jugadores = conJugador(siguiente.jugadores, x, { sabe: { ...siguiente.jugadores[x].sabe, [k]: mesa.mina.metas[k].tipo } });
    siguiente = { ...siguiente, jugadores };
    const vamos = queDice(siguiente, x, azar);
    renglones.push({ quien: x, tipo: 'capitan', clase: 'accion', turno: 0, texto: `👑 ${jugadores[x].nombre} miró una meta en secreto.` });
    if (vamos) { siguiente = { ...siguiente, jugadores: conJugador(siguiente.jugadores, x, { vamos }) }; renglones.push({ quien: x, tipo: 'vamos', clase: 'accion', turno: 0, texto: textoVamos(siguiente, x, vamos) }); }
  }
  return anotar(siguiente, renglones);
}

// Eres capitán: miras una meta en secreto (después dices lo que quieras con "🗣️ Vamos")
export function mirarComoCapitan(mesa, k) {
  const meta = mesa.mina.metas[k];
  if (mesa.fase !== 'mirar' || !meta) return mesa;
  const yo = mesa.jugadores[TU];
  const metas = { ...mesa.mina.metas, [k]: { ...meta, vista: true } };
  const de = DUENO_META[meta.tipo];
  return anotar({ ...mesa, fase: null, mina: { ...mesa.mina, metas }, jugadores: conJugador(mesa.jugadores, TU, { sabe: { ...yo.sabe, [k]: meta.tipo } }),
    aviso: `Miraste la meta ${DONDE[METAS.indexOf(k)]}: ${NOMBRE_META[meta.tipo]}${de ? ` (la de los ${de === 'azul' ? '🔵 azules' : '🟢 verdes'})` : ''}.` },
  [{ quien: TU, tipo: 'capitan', clase: 'accion', turno: 0, texto: '👑 Miraste una meta en secreto.' }]);
}

// "🗣️ Vamos a la meta…": cualquiera lo dice cuando quiera (verdad o mentira)
export function decirMeta(mesa, quien, k) {
  if (!mesa.casa || mesa.fin || mesa.fase || !METAS.includes(k) || !mesa.jugadores[quien] || mesa.jugadores[quien].vamos === k) return mesa;
  return anotar({ ...mesa, jugadores: conJugador(mesa.jugadores, quien, { vamos: k }) }, [{ quien, tipo: 'vamos', clase: 'accion', turno: mesa.turnoN, texto: textoVamos(mesa, quien, k) }]);
}

// Lo que dice un rival sobre la meta del color que dijo (null = se calla). El de ese equipo dice lo que cree (el capitán
// adivina si no está seguro); el infiltrado manda al equipo a su propia meta (si la sabe) o a una que no es; el saboteador,
// a una que no es. Sin azar no adivina.
function queDice(mesa, x, azar = null) {
  const j = mesa.jugadores[x];
  if (!META_DE[j.dice]) return null;   // spec 091: el que dice ser Jefe no habla por un equipo
  const para = j.dice;
  const real = equipoDe(j.enano);
  const capitan = mesa.capitan?.[para] === x;
  const tipo = k => (mesa.mina.metas[k].abierta ? mesa.mina.metas[k].tipo : j.sabe[k]) ?? null;
  if (real === para || j.enano === 'jefe') {   // el Jefe gana con cualquiera: dice lo que cree
    const posibles = metasDe(mesa, x, para);
    if (posibles.length === 1) return posibles[0];
    return capitan && azar ? posibles[Math.floor(azar() * posibles.length)] : null;
  }
  const suya = real && METAS.find(k => tipo(k) === META_DE[real] && !mesa.mina.metas[k].abierta);
  if (suya) return suya;
  const noEs = METAS.filter(k => tipo(k) && tipo(k) !== META_DE[para] && !mesa.mina.metas[k].abierta);
  if (noEs.length) return noEs[0];
  const desconocidas = METAS.filter(k => !tipo(k));
  return capitan && azar && desconocidas.length ? desconocidas[Math.floor(azar() * desconocidas.length)] : null;
}

// Las metas donde x cree que está la meta del equipo e: lo que sabe (Mapa, capitán, metas abiertas) y, para su propio
// equipo, lo que dicen los de su color en quienes confía (primero su capitán). Nunca mira lo que no le toca ver.
export function metasDe(mesa, x, e) {
  const yo = mesa.jugadores[x];
  const tipo = k => (mesa.mina.metas[k].abierta ? mesa.mina.metas[k].tipo : yo.sabe[k]) ?? null;
  const sabida = METAS.find(k => tipo(k) === META_DE[e]);
  if (sabida) return [sabida];
  let posibles = METAS.filter(k => !tipo(k));
  if (posibles.length <= 1) return posibles.length ? posibles : METAS.filter(k => !mesa.mina.metas[k].abierta);
  const mio = equipoDe(yo.enano);
  if (e === mio) {
    const confia = mesa.jugadores.map((j, y) => y).filter(y => y !== x && mesa.jugadores[y].dice === mio && posibles.includes(mesa.jugadores[y].vamos) && sospechaDe(mesa, x, y) <= 1)
      .sort((a, b) => (b === mesa.capitan?.[mio]) - (a === mesa.capitan?.[mio]) || sospechaDe(mesa, x, a) - sospechaDe(mesa, x, b));
    if (confia.length) return [mesa.jugadores[confia[0]].vamos];
  } else if (mio) {
    const mia = metasDe(mesa, x, mio);
    if (mia.length === 1 && posibles.includes(mia[0])) posibles = posibles.filter(k => k !== mia[0]);
  }
  return posibles;
}

// Los equipos cuyo túnel (sin puertas del otro color) llega a SU meta ya volteada
export function equiposQueLlegan(mina) {
  return ['azul', 'verde'].filter(e => {
    const k = METAS.find(m => mina.metas[m].abierta && mina.metas[m].tipo === META_DE[e]);
    if (!k) return false;
    const llegada = alcanzados(mina, e);
    return LADOS.some(l => llegada[vecino(k, l)]?.has(OPUESTO[l]));
  });
}

// Una carta abrió el dragón y la araña a la vez: quien la puso elige qué equipo gana
export function elegirGanador(mesa, equipo) {
  if (mesa.fase !== 'elegir' || !COLOR_DE[equipo]) return mesa;
  const texto = `${mesa.conecto === TU ? 'Elegiste' : `${mesa.jugadores[mesa.conecto].nombre} eligió`} que gane el equipo ${equipo === 'azul' ? '🔵 azul' : '🟢 verde'}.`;
  return avanzar(anotar({ ...mesa, fase: null, fin: 'meta', ganador: equipo, eligio: true }, [{ quien: mesa.conecto, tipo: 'elegir', clase: 'info', turno: mesa.turnoN, texto }]));
}

// --- Jugadas ---

const NOMBRE_CAMINO = c => c.escalera ? 'una escalera' : c.puerta ? `una puerta ${c.puerta === 'azul' ? '🔵 azul' : '🟢 verde'}` : c.forma === 'puente' ? 'un puente' : c.forma === 'curva-doble' ? 'una curva doble'
  : c.cristales ? `un camino con ${c.cristales} 💎` : !c.pasa ? 'un callejón sin salida' : { cruce: 'un cruce', t: 'una T', recto: 'un recto', curva: 'una curva' }[c.forma] ?? 'un camino';
const NOMBRE_ACCION = { mapa: 'Mapa del tesoro', derrumbe: 'Derrumbe', robo: 'Robo', quitamanos: '¡Quita las manos!', atrapado: 'Atrapado',
  libertad: 'Libertad', inspeccion: 'Inspección', sombreros: 'Cambio de sombreros', manos: 'Cambio de manos', tregua: '🥖 Provisiones' };
// Spec 099: en el modo base el Cambio de manos se llama 🔄 Relevo
export const textoCarta = (c, casa = false) => casa && c.tipo === 'manos' ? '🔄 Relevo' : c.tipo === 'camino' ? NOMBRE_CAMINO(c) : c.tipo === 'sabotaje' ? `${ICONO_HERRAMIENTA[c.herramienta]} ${c.herramienta} roto`
  : c.tipo === 'reparar' ? `Reparar ${c.arregla.map(h => ICONO_HERRAMIENTA[h]).join('')}` : NOMBRE_ACCION[c.tipo];

// Cartas que se juegan sobre un jugador (tocando su nombre)
export const A_JUGADOR = ['sabotaje', 'reparar', 'robo', 'quitamanos', 'atrapado', 'libertad', 'inspeccion', 'sombreros', 'manos'];
export const bloqueado = j => j.rotas.length > 0 || j.atrapado;
// Lo que alguien tiene enfrente y se puede quitar descartando 2
export const enfrente = j => [...j.rotas, ...(j.atrapado ? ['atrapado'] : []), ...(j.robo ? ['robo'] : [])];

// ¿Se le puede jugar esta carta a este jugador? (frente a cada uno, 1 copia de cada acción: p. 15)
export function puedeObjetivo(mesa, quien, carta, t) {
  const j = mesa.jugadores[t];
  if (!j || !carta) return false;
  switch (carta.tipo) {
    case 'sabotaje': return t !== quien && !j.rotas.includes(carta.herramienta);
    case 'reparar': return carta.arregla.some(h => j.rotas.includes(h));
    case 'robo': return t === quien && !j.robo;
    case 'quitamanos': return j.robo > 0;
    case 'atrapado': return t !== quien && !j.atrapado;
    case 'libertad': return j.atrapado;
    case 'inspeccion': return t !== quien;
    case 'sombreros': return mesa.sobrantes.length > 0;
    case 'manos': return !mesa.casa && t !== quien;   // spec 093: en el modo base es el reseteo, sin jugador
    default: return false;
  }
}

const sacar = (mano, ...indices) => mano.filter((_, j) => !indices.includes(j));
const robar = (mano, mazo, n = 1) => ({ mano: [...mano, ...mazo.slice(0, n)], mazo: mazo.slice(n) });
const conJugador = (jugadores, i, cambio) => jugadores.map((j, x) => (x === i ? { ...j, ...cambio } : j));
// Spec 081: en el modo base los caminos se ponen con la regla libre (basta con que sigan el túnel)
export const minaDe = mesa => ({ ...mesa.mina, libre: !!mesa.casa });
// Spec 093: la mina como la ve quien va a construir: si dijo un color, no construye detrás de las puertas del otro (el Jefe, por cualquiera)
export const minaPara = (mesa, x) => ({ ...minaDe(mesa), construye: mesa.casa && mesa.jugadores[x].enano !== 'jefe' && META_DE[mesa.jugadores[x].dice] ? mesa.jugadores[x].dice : null });
// Spec 093: ¿se puede derrumbar este camino? (el inicio y la postal nunca; en el modo base, tampoco las escaleras)
export const derrumbable = (mesa, c) => !!c && !c.inicio && !c.fijo && !(mesa.casa && c.escalera);
// Azar con semilla para barajar dentro de una jugada (la lógica no usa Math.random)
const azarDe = semilla => { let a = semilla >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// Saca de la lista una carta de cada tipo de las dadas
const quitarTipos = (lista, cartas) => { const l = [...lista]; for (const c of cartas) { const x = l.findIndex(y => tipoDe(y) === tipoDe(c)); if (x >= 0) l.splice(x, 1); } return l; };
const vistaMina = (mesa, mano) => ({ ...minaDe(mesa), mano, mazo: mesa.mazo, jugadas: 0, fin: null, aviso: '' });
const error = (mesa, motivo) => ({ ...mesa, aviso: motivo });
const REGISTRO = 400;   // renglones que se guardan (la ronda entera)
const el = (j, x) => (x === TU ? 'ti' : j.nombre);

// Aplica una jugada. Si no se puede, devuelve la mesa igual con el motivo en "aviso" (el turno no cambia).
export function jugar(mesa, quien, accion, motivo = '') {
  if (mesa.fin) return mesa;
  if (mesa.fase) return error(mesa, mesa.fase === 'decir' ? 'Primero di tu color.' : mesa.fase === 'mirar' ? 'Primero mira una meta (eres capitán).' : 'Elige qué equipo gana.');
  if (quien !== mesa.turno) return error(mesa, 'No es tu turno.');
  const casa = mesa.casa;
  const yo = mesa.jugadores[quien];
  // Modo equipos: hasta una acción y hasta un camino por turno; "terminar" cierra el turno y "pasar" solo si no jugaste nada
  const lugar = accion.tipo === 'camino' ? 'camino' : accion.tipo === 'pasar' || accion.tipo === 'terminar' ? null : 'accion';
  const jugo = casa && (mesa.paso.accion || mesa.paso.camino);
  if (accion.tipo === 'terminar') return jugo ? cerrarTurno(mesa) : error(mesa, 'Juega algo primero, o pasa descartando 1 carta.');
  if (casa && accion.tipo === 'pasar' && jugo) return error(mesa, 'Ya jugaste: toca **Terminar turno**.');
  if (casa && lugar && mesa.paso[lugar]) return error(mesa, lugar === 'camino' ? 'Ya pusiste un camino en este turno.' : 'Ya usaste tu acción en este turno.');
  const i = accion.indices ? accion.indices[0] : accion.i;
  const carta = yo.mano[i];
  if (!carta) return error(mesa, 'Elige una carta de tu mano.');
  // En el modo equipos no se roba enseguida: al cerrar el turno, 1 por cada carta jugada (los descartes no se reponen)
  const tomar = (mano, mazo) => (casa ? { mano, mazo } : robar(mano, mazo));
  const nombre = yo.nombre;
  const yoMismo = quien === TU;
  const dice = (tu, otro) => (yoMismo ? tu : `${nombre} ${otro}`);   // "Pusiste…" o "Ana puso…"
  let siguiente, texto, aviso = '';

  // Spec 099: con la figura del saboteur enfrente no se construye ni se derrumba
  if (casa && ['derrumbe', 'descartar3', 'camino'].includes(accion.tipo) && senalado(mesa, quien)) {
    return error(mesa, `Tienes la 🧍 figura del saboteur enfrente: no puedes ${accion.tipo === 'camino' ? 'construir' : 'derrumbar'}. Pásasela a otro descartando 2.`);
  }
  // Spec 093: las escaleras no se derrumban
  if (casa && (accion.tipo === 'derrumbe' || accion.tipo === 'descartar3') && mesa.mina.tablero[accion.k]?.escalera) {
    return error(mesa, '🪜 Las escaleras no se derrumban: donde quedan, ahí quedan.');
  }
  if (casa && accion.tipo === 'tregua') {   // spec 099: 🥖 Provisiones, todos completan su mano (y nada más)
    if (carta.tipo !== 'tregua') return error(mesa, 'Esa carta no es Provisiones.');
    const mazo = [...mesa.mazo];
    const n = mesa.jugadores.length;
    const manos = mesa.jugadores.map((j, x) => (x === quien ? sacar(j.mano, i) : j.mano));
    for (let d = 0; d < n; d++) { const x = (quien + d) % n; manos[x] = [...manos[x], ...mazo.splice(0, Math.max(0, MANO_CASA - manos[x].length))]; }
    siguiente = { ...mesa, mazo, usadas: { ...(mesa.usadas ?? {}), tregua: (mesa.usadas?.tregua ?? 0) + 1 }, jugadores: mesa.jugadores.map((j, x) => ({ ...j, mano: manos[x] })) };
    texto = dice('Jugaste 🥖 Provisiones', 'jugó 🥖 Provisiones') + `: todos completan su mano hasta ${MANO_CASA}.`;
  } else if (casa && accion.tipo === 'manos') {   // spec 093: el Cambio de manos es el reseteo; spec 099: se llama 🔄 Relevo
    if (carta.tipo !== 'manos') return error(mesa, 'Esa carta no es el Relevo.');
    const usadas = { ...(mesa.usadas ?? {}), manos: (mesa.usadas?.manos ?? 0) + 1 };
    // Spec 097: el descarte vuelve al mazo y cada uno completa su mano (nadie pierde lo que tiene). El mazo nuevo es la
    // caja menos la mina, las manos y los reseteos y treguas ya jugados (la carta jugada sale del juego).
    const manos = mesa.jugadores.map((j, x) => (x === quien ? sacar(j.mano, i) : j.mano));
    let resto = quitarTipos(mazoCasa(mesa.opciones.mazo), Object.values(mesa.mina.tablero).filter(c => c.tipo === 'camino' && !c.inicio && !c.fijo));
    resto = quitarTipos(resto, manos.flat());
    resto = quitarTipos(resto, [...Array(usadas.manos).fill({ tipo: 'manos' }), ...Array(usadas.tregua ?? 0).fill({ tipo: 'tregua' })]);
    const mazo = barajar(resto, azarDe(accion.semilla ?? mesa.turnoN * 7919));
    const n = mesa.jugadores.length;
    for (let d = 0; d < n; d++) { const x = (quien + d) % n; manos[x] = [...manos[x], ...mazo.splice(0, Math.max(0, MANO_CASA - manos[x].length))]; }
    siguiente = { ...mesa, mazo, usadas, jugadores: mesa.jugadores.map((j, x) => ({ ...j, mano: manos[x] })) };
    texto = dice('Jugaste el 🔄 Relevo', 'jugó el 🔄 Relevo') + `: el descarte vuelve al mazo y cada uno completa su mano hasta ${MANO_CASA}.`;
  } else if (accion.tipo === 'muneco') {   // spec 099: la 🧍 figura del saboteur. Ponerla: descartas 3; pasarla (solo quien la tiene): descartas 2
    if (!casa) return error(mesa, 'Esa jugada no existe.');
    const { j, x: k3, objetivo: t } = accion;
    const m = munecoQueMueve(mesa, quien);
    if (m < 0) return error(mesa, 'Las 2 figuras ya están puestas: solo las pasa quien las tiene enfrente.');
    const pasa = !!mesa.munecos[m];
    const distintas = [i, j, ...(pasa ? [] : [k3])];
    if (distintas.some(x => x === undefined || !yo.mano[x]) || new Set(distintas).size !== distintas.length) {
      return error(mesa, pasa ? 'Para pasarla descartas 2 cartas.' : 'Para ponerla descartas 3 cartas.');
    }
    if (!mesa.jugadores[t] || t === quien) return error(mesa, 'La figura va frente a otro jugador.');
    if (senalado(mesa, t)) return error(mesa, `${mesa.jugadores[t].nombre} ya tiene una figura enfrente.`);
    const munecos = mesa.munecos.map((x, y) => (y === m ? { objetivo: t, desde: mesa.turnoN } : x));
    const { mano, mazo } = tomar(sacar(yo.mano, ...distintas), mesa.mazo);
    siguiente = { ...mesa, munecos, mazo, jugadores: conJugador(mesa.jugadores, quien, { mano }) };
    const a = t === TU ? 'ti' : mesa.jugadores[t].nombre;
    texto = pasa ? dice(`Descartaste 2 y le pasaste la 🧍 figura a ${a}`, `descartó 2 y le pasó la 🧍 figura a ${a}`)
      : dice(`Descartaste 3 y señalaste a ${a} con la 🧍 figura del saboteur`, `descartó 3 y señaló a ${a} con la 🧍 figura del saboteur`);
    texto += ': no puede construir ni derrumbar.';
  } else if (accion.tipo === 'camino' || accion.tipo === 'derrumbe') {
    if (carta.tipo !== accion.tipo) return error(mesa, accion.tipo === 'camino' ? 'Esa carta no es un camino.' : 'Esa carta no es un derrumbe.');
    if (accion.tipo === 'camino' && bloqueado(yo)) return error(mesa, yo.atrapado ? 'Estás Atrapado: no puedes poner caminos. Pide Libertad, descarta 2 o juega otra carta.' : 'Con una herramienta rota no puedes poner caminos: repárala, descarta 2 o juega otra carta.');
    const antes = mesa.mina.metas;
    const vista = { ...vistaMina(mesa, yo.mano), ...(casa ? { mazo: [] } : {}) };
    const r = accion.tipo === 'camino' ? ponerCamino({ ...vista, construye: minaPara(mesa, quien).construye }, i, accion.k, accion.girada) : usarDerrumbe(vista, i, accion.k);
    if (!r.jugadas) return error(mesa, r.aviso);
    siguiente = { ...mesa, mina: { piezas: [], tablero: r.tablero, metas: r.metas }, mazo: casa ? mesa.mazo : r.mazo, jugadores: conJugador(mesa.jugadores, quien, { mano: r.mano }) };
    if (accion.tipo === 'derrumbe') texto = dice('Derrumbaste', 'derrumbó') + ` ${NOMBRE_CAMINO(mesa.mina.tablero[accion.k])}.`;
    else {
      const abiertas = METAS.filter(k => r.metas[k].abierta && !antes[k].abierta);
      texto = dice('Pusiste', 'puso') + ` ${NOMBRE_CAMINO(r.tablero[accion.k])}.`;
      if (casa) texto += abiertas.map(k => ` ${yoMismo ? 'Volteaste' : 'Volteó'} la meta ${DONDE[METAS.indexOf(k)]}: ${NOMBRE_META[r.metas[k].tipo]}.`).join('');
      else if (abiertas.some(k => r.metas[k].oro)) { siguiente.fin = 'oro'; siguiente.conecto = quien; siguiente.conectoEnano = yo.enano; texto += yoMismo ? ' 🥇 ¡Llegaste al oro!' : ' 🥇 ¡Llegó al oro!'; }
      else if (abiertas.length) texto += yoMismo ? ' Volteaste una meta: era roca 🪨.' : ' Volteó una meta: era roca 🪨.';
    }
  } else if (accion.tipo === 'mapa') {
    if (carta.tipo !== 'mapa') return error(mesa, 'Esa carta no es un mapa.');
    const meta = mesa.mina.metas[accion.k];
    if (!meta || meta.abierta) return error(mesa, 'Toca una meta que siga boca abajo.');
    const metas = yoMismo ? { ...mesa.mina.metas, [accion.k]: { ...meta, vista: true } } : mesa.mina.metas;
    const { mano, mazo } = tomar(sacar(yo.mano, i), mesa.mazo);
    siguiente = { ...mesa, mina: { ...mesa.mina, metas }, mazo, jugadores: conJugador(mesa.jugadores, quien, { mano, sabe: { ...yo.sabe, [accion.k]: casa ? meta.tipo : meta.oro } }) };
    texto = dice('Miraste', 'miró') + ` la meta ${DONDE[METAS.indexOf(accion.k)]} en secreto.`;
    if (yoMismo) aviso = casa ? `Miraste: ${NOMBRE_META[meta.tipo]}${DUENO_META[meta.tipo] ? ` (la de los ${DUENO_META[meta.tipo] === 'azul' ? '🔵 azules' : '🟢 verdes'})` : ''}.`
      : meta.oro ? 'Miraste: ¡ahí está el oro! 🥇' : 'Miraste: ahí hay roca 🪨.';
    // Spec 087: un rival que miró una meta puede contarlo (o mentir) con "🗣️ Vamos"
    if (casa && !yoMismo) {
      const vamos = queDice(siguiente, quien);
      if (vamos && vamos !== yo.vamos) { siguiente.jugadores = conJugador(siguiente.jugadores, quien, { vamos }); texto += ` ${textoVamos(siguiente, quien, vamos)}`; }
    }
  } else if (A_JUGADOR.includes(accion.tipo)) {
    if (carta.tipo !== accion.tipo) return error(mesa, `Esa carta no es ${NOMBRE_ACCION[accion.tipo] ?? 'esa acción'}.`);
    const t = accion.tipo === 'robo' ? quien : accion.objetivo;
    const otro = mesa.jugadores[t];
    if (!otro) return error(mesa, 'Toca a un jugador de la mesa.');
    if (!puedeObjetivo(mesa, quien, carta, t)) return error(mesa, motivoNo(mesa, quien, carta, t));
    const resto = sacar(yo.mano, i);
    let jugadores = mesa.jugadores;
    let mazo = mesa.mazo;
    let sobrantes = mesa.sobrantes;
    let robos = mesa.robos;
    const cambia = cambio => { jugadores = conJugador(jugadores, t, cambio); };
    const a = t === TU ? 'a ti' : `a ${otro.nombre}`;
    switch (carta.tipo) {
      case 'sabotaje': {
        cambia({ rotas: [...otro.rotas, carta.herramienta] });
        const h = ICONO_HERRAMIENTA[carta.herramienta];
        texto = yoMismo ? `Le rompiste ${h} a ${otro.nombre}.` : t === TU ? `${nombre} te rompió ${h}.` : `${nombre} le rompió ${h} a ${otro.nombre}.`;
        break;
      }
      case 'reparar': {
        const arregla = accion.herramienta && carta.arregla.includes(accion.herramienta) && otro.rotas.includes(accion.herramienta)
          ? accion.herramienta : carta.arregla.find(h => otro.rotas.includes(h));
        cambia({ rotas: otro.rotas.filter(h => h !== arregla) });
        const h = ICONO_HERRAMIENTA[arregla];
        texto = t === quien ? dice(`Te reparaste ${h}.`, `se reparó ${h}.`) : yoMismo ? `Le reparaste ${h} a ${otro.nombre}.` : t === TU ? `${nombre} te reparó ${h}.` : `${nombre} le reparó ${h} a ${otro.nombre}.`;
        break;
      }
      case 'robo': robos++; cambia({ robo: robos }); texto = dice('Pusiste un 💰 Robo frente a ti.', 'puso un 💰 Robo frente a sí.'); break;
      case 'quitamanos': cambia({ robo: 0 }); texto = dice(`Le quitaste el 💰 Robo ${t === TU ? 'a ti mismo' : a}.`, t === quien ? 'se quitó su 💰 Robo.' : `le quitó el 💰 Robo ${a}.`); break;
      case 'atrapado': cambia({ atrapado: true }); texto = yoMismo ? `Dejaste ⛓️ Atrapado a ${otro.nombre}.` : t === TU ? `${nombre} te dejó ⛓️ Atrapado.` : `${nombre} dejó ⛓️ Atrapado a ${otro.nombre}.`; break;
      case 'libertad': cambia({ atrapado: false }); texto = t === quien ? dice('Te liberaste 🔓.', 'se liberó 🔓.') : dice(`Liberaste 🔓 a ${otro.nombre}.`, `liberó 🔓 ${a}.`); break;
      case 'inspeccion': {
        jugadores = conJugador(jugadores, quien, { conoce: { ...yo.conoce, [t]: otro.enano } });
        texto = dice(`Inspeccionaste a ${otro.nombre} 👁️.`, `inspeccionó ${a} 👁️.`);
        if (yoMismo) aviso = `${otro.nombre} es **${NOMBRE_ENANO[otro.enano]}**.`;
        break;
      }
      case 'sombreros': {
        const nuevo = sobrantes[0];
        sobrantes = [...sobrantes.slice(1), otro.enano];
        cambia({ enano: nuevo });
        jugadores = jugadores.map(j => { const { [t]: _, ...conoce } = j.conoce; return { ...j, conoce }; });   // lo que sabían de él ya no vale
        texto = t === quien ? dice('Te cambiaste el sombrero 🎩.', 'se cambió el sombrero 🎩.') : dice(`Le cambiaste el sombrero 🎩 a ${otro.nombre}.`, `le cambió el sombrero 🎩 ${a}.`);
        if (t === TU) aviso = `🎩 Te cambiaron el enano: ahora eres **${NOMBRE_ENANO[nuevo]}**.`;
        break;
      }
      case 'manos': {   // intercambias toda la mano; al final del turno roba el otro, no tú (p. 15)
        const r = robar(resto, mazo);
        jugadores = conJugador(jugadores, quien, { mano: otro.mano });
        jugadores = conJugador(jugadores, t, { mano: r.mano });
        mazo = r.mazo;
        texto = dice(`Cambiaste tu mano con ${otro.nombre} 🔄.`, `cambió su mano con ${t === TU ? 'la tuya' : otro.nombre} 🔄.`);
        break;
      }
    }
    if (carta.tipo !== 'manos') {
      const r = tomar(resto, mazo);
      jugadores = conJugador(jugadores, quien, { mano: r.mano });
      mazo = r.mazo;
    }
    siguiente = { ...mesa, mazo, jugadores, sobrantes, robos };
  } else if (accion.tipo === 'pasar') {
    // Descartas 1 y robas 1
    const indices = [...new Set(accion.indices ?? [i])];
    if (indices.length > 1 || indices.some(x => !yo.mano[x])) return error(mesa, 'Pasa descartando 1 carta.');
    const { mano, mazo } = robar(sacar(yo.mano, ...indices), mesa.mazo, indices.length);
    siguiente = { ...mesa, mazo, jugadores: conJugador(mesa.jugadores, quien, { mano }) };
    const n = indices.length;
    texto = dice(`Pasaste (descartaste ${n} carta${n > 1 ? 's' : ''}).`, `pasó (descartó ${n} carta${n > 1 ? 's' : ''}).`);
  } else if (accion.tipo === 'descartar2') {   // descartas 2, quitas 1 carta de enfrente y robas solo 1 (spec 069 y p. 15)
    const { j } = accion;
    const quitables = enfrente(yo);
    if (!quitables.length) return error(mesa, 'No tienes nada enfrente que quitar.');
    if (j === undefined || j === i || !yo.mano[j]) return error(mesa, 'Elige otra carta para descartar.');
    const quita = quitables.includes(accion.quita) ? accion.quita : quitables[0];
    const { mano, mazo } = tomar(sacar(yo.mano, i, j), mesa.mazo);
    const cambio = quita === 'atrapado' ? { atrapado: false } : quita === 'robo' ? { robo: 0 } : { rotas: yo.rotas.filter(h => h !== quita) };
    siguiente = { ...mesa, mazo, jugadores: conJugador(mesa.jugadores, quien, { mano, ...cambio }) };
    const icono = ICONO_HERRAMIENTA[quita] ?? (quita === 'atrapado' ? '⛓️' : '💰');
    texto = dice(`Descartaste 2 y te quitaste ${icono}.`, `descartó 2 y se quitó ${icono}.`);
  } else if (accion.tipo === 'descartar3' && casa) {   // spec 077: descartas 3 y derrumbas un camino (como la carta Derrumbe)
    const indices = [...new Set(accion.indices ?? [])];
    if (indices.length !== 3 || indices.some(x => !yo.mano[x])) return error(mesa, 'Elige 3 cartas para descartar.');
    const resto = sacar(yo.mano, ...indices);
    const r = usarDerrumbe({ ...vistaMina(mesa, [...resto, { tipo: 'derrumbe' }]), mazo: [] }, resto.length, accion.k);
    if (!r.jugadas) return error(mesa, r.aviso);
    siguiente = { ...mesa, mina: { piezas: [], tablero: r.tablero, metas: r.metas }, jugadores: conJugador(mesa.jugadores, quien, { mano: r.mano }) };
    texto = dice('Descartaste 3 y derrumbaste', 'descartó 3 y derrumbó') + ` ${NOMBRE_CAMINO(mesa.mina.tablero[accion.k])}.`;
  } else return error(mesa, 'Esa jugada no existe.');

  // Spec 087: gana el equipo cuyo túnel llega a su meta; si llegan los dos a la vez, quien jugó elige
  if (casa && ['camino', 'derrumbe', 'descartar3'].includes(accion.tipo)) {
    const llegan = equiposQueLlegan(siguiente.mina);
    const abiertasAhora = METAS.filter(k => siguiente.mina.metas[k].abierta && !mesa.mina.metas[k].abierta);
    for (const k of abiertasAhora) {
      const de = DUENO_META[siguiente.mina.metas[k].tipo];
      if (de && !llegan.includes(de)) texto += ` Una puerta ${COLOR_DE[OTRO_EQUIPO[de]]} le cierra el paso al equipo ${COLOR_DE[de]}: sigue la ronda.`;
    }
    if (llegan.length) {
      siguiente = { ...siguiente, conecto: quien, conectoEnano: yo.enano };
      if (llegan.length === 1) { siguiente.fin = 'meta'; siguiente.ganador = llegan[0]; }
      else if (yoMismo) { siguiente.fase = 'elegir'; aviso = 'Tu carta abrió **el dragón y la araña** a la vez: elige qué equipo gana.'; }
      else { siguiente.fin = 'meta'; siguiente.ganador = equipoDe(yo.enano) ?? (META_DE[yo.dice] ? yo.dice : mesa.turnoN % 2 ? 'azul' : 'verde'); siguiente.eligio = true; }
    }
  }
  siguiente.aviso = aviso;
  siguiente = sospechar(mesa, siguiente, quien, accion, carta);
  const obra = ['camino', 'derrumbe', 'descartar3'].includes(accion.tipo);
  // Spec 080: la carta va en el registro solo si la jugada es pública (lo descartado es secreto); el camino, ya girado
  const publica = !['pasar', 'descartar2', 'descartar3', 'muneco'].includes(accion.tipo);
  const cartaVista = accion.tipo === 'camino' ? siguiente.mina.tablero[accion.k] : publica ? carta : null;
  siguiente.registro = [{ quien, tipo: accion.tipo, texto, motivo, turno: mesa.turnoN, clase: obra ? 'obra' : 'accion', objetivo: accion.objetivo ?? null, carta: cartaVista ?? null }, ...mesa.registro].slice(0, REGISTRO);
  if (obra) siguiente = anotarObra(siguiente, quien, accion, texto);
  siguiente.jugadas = mesa.jugadas + 1;
  siguiente.ultimo = quien;
  if (siguiente.fase === 'elegir') return siguiente;   // spec 087: el turno espera a que elijas
  if (casa && lugar) {
    const cuenta = accion.tipo !== 'manos' && accion.tipo !== 'tregua';   // spec 090: descartar 2 o 3 también repone 1; spec 093: reseteo y tregua ya rellenan
    // Spec 093: el reseteo y la tregua dejan la mano en 6: lo que había por robar de antes en el turno ya no se roba
    const rellena = casa && (accion.tipo === 'manos' || accion.tipo === 'tregua');
    siguiente.paso = { ...mesa.paso, [lugar]: true, robar: rellena ? 0 : mesa.paso.robar + (cuenta ? 1 : 0) };
    const listo = siguiente.paso.accion && siguiente.paso.camino;
    return siguiente.fin || listo || !siguiente.jugadores[quien].mano.length ? cerrarTurno(siguiente) : siguiente;
  }
  return avanzar(siguiente);
}

// Spec 078: el registro de construcción, numerado, con lo que le falta a cada equipo después de cada obra
function anotarObra(mesa, quien, accion, texto) {
  const n = mesa.obras.length + 1;
  const derrumbe = accion.tipo !== 'camino';
  const obras = derrumbe ? mesa.obras.map(o => (o.k === accion.k && !o.derrumbe && !o.derrumbada ? { ...o, derrumbada: true } : o)) : mesa.obras;
  const { [accion.k]: _, ...resto } = mesa.numeros;
  const numeros = derrumbe ? resto : { ...mesa.numeros, [accion.k]: n };
  const carta = derrumbe ? null : mesa.mina.tablero[accion.k];   // spec 080: para la miniatura del registro
  return { ...mesa, numeros, obras: [...obras, { n, k: accion.k, quien, texto, turno: mesa.turnoN, derrumbe, derrumbada: false, falta: faltan(mesa), carta }] };
}

// Cuántas cartas le faltan al túnel para tocar una meta boca abajo (lo que ve toda la mesa). En el modo equipos, para cada
// equipo (las puertas del otro color le cierran el paso); 15 o más es "cerrado".
// Spec 087: en el modo base, hasta la meta que podría ser de ese equipo (su meta volteada, o las boca abajo)
export function faltan(mesa) {
  const metas = METAS.filter(k => !mesa.mina.metas[k].abierta);
  if (!mesa.casa) return { todos: distancia(mesa.mina, metas) };
  const de = e => { const suya = METAS.find(k => mesa.mina.metas[k].abierta && mesa.mina.metas[k].tipo === META_DE[e]); return suya ? [suya] : metas; };
  return { azul: distancia(mesa.mina, de('azul'), 'azul'), verde: distancia(mesa.mina, de('verde'), 'verde') };
}

// Modo equipos: al terminar el turno se roba 1 por cada carta jugada y pasa al siguiente
function cerrarTurno(mesa) {
  if (mesa.fin) return avanzar(mesa);
  const { mano, mazo } = robar(mesa.jugadores[mesa.turno].mano, mesa.mazo, mesa.paso.robar);
  return avanzar({ ...mesa, mazo, jugadores: conJugador(mesa.jugadores, mesa.turno, { mano }), paso: PASO_NUEVO });
}

// Modo equipos: la vista descuenta el tiempo. En 0 se termina la vuelta en curso (al volver al que empezó, se acaba la ronda).
export function descontarReloj(mesa, ms) {
  if (!mesa.casa || mesa.fin || mesa.fase || mesa.reloj.agotado) return mesa;
  const restante = Math.max(0, mesa.reloj.restante - ms);
  if (restante > 0) return { ...mesa, reloj: { ...mesa.reloj, restante } };
  const aviso = { quien: mesa.turno, tipo: 'reloj', clase: 'info', turno: mesa.turnoN, texto: '⏰ ¡Se acabó el tiempo! Se termina esta vuelta.' };
  return { ...mesa, reloj: { restante: 0, agotado: true }, registro: [aviso, ...mesa.registro].slice(0, REGISTRO) };
}

function motivoNo(mesa, quien, carta, t) {
  const j = mesa.jugadores[t];
  switch (carta.tipo) {
    case 'sabotaje': return t === quien ? 'El sabotaje se le pone a otro jugador.' : `${j.nombre} ya tiene esa herramienta rota: no se repite.`;
    case 'reparar': return 'Esa reparación no le sirve: no tiene esa herramienta rota.';
    case 'robo': return t !== quien ? 'El Robo se pone frente a ti.' : 'Ya tienes un Robo enfrente.';
    case 'quitamanos': return 'Ese jugador no tiene un Robo enfrente.';
    case 'atrapado': return t === quien ? 'Atrapado se le pone a otro jugador.' : `${j.nombre} ya está Atrapado.`;
    case 'libertad': return 'Ese jugador no está Atrapado.';
    case 'sombreros': return 'No quedan enanos sin repartir para cambiar.';
    default: return 'Elige a otro jugador.';
  }
}

// Pasa el turno al siguiente que tenga cartas; si nadie tiene, termina la ronda
function avanzar(mesa) {
  if (mesa.fin) return terminar(mesa);
  const n = mesa.jugadores.length;
  for (let paso = 1; paso <= n; paso++) {
    const t = (mesa.turno + paso) % n;
    if (mesa.reloj?.agotado && t === mesa.empieza) return terminar({ ...mesa, fin: 'tiempo' });
    if (mesa.jugadores[t].mano.length) return empezarTurno(mesa, t);
  }
  return terminar({ ...mesa, fin: 'sin-cartas' });
}

// Spec 086: en la Práctica la figura ya no apura (la cuenta de 10 segundos queda solo como regla escrita)
function empezarTurno(mesa, t) {
  return { ...mesa, turno: t, turnoN: (mesa.turnoN ?? 1) + 1 };
}

// --- La 🧍 figura del saboteur (spec 099; antes el muñeco de la 092) ---
// Las 2 figuras son de todos. Ponerla es la acción del turno y cuesta 3 descartes (solo si hay una libre); quien la tiene
// enfrente no construye ni derrumba, y solo se la quita pasándosela a otro (su acción, 2 descartes). Nunca vuelve al centro.
// munecos: [{ objetivo, desde } | null, …]
export const senalado = (mesa, x) => !!mesa.munecos?.some?.(m => m && m.objetivo === x);
// Qué figura usa quien juega: la que tiene enfrente (la pasa); si no, una libre (la pone); si no hay, -1
export function munecoQueMueve(mesa, quien) {
  const mio = mesa.munecos.findIndex(x => x && x.objetivo === quien);
  return mio >= 0 ? mio : mesa.munecos.findIndex(x => !x);
}
export const descartesFigura = (mesa, quien) => (senalado(mesa, quien) ? 2 : 3);

// --- Fin de la ronda y oro (juego base: págs. 8–9; Saboteur 2: págs. 10–11 y 16) ---

function terminar(mesa) {
  const n = mesa.jugadores.length;
  const ganado = Array(n).fill(0);
  const texto = [];
  // Spec 081: en el modo base el Atrapado solo frena mientras se juega; al final cobra y roba como todos
  const libre = x => mesa.casa || !mesa.jugadores[x].atrapado;
  const nombre = x => mesa.jugadores[x].nombre;
  let mazoOro = mesa.mazoOro;
  let ganan = null;
  const atrapados = mesa.jugadores.map((j, x) => (libre(x) ? -1 : x)).filter(x => x >= 0);

  if (mesa.casa) {
    // Spec 087: gana el equipo que llega a su meta (🔵 dragón, 🟢 araña), 1 oro a cada uno; si nadie llega, el saboteador
    // (tantos oros como jugadores tiene el equipo más grande, spec 083)
    const enanos = mesa.jugadores.map(j => j.enano);
    const haySab = enanos.includes('saboteador');
    const equipo = Math.max(...['azul', 'verde'].map(e => enanos.filter(x => x === e).length));
    let equipos = [], saboteador = false;
    if (mesa.fin === 'meta') {
      const e = mesa.ganador;
      const quien = `${mesa.conecto === TU ? 'Tú' : nombre(mesa.conecto)} (${NOMBRE_ROL[mesa.conectoEnano] ?? NOMBRE_ENANO[mesa.conectoEnano]})`;
      texto.push(mesa.eligio ? `${quien} abrió el camino al 🐉 dragón y a la 🕷️ araña a la vez y eligió: **gana el equipo ${e === 'azul' ? '🔵 azul' : '🟢 verde'}**.`
        : `${quien} abrió el camino: el túnel llega ${e === 'azul' ? 'al 🐉 dragón y los azules' : 'a la 🕷️ araña y los verdes'} pueden pasar. **Gana el equipo ${e === 'azul' ? '🔵 azul' : '🟢 verde'}**, sin importar quién puso la carta.`);
      equipos = [e];
    } else {
      texto.push(mesa.fin === 'tiempo' ? '⏰ Se acabó el tiempo y ningún equipo llegó a su meta.' : 'Nadie puede jugar y ningún equipo llegó a su meta.');
      saboteador = haySab;
      texto.push(haySab ? '**Gana el saboteador.**' : 'No hay saboteador: **nadie** gana esta ronda.');
    }
    mesa.jugadores.forEach((j, x) => {
      if (!libre(x)) return;
      if (equipos.includes(j.enano)) ganado[x] = 1;
      if (j.enano === 'saboteador' && saboteador) ganado[x] = equipo;
      if (j.enano === 'jefe' && equipos.length) ganado[x] = 1;   // spec 090: el Jefe gana con cualquier equipo
    });
    if (equipos.length) texto.push(`🪙 **1 oro** a cada uno del equipo ${equipos.map(e => (e === 'azul' ? '🔵 azul' : '🟢 verde')).join(' y del ')}${enanos.includes('jefe') ? ', y 1 al 🎩 Jefe (gana con cualquier equipo)' : ''}.`);
    else if (enanos.includes('jefe')) texto.push('🎩 El Jefe pierde: solo pierde cuando gana el saboteador.');
    if (saboteador) texto.push(`🪙 El saboteador se lleva **${equipo} oro${equipo === 1 ? '' : 's'}** (lo de un equipo).`);
    ganan = saboteador ? 'saboteador' : equipos[0] ?? null;
  } else if (!mesa.piezas.includes('equipos')) {
    if (mesa.fin === 'oro') {
      ganan = 'buscadores';
      // Desde quien conectó hacia la derecha (antihorario): cada buscador escoge 1 carta de oro (aquí, la mejor que queda)
      const orden = [];
      for (let paso = 0; paso < n; paso++) { const x = (mesa.conecto - paso + n) % n; if (mesa.jugadores[x].enano === 'buscador' && libre(x)) orden.push(x); }
      const cartas = mazoOro.slice(0, orden.length).sort((a, b) => b - a);
      mazoOro = mazoOro.slice(orden.length);
      orden.forEach((x, idx) => { ganado[x] = cartas[idx] ?? 0; });
      texto.push(`${mesa.conecto === TU ? 'Llegaste' : `${nombre(mesa.conecto)} llegó`} al oro: **ganan los buscadores**.` +
        (orden.length ? ` Se sacan ${orden.length} cartas de oro y cada buscador escoge 1, empezando por ${orden[0] === TU ? 'ti' : nombre(orden[0])} y hacia la derecha.` : ''));
      if (mesa.conectoEnano === 'saboteador') texto.push('Lo conectó un saboteador, pero igual ganan los buscadores.');
    } else {
      const sab = mesa.jugadores.map((j, x) => (j.enano === 'saboteador' && libre(x) ? x : -1)).filter(x => x >= 0);
      if (sab.length) {
        ganan = 'saboteadores';
        const p = deCuadro(mesa.cuadros.pepitas, sab.length);
        sab.forEach(x => { ganado[x] = p; });
        texto.push(`Nadie llegó al oro: **ganan los saboteadores**. Son ${sab.length}: ${p} pepitas a cada uno.`);
      } else texto.push('Nadie llegó al oro y no había saboteadores: **nadie** recibe oro esta ronda.');
    }
  } else {
    // Con Equipos se usa la misma cuenta que en Solo, con los enanos que de verdad están en la mesa
    const enanos = mesa.jugadores.map(j => j.enano);
    const roles = ['azul', 'verde', ...enanos];
    const conecto = ['azul', 'verde'].includes(mesa.conectoEnano) ? mesa.conectoEnano : 'neutral';
    const r = quienGanaPorRoles({ piezas: mesa.piezas, tablero: mesa.mina.tablero, metas: mesa.mina.metas, fin: mesa.fin }, conecto, roles);
    if (mesa.fin === 'oro') texto.push(`${mesa.conecto === TU ? 'Conectaste' : `Conectó ${nombre(mesa.conecto)}`} (${NOMBRE_ENANO[mesa.conectoEnano]}).`);
    let gana = e => (['azul', 'verde'].includes(e) && r.equipos.includes(e)) || (e === 'saboteador' && r.saboteadores);
    if (mesa.fin !== 'oro' && !enanos.includes('saboteador')) {   // sin conexión y sin saboteadores: nadie gana
      gana = () => false;
      texto.push('Nadie llegó al oro y no hay saboteadores en juego: **nadie** gana.');
    } else texto.push(...r.motivo);
    const grupo = mesa.jugadores.map((j, x) => (gana(j.enano) && libre(x) ? x : -1)).filter(x => x >= 0);
    const fichas = deCuadro(mesa.cuadros.fichas, grupo.length);
    for (const x of grupo) ganado[x] = fichas;
    if (grupo.length) texto.push(`Grupo ganador: ${grupo.length} enano${grupo.length > 1 ? 's' : ''}, ${fichas} ficha${fichas === 1 ? '' : 's'} a cada uno.`);
    ganan = grupo.length ? 'grupo' : null;
  }
  if (atrapados.length) {
    const varios = atrapados.length > 1;
    const quienes = atrapados.map(x => (x === TU ? 'tú' : nombre(x))).join(', ').replace(/^./, l => l.toUpperCase());
    texto.push(`⛓️ ${quienes} ${varios ? 'terminaron Atrapados: no cuentan' : atrapados[0] === TU ? 'terminaste Atrapado: no cuentas' : 'terminó Atrapado: no cuenta'} en el grupo ganador ni ${varios ? 'cobran' : atrapados[0] === TU ? 'cobras' : 'cobra'}.`);
  }

  let oro = mesa.oro.map((o, x) => o + ganado[x]);
  // Robos (p. 16): desde el último que jugó uno, en sentido horario; cada uno le quita 1 a quien más oro tenga
  const conRobo = mesa.jugadores.map((j, x) => (j.robo && libre(x) ? x : -1)).filter(x => x >= 0);
  if (conRobo.length) {
    const primero = conRobo.reduce((a, b) => (mesa.jugadores[b].robo > mesa.jugadores[a].robo ? b : a));
    const orden = conRobo.sort((a, b) => ((a - primero + n) % n) - ((b - primero + n) % n));
    for (const x of orden) {
      const victima = oro.map((o, y) => [o, y]).filter(([o, y]) => y !== x && o > 0).sort((a, b) => b[0] - a[0])[0]?.[1];
      if (victima === undefined) { texto.push(`💰 ${x === TU ? 'Tu Robo no encontró' : `El Robo de ${nombre(x)} no encontró`} a quién robarle.`); continue; }
      oro = oro.map((o, y) => (y === x ? o + 1 : y === victima ? o - 1 : o));
      ganado[x] += 1; ganado[victima] -= 1;
      texto.push(x === TU ? `💰 Le robaste 1 de oro a ${nombre(victima)}.` : victima === TU ? `💰 ${nombre(x)} te robó 1 de oro.` : `💰 ${nombre(x)} le robó 1 de oro a ${nombre(victima)}.`);
    }
  }
  const sobran = mesa.sobrantes.map(e => NOMBRE_ENANO[e]);
  if (sobran.length) texto.push(`Sin repartir: ${sobran.join(', ')}.`);
  let campeones = null;
  if (!mesa.casa && mesa.ronda >= RONDAS) { const max = Math.max(...oro); campeones = oro.map((o, x) => (o === max ? x : -1)).filter(x => x >= 0); }
  return { ...mesa, oro, mazoOro, resultado: { ganan, ganado, texto, campeones } };
}

// --- Lo que piensa un rival ---

const LADOS = ['n', 'e', 's', 'o'];
const PASO = { n: [0, -1], s: [0, 1], e: [1, 0], o: [-1, 0] };
const OPUESTO = { n: 's', s: 'n', e: 'o', o: 'e' };
const CRUCE_ABIERTO = { lados: { n: true, e: true, s: true, o: true } };
const vecino = (k, l) => { const [c, f] = posicion(k); return clave(c + PASO[l][0], f + PASO[l][1]); };
const dentro = k => { const [c, f] = posicion(k); return c >= 0 && c < COLUMNAS && f >= FILA_MIN && f <= FILA_MAX; };
const distanciaEntre = (a, b) => { const [c1, f1] = posicion(a); const [c2, f2] = posicion(b); return Math.abs(c1 - c2) + Math.abs(f1 - f2); };
const equipoDe = enano => (enano === 'azul' || enano === 'verde' ? enano : null);
const OTRO_EQUIPO = { azul: 'verde', verde: 'azul' };

// ¿Es b enemigo de a? (lo que cada enano quiere: págs. 4 y 10–11)
export function enemigo(a, b) {
  if (a === 'saboteador') return b !== 'saboteador';
  if (a === 'azul' || a === 'verde') return b === 'saboteador' || b === OTRO_EQUIPO[a];
  if (a === 'buscador') return b === 'saboteador';
  return false;
}

// Las metas donde este jugador cree que puede estar el oro (lo que sabe por sus mapas y las metas abiertas)
export function objetivos(mesa, quien) {
  // Spec 087: en el modo base, la meta de su equipo; el saboteador, las de los dos (quiere que nadie llegue)
  if (mesa.casa) {
    const e = equipoDe(mesa.jugadores[quien].enano);
    return e ? metasDe(mesa, quien, e) : [...new Set([...metasDe(mesa, quien, 'azul'), ...metasDe(mesa, quien, 'verde')])];
  }
  const sabe = mesa.jugadores[quien].sabe;
  const abiertas = METAS.filter(k => !mesa.mina.metas[k].abierta);
  const oro = abiertas.find(k => sabe[k] === true);
  if (oro) return [oro];
  const posibles = abiertas.filter(k => sabe[k] !== false);
  return posibles.length ? posibles : abiertas;
}

// Cuántas cartas le faltan al túnel para llegar a una de esas metas (0 si ya la toca; 15 si no queda ningún extremo abierto).
// Con equipo, las puertas del otro color cierran el paso (p. 13).
export function distancia(mina, metas, equipo = null) {
  if (!metas.length) return 0;
  const llegada = alcanzados(mina, equipo);
  if (metas.some(m => LADOS.some(l => llegada[vecino(m, l)]?.has(OPUESTO[l])))) return 0;
  let mejor = 15;
  for (const [k, lados] of Object.entries(llegada)) {
    const carta = mina.tablero[k] ?? (mina.metas[k]?.abierta ? CRUCE_ABIERTO : null);
    if (!carta) continue;
    for (const l of lados) {
      if (!carta.lados[l]) continue;
      const e = vecino(k, l);
      if (!dentro(e) || mina.tablero[e] || mina.metas[e]) continue;
      for (const m of metas) mejor = Math.min(mejor, distanciaEntre(e, m));
    }
  }
  return mejor;
}

// Lo que el jugador o sabe (Inspección) o cree (lo que vio jugar) de x: positivo = enemigo
function sospechaDe(mesa, o, x) {
  const yo = mesa.jugadores[o];
  if (yo.conoce[x]) return enemigo(yo.enano, yo.conoce[x]) ? 8 : -5;
  return yo.sospecha[x];
}

// Cada rival ajusta lo que sospecha de quien jugó, solo con lo que se ve en la mesa
function sospechar(antes, despues, quien, accion, carta) {
  const jugadores = despues.jugadores.map((obs, o) => {
    if (o === quien || o === TU) return obs;
    const saboteador = obs.enano === 'saboteador';
    const equipo = equipoDe(obs.enano);
    let cambio = 0;
    if (accion.tipo === 'camino' || accion.tipo === 'derrumbe' || accion.tipo === 'descartar3') {
      const metas = objetivos(antes, o);
      const avance = distancia(antes.mina, metas, equipo) - distancia(despues.mina, metas, equipo);
      const bien = saboteador ? -avance : avance;
      cambio = bien > 0 ? -bien : -bien * 1.5;
      if (accion.tipo === 'camino' && !carta.pasa) cambio += saboteador ? -1 : 1;
      if (accion.tipo === 'camino' && carta.puerta && equipo) cambio += carta.puerta === equipo ? -1.5 : 2.5;
    } else if (['sabotaje', 'atrapado', 'sombreros', 'quitamanos', 'muneco'].includes(accion.tipo)) {
      const t = accion.objetivo;
      if (t === quien) return obs;
      cambio = t === o ? 2 : sospechaDe(antes, o, t) > 1.5 ? -0.7 : 1;
      // Spec 091: trabar al que dijo ser Jefe delata (a nadie de un equipo le sirve)
      if (antes.jugadores[t].dice === 'jefe' && accion.tipo !== 'quitamanos' && !saboteador) cambio = 4;
    } else if ((accion.tipo === 'reparar' || accion.tipo === 'libertad') && accion.objetivo !== quien) {
      const t = accion.objetivo;
      cambio = t === o ? -1.5 : sospechaDe(antes, o, t) > 1.5 ? 1.2 : -0.5;
    }
    if (!cambio) return obs;
    const sospecha = [...obs.sospecha];
    sospecha[quien] = Math.max(-5, Math.min(8, sospecha[quien] + cambio));
    return { ...obs, sospecha };
  });
  return { ...despues, jugadores };
}

const lados = c => Object.values(c.lados).filter(Boolean).length;

// Elige la jugada de un rival: { accion, motivo }. Arma las jugadas posibles y les da puntos según su enano.
export function decidir(mesa, quien, azar) {
  const yo = mesa.jugadores[quien];
  const n = mesa.jugadores.length;
  const enano = yo.enano;
  const equipo = equipoDe(enano);
  const metas = objetivos(mesa, quien);
  const antes = distancia(mesa.mina, metas, equipo);
  const otroEquipo = equipo && OTRO_EQUIPO[equipo];
  // Spec 087: en el modo base el otro equipo va a otra meta (la que este cree que es la suya)
  const metasOtro = otroEquipo ? (mesa.casa ? metasDe(mesa, quien, otroEquipo) : metas) : [];
  const antesOtro = otroEquipo ? distancia(mesa.mina, metasOtro, otroEquipo) : 0;
  const saboteador = enano === 'saboteador';
  // El saboteador disimula al principio, mientras el túnel está lejos
  // Con Equipos son pocos contra muchos (3 de 15): disimulan menos y cortan antes
  const equipos = mesa.piezas.includes('equipos');
  const disimula = saboteador && antes >= (equipos ? 6 : 5) && mesa.jugadas < n * (equipos ? 1 : 2) && azar() < (equipos ? 0.3 : 0.6);
  const ayuda = !saboteador || disimula;
  const papel = saboteador ? (disimula ? 'Saboteador disimulando' : 'Saboteador') : NOMBRE_ENANO[enano].split(' ').slice(1).join(' ');
  const opciones = [];
  const meter = (puntos, accion, motivo) => opciones.push({ puntos: puntos + azar() * 1.5, accion, motivo: `${papel}: ${motivo}` });
  const otros = mesa.jugadores.map((_, x) => x).filter(x => x !== quien);
  const sospecha = x => sospechaDe(mesa, quien, x);
  // Modo equipos: lo que ya usó en este turno no se repite
  const casa = mesa.casa;
  const libreCamino = !casa || !mesa.paso.camino;
  const libreAccion = !casa || !mesa.paso.accion;
  const jugo = casa && !(libreCamino && libreAccion);
  const conMuneco = casa && senalado(mesa, quien);   // spec 099: con la figura enfrente no construye ni derrumba
  const sinDerrumbe = conMuneco;
  const atacar = !ayuda || !disimula;   // quien disimula no ataca
  // Spec 078: en el modo equipos todos siguen la carrera: cuánto le falta a cada equipo (lo que se ve en la mesa)
  const metasEquipo = e => (e === equipo ? metas : e === otroEquipo ? metasOtro : metasDe(mesa, quien, e));
  const carrera = casa ? { azul: distancia(mesa.mina, metasEquipo('azul'), 'azul'), verde: distancia(mesa.mina, metasEquipo('verde'), 'verde') } : null;
  // Si van parejos no hay líder (antes el empate siempre caía en los azules y el saboteador los frenaba más)
  const lider = carrera ? (carrera.azul < carrera.verde ? 'azul' : carrera.verde < carrera.azul ? 'verde' : null) : null;
  const siguiente = casa ? siguienteJugador(mesa) : null;
  // Spec 089: con rivales agresivos, cuando el otro equipo (para el saboteador, el que va adelante) está a 3 cartas o menos
  // de su meta, se dedican a frenarlo: derrumban, ponen puertas de su color y traban, gastando cartas sin miedo
  const agresivo = casa && mesa.opciones?.rivales === 'agresivo';
  const amenaza = casa ? (equipo ? antesOtro : Math.min(carrera.azul, carrera.verde)) : 15;
  const apurado = agresivo && amenaza <= 3 && (equipo || (saboteador && !disimula));
  const delOtro = t => casa && t !== null && t !== undefined && equipo && mesa.jugadores[t].dice === otroEquipo && sospecha(t) > 0;
  const objetivoAtaque = (t, puntosBase) => {
    // En el modo equipos no se ataca al que ya está trabado, y con pocas cartas solo si el otro equipo va cerca
    // (cada ataque gasta una carta propia y la mano se va acabando)
    if (casa && (bloqueado(mesa.jugadores[t]) || senalado(mesa, t))) return null;   // spec 099: la figura también traba
    // Spec 091: el Jefe solo traba a quien sabe (o casi) que es el saboteador; nadie de un equipo traba al Jefe
    if (enano === 'jefe') return yo.conoce[t] === 'saboteador' || sospecha(t) >= 6 ? 8 + sospecha(t) + puntosBase : null;
    if (casa && mesa.jugadores[t].dice === 'jefe') { if (ayuda) return null; puntosBase -= 4; }
    if (casa && !apurado && yo.mano.length < 4 && carrera[mesa.jugadores[t].dice] > 3) return null;
    // Se frena sobre todo al otro equipo cuando va cerca, y al que juega pronto
    const prisa = casa ? (carrera[mesa.jugadores[t].dice] <= 3 ? (apurado ? 9 : 3) : 0) + (t === siguiente ? (apurado ? 4 : 1.5) : 0) : 0;
    if (ayuda && sospecha(t) > 1.5) return sospecha(t) * 3 + puntosBase + prisa;
    if (!ayuda) return 6 + sospecha(t) * 1.5 + (antes <= 3 ? 4 : 0) + puntosBase + (casa && mesa.jugadores[t].dice === lider ? 3 + prisa : 0);
    return null;
  };
  // Cuánto frena una jugada al otro equipo (o, para el saboteador del modo equipos, al que va adelante); hasta 4 cartas
  const frenoOtro = mina => {
    if (!casa) return 0;
    if (equipo) return Math.min(4, distancia(mina, metasOtro, otroEquipo) - antesOtro);
    if (saboteador) return Math.min(4, Math.min(distancia(mina, metasEquipo('azul'), 'azul'), distancia(mina, metasEquipo('verde'), 'verde')) - Math.min(carrera.azul, carrera.verde));
    return 0;
  };
  // Mientras más cerca va el otro, más vale frenarlo (las puertas de tu color se vuelven clave al final: si se ponen muy
  // pronto, el otro equipo responde con la suya y nadie llega)
  const pesoFreno = casa ? (apurado ? 18 : antesOtro <= 2 ? 12 : antesOtro <= 3 ? 6 : 1) : 2;
  // Spec 089: cuánto vale derrumbar este camino para frenar al que está por llegar (lo que frena, menos lo que te atrasa a ti)
  const valorDerrumbe = (tablero, base) => {
    const mina = { ...mesa.mina, tablero };
    const freno = frenoOtro(mina);
    if (freno <= 0) return null;
    const pierde = equipo ? Math.max(0, distancia(mina, metas, equipo) - antes) : 0;
    return base + freno * 10 - pierde * 8;
  };
  const textoAmenaza = () => (equipo ? `el equipo ${otroEquipo} estaba a ${amenaza} de su meta` : `un equipo estaba a ${amenaza} de su meta`);

  yo.mano.forEach((carta, i) => {
    if (carta.tipo === 'camino' ? !libreCamino : !libreAccion) return;
    if (carta.tipo === 'camino' && !bloqueado(yo) && !conMuneco) {
      const vistas = carta.forma === 'cruce' ? [false] : [false, true];
      for (const girada of vistas) {
        const c = girada ? girar(carta) : carta;
        for (const k of espaciosValidos(minaPara(mesa, quien), c)) {
          const mina = { ...mesa.mina, tablero: { ...mesa.mina.tablero, [k]: c } };
          const despues = distancia(mina, metas, equipo);
          const gana = antes - despues;
          const riesgo = casa ? riesgoDeAbrir(mesa, mina, quien, equipo, metas, metasOtro) : 0;
          if (ayuda) {
            let puntos = gana * 10 + (c.pasa ? 1 : -6) - riesgo;
            let motivo = gana > 0 ? `este camino acerca el túnel a la meta (faltaban ${antes}, quedan ${despues}).` : 'no hay nada mejor que poner por ahora.';
            if (c.puerta && equipo) {
              if (c.puerta === equipo) { puntos += gana >= 0 ? 4 : 0; motivo = `una puerta de su color le cierra el paso al equipo ${otroEquipo}.`; }
              else puntos -= 8;
            } else if (c.puerta) puntos -= 4;   // el Jefe y el Aprovechado no quieren puertas
            if (riesgo >= 40) motivo += ' (cuidado: abriría la meta del otro equipo)';
            if (otroEquipo) {
              const freno = casa ? frenoOtro(mina) : distancia(mina, metasOtro, otroEquipo) - antesOtro;
              // Frenar al otro solo sirve si tu equipo todavía puede llegar; cerrarles el paso a los dos le sirve al saboteador
              // Si con esta carta tu equipo llega, se llega (el otro también "queda a 0", pero la ronda se acaba)
              if (casa && despues === 0) puntos += 20;
              else if (!casa || despues < 15) puntos += freno * pesoFreno;
              else if (distancia(mina, metasOtro, otroEquipo) >= 15 && antesOtro < 15) puntos -= 60;
              if (casa && c.puerta === equipo && freno > 0) motivo = `pone una puerta ${equipo === 'azul' ? '🔵' : '🟢'} de su color: al equipo ${otroEquipo} le faltaban ${antesOtro} y ahora ${freno >= 4 ? 'lo frena mucho' : `le faltan ${antesOtro + freno}`}.`;
              // No le deja el túnel servido al que sigue si es del otro equipo (salvo que con esto lleguen ellos)
              if (casa && despues > 0 && distancia(mina, metasOtro, otroEquipo) <= 1 && delOtro(siguiente)) {
                puntos -= 6; motivo += ` (cuidado: ${mesa.jugadores[siguiente].nombre}, del otro equipo, juega después)`;
              }
            }
            meter(puntos, { tipo: 'camino', i, k, girada }, motivo);
          } else {
            const freno = frenoOtro(mina);   // spec 078: el saboteador quiere puertas de los dos colores en el camino
            meter(-gana * 10 + (c.pasa ? 0 : 3) - (despues === 0 ? 30 : 0) + freno * 8 - riesgo, { tipo: 'camino', i, k, girada },
              casa && c.puerta && freno > 0 ? `pone una puerta ${c.puerta === 'azul' ? '🔵' : '🟢'} para cerrarle el paso al equipo que va adelante.`
              : gana < 0 ? `este camino cierra o desvía el túnel (faltaban ${antes}, ahora ${despues}).` : !c.pasa ? 'un callejón en la punta del túnel le estorba al grupo.' : 'pone un camino que casi no ayuda, para no delatarse.');
          }
        }
      }
    } else if (carta.tipo === 'derrumbe') {
      if (enano === 'jefe' || sinDerrumbe) return;   // spec 091: el Jefe no derrumba; spec 092: con un muñeco enfrente, nadie
      for (const [k, c] of Object.entries(mesa.mina.tablero)) {
        if (!derrumbable(mesa, c)) continue;
        const { [k]: _, ...tablero } = mesa.mina.tablero;
        const gana = antes - distancia({ ...mesa.mina, tablero }, metas, equipo);
        if (ayuda && gana > 0) meter(gana * 10 - 2, { tipo: 'derrumbe', i, k }, c.puerta ? 'derrumba una puerta que le cerraba el paso.' : 'quita un callejón que tapaba el túnel.');
        if (!ayuda && gana < 0) meter(-gana * 10 + (equipos ? 4 : -2), { tipo: 'derrumbe', i, k }, 'derrumba un camino clave para cortar el túnel.');
        const v = apurado ? valorDerrumbe(tablero, 22) : null;
        if (v !== null) meter(v, { tipo: 'derrumbe', i, k }, `🔥 ${textoAmenaza()}: derrumba ${NOMBRE_CAMINO(c)} para frenarlo.`);
      }
    } else if (carta.tipo === 'mapa') {
      if (metas.length > 1) meter(ayuda ? 7 : 5, { tipo: 'mapa', i, k: metas[Math.floor(azar() * metas.length)] }, casa ? 'mira una meta para saber cuál es la de su equipo (y comprobar lo que dicen).' : 'mira una meta para saber dónde está el oro.');
      else if (casa && metasOtro.length > 1) meter(4, { tipo: 'mapa', i, k: metasOtro[Math.floor(azar() * metasOtro.length)] }, 'mira una meta para saber adónde va el otro equipo.');
    } else if (carta.tipo === 'sabotaje' || carta.tipo === 'atrapado') {
      if (!atacar) return;
      for (const t of otros) {
        if (!puedeObjetivo(mesa, quien, carta, t)) continue;
        const puntos = objetivoAtaque(t, bloqueado(mesa.jugadores[t]) ? -4 : 0);
        const quien2 = mesa.jugadores[t];
        if (puntos !== null) meter(puntos, { tipo: carta.tipo, i, objetivo: t }, casa && ayuda && quien2.dice === otroEquipo && !yo.conoce[t]
          ? `ataca a ${quien2.nombre}, que dijo ${quien2.dice === 'azul' ? '🔵' : '🟢'}: así no cava y gasta cartas en quitarse la traba.`
          : ayuda ? `cree que ${quien2.nombre} es su enemigo y no lo deja cavar.`
          : casa ? `frena a ${quien2.nombre}, del equipo ${quien2.dice === 'azul' ? '🔵' : '🟢'}${quien2.dice === lider ? ', que va adelante' : ''}.` : `frena a ${quien2.nombre}, que parece de los que buscan el oro.`);
      }
    } else if (carta.tipo === 'reparar' || carta.tipo === 'libertad') {
      for (const t of [quien, ...otros]) {
        if (!puedeObjetivo(mesa, quien, carta, t)) continue;
        const accion = { tipo: carta.tipo, i, objetivo: t, ...(carta.tipo === 'reparar' ? { herramienta: carta.arregla.find(h => mesa.jugadores[t].rotas.includes(h)) } : {}) };
        if (t === quien) meter(ayuda ? 13 : 9, accion, carta.tipo === 'reparar' ? 'se repara para volver a cavar.' : 'se libera para volver a cavar.');
        else if (ayuda && sospecha(t) < 0.5) meter(6 - sospecha(t) * 2, accion, `ayuda a ${mesa.jugadores[t].nombre}, que parece aliado.`);
        else if (!ayuda && sospecha(t) < -1) meter(3 - sospecha(t), accion, `ayuda a ${mesa.jugadores[t].nombre}, que parece de su bando.`);
      }
    } else if (carta.tipo === 'robo') {
      if (!yo.robo) meter(5, { tipo: 'robo', i, objetivo: quien }, 'se pone un Robo: al final le quitará 1 de oro a alguien.');
    } else if (carta.tipo === 'quitamanos') {
      for (const t of otros) if (puedeObjetivo(mesa, quien, carta, t)) meter(2 + Math.max(0, sospecha(t)), { tipo: 'quitamanos', i, objetivo: t }, `le quita el Robo a ${mesa.jugadores[t].nombre}.`);
    } else if (carta.tipo === 'inspeccion') {
      const dudas = otros.filter(t => !yo.conoce[t]).sort((a, b) => Math.abs(sospecha(a)) - Math.abs(sospecha(b)));
      if (dudas.length) meter(4, { tipo: 'inspeccion', i, objetivo: dudas[0] }, `quiere saber de qué bando es ${mesa.jugadores[dudas[0]].nombre}.`);
    } else if (carta.tipo === 'sombreros') {
      if (!mesa.sobrantes.length) return;
      const enemigoMax = otros.filter(t => sospecha(t) > 2.5).sort((a, b) => sospecha(b) - sospecha(a))[0];
      if (enemigoMax !== undefined) meter(2 + sospecha(enemigoMax) * 0.5, { tipo: 'sombreros', i, objetivo: enemigoMax }, `le cambia el enano a ${mesa.jugadores[enemigoMax].nombre}, que parece su enemigo.`);
    } else if (casa && (carta.tipo === 'manos' || carta.tipo === 'tregua')) {
      // 🔄 Relevo y 🥖 Provisiones. Spec 099: el saboteador las juega si un equipo está por ganar (cartas para frenarlo),
      // si se queda sin cartas, o en la primera vuelta (la carta sale del juego). Los de un equipo y el Jefe, cuando la
      // mesa (o su mano) se queda sin cartas.
      if (!libreAccion) return;
      const prom = mesa.jugadores.reduce((t, j) => t + j.mano.length, 0) / n;
      const pocas = prom <= 3 || mesa.mazo.length <= n;
      const jugada = carta.tipo === 'manos' ? { tipo: 'manos', i, semilla: Math.floor(azar() * 4294967296) } : { tipo: 'tregua', i };
      const cual = carta.tipo === 'manos' ? '🔄 Relevo' : '🥖 Provisiones';
      if (saboteador) {
        if (Math.min(carrera.azul, carrera.verde) <= 3) meter(11, jugada, `juega ${cual}: un equipo está por ganar y necesita cartas para frenarlo.`);
        else if (yo.mano.length <= 2) meter(9, jugada, `juega ${cual}: se está quedando sin cartas.`);
        else if (mesa.turnoN <= n) meter(7, jugada, `juega ${cual} al comienzo: la carta sale del juego.`);
      } else if (carta.tipo === 'manos') {
        if (pocas || (yo.mano.length <= 3 && mesa.mazo.length <= 10)) meter(8 + (3 - prom) * 2, jugada, `juega ${cual}: la mesa se está quedando sin cartas.`);
      } else if (pocas || yo.mano.length <= 2) meter(9, jugada, `juega ${cual}: ${pocas ? 'la mesa' : 'su mano'} se está quedando sin cartas.`);
    } else if (carta.tipo === 'manos') {
      const utiles = yo.mano.filter(c => c.tipo === 'camino' && c.pasa).length;
      const rico = otros.filter(t => mesa.jugadores[t].mano.length >= 3).sort((a, b) => mesa.jugadores[b].mano.length - mesa.jugadores[a].mano.length)[0];
      if (utiles <= 1 && rico !== undefined && ayuda) meter(2.5, { tipo: 'manos', i, objetivo: rico }, 'su mano no le sirve: la cambia por la de otro.');
    }
  });

  const quitables = enfrente(yo).filter(x => x !== 'robo');
  if (libreAccion && quitables.length && yo.mano.length >= 3 && !yo.mano.some(c => (c.tipo === 'reparar' && c.arregla.some(h => yo.rotas.includes(h))) || (c.tipo === 'libertad' && yo.atrapado))) {
    const [i, j] = peores(yo.mano, ayuda);
    // En el modo equipos, quitarse la traba le deja poner camino en el mismo turno: vale más
    meter(casa && libreCamino ? (ayuda ? 9 : 5) : ayuda ? 4 : 2, { tipo: 'descartar2', i, j, quita: quitables[0] }, 'descarta 2 para quitarse la traba y volver a cavar.');
  }
  // Modo equipos: descartar 3 para derrumbar. El saboteador corta el túnel cuando ya está cerca; los de un equipo sacan
  // una puerta del otro color que les cierra el paso.
  if (casa && enano !== 'jefe' && !sinDerrumbe && libreAccion && yo.mano.length >= (apurado ? 3 : 4)) {
    const indices = peores(yo.mano, ayuda, 3);
    for (const [k, c] of Object.entries(mesa.mina.tablero)) {
      if (!derrumbable(mesa, c)) continue;
      const { [k]: _, ...tablero } = mesa.mina.tablero;
      const gana = antes - distancia({ ...mesa.mina, tablero }, metas, equipo);
      if (!ayuda && gana < 0 && antes <= 3) meter(-gana * 10 - 4, { tipo: 'descartar3', indices, k }, 'descarta 3 y derrumba un camino clave: el túnel ya estaba cerca.');
      if (ayuda && equipo && c.puerta && c.puerta !== equipo && gana > 0) meter(gana * 10 - 5, { tipo: 'descartar3', indices, k }, 'descarta 3 y derrumba una puerta del otro color que le cierra el paso.');
      const v = apurado ? valorDerrumbe(tablero, 18) : null;
      if (v !== null) meter(v, { tipo: 'descartar3', indices, k }, `🔥 ${textoAmenaza()}: descarta 3 y derrumba ${NOMBRE_CAMINO(c)} para frenarlo.`);
    }
  }
  // Spec 099: la 🧍 figura del saboteur. Con ella encima, se la pasa a un rival si quiere construir o derrumbar (2 cartas).
  // Ponerla cuesta 3: los de un equipo (y el Jefe), cuando el otro equipo (el Jefe: cualquiera) está a 3 o menos de su
  // meta; el saboteador, al que va adelante cuando está por ganar, y a veces se arriesga en la primera vuelta.
  if (casa && libreAccion && yo.mano.length >= (conMuneco ? 2 : 4)) {
    const rival = t => (saboteador ? mesa.jugadores[t].enano !== 'saboteador' && sospecha(t) < 3 : enano === 'jefe' ? sospecha(t) > 1.5 : mesa.jugadores[t].dice === otroEquipo || sospecha(t) > 1.5);
    const turnosHasta = t => (t - quien + n) % n;
    const libres = otros.filter(t => !senalado(mesa, t) && mesa.jugadores[t].mano.length).sort((a, b) => turnosHasta(a) - turnosHasta(b));
    const t = libres.find(rival);
    const figura = (descarta, objetivo) => {
      const [i, j, x] = peores(yo.mano, ayuda, 3);
      return descarta === 2 ? { tipo: 'muneco', i, j, objetivo } : { tipo: 'muneco', i, j, x, objetivo };
    };
    if (conMuneco) {
      const quiere = (!bloqueado(yo) && yo.mano.some(c => c.tipo === 'camino')) || yo.mano.some(c => c.tipo === 'derrumbe') || apurado;
      if (t !== undefined && quiere) meter(10 + (apurado ? 8 : 0), figura(2, t), `tiene la 🧍 figura encima: descarta 2 y se la pasa a ${mesa.jugadores[t].nombre}.`);
    } else if (mesa.munecos.some(x => !x)) {
      const porGanar = Math.min(carrera.azul, carrera.verde) <= 3;
      if (saboteador && !disimula) {
        const adelante = libres.find(x => mesa.jugadores[x].dice === lider && sospecha(x) < 3);
        if (adelante !== undefined && porGanar) meter(14, figura(3, adelante), `un equipo está por ganar: descarta 3 y señala a ${mesa.jugadores[adelante].nombre} con la 🧍 figura.`);
        else if (adelante !== undefined && mesa.turnoN <= n && yo.mano.length >= 5 && azar() < 0.3) meter(6, figura(3, adelante), `se arriesga al comienzo: señala a ${mesa.jugadores[adelante].nombre} con la 🧍 figura.`);
      } else if (!saboteador && t !== undefined && (equipo ? antesOtro <= 3 : porGanar)) {
        const puntos = objetivoAtaque(t, 0);
        if (puntos !== null) meter(puntos + 4, figura(3, t), `${equipo ? 'el otro equipo' : 'un equipo'} está cerca de su meta: descarta 3 y señala a ${mesa.jugadores[t].nombre} con la 🧍 figura.`);
      }
    }
  }
  if (jugo) meter(1.5, { tipo: 'terminar' }, 'termina su turno: no le conviene jugar nada más.');
  else meter(0, { tipo: 'pasar', i: peores(yo.mano, ayuda)[0] }, 'pasa: no tiene nada útil que jugar.');

  opciones.sort((a, b) => b.puntos - a.puntos);
  // A veces se equivoca y juega la segunda mejor (así hay de todo)
  const elegida = opciones.length > 1 && opciones[1].puntos > 0 && azar() < 0.12 ? opciones[1] : opciones[0];
  return { accion: elegida.accion, motivo: elegida.motivo };
}

// Spec 087: cuánto le preocupa a un rival que el túnel voltee una meta boca abajo con esta mina. Abrir la meta que cree del
// otro equipo le puede dar la ronda (mucho); una que no sabe qué es, un poco (salvo que crea que es la suya). Al saboteador
// le preocupa abrir cualquiera que pueda ser de un equipo.
function riesgoDeAbrir(mesa, mina, quien, equipo, metas, metasOtro) {
  if (mesa.jugadores[quien].enano === 'jefe') return 0;   // spec 090: al Jefe le sirve que se abra la meta de cualquiera
  const llegada = alcanzados(mina);
  const abre = METAS.filter(k => !mina.metas[k].abierta && LADOS.some(l => llegada[vecino(k, l)]?.has(OPUESTO[l])));
  const sabe = mesa.jugadores[quien].sabe;
  return abre.reduce((t, k) => {
    if (!equipo) return t + (sabe[k] === 'roca' ? 0 : 15);
    if (metas.length === 1 && metas[0] === k) return t;
    if (sabe[k] === META_DE[OTRO_EQUIPO[equipo]] || (metasOtro.length === 1 && metasOtro[0] === k)) return t + 50;
    if (sabe[k] === 'roca') return t;
    return t + (metas.includes(k) ? 2 : 8);
  }, 0);
}

// Las cartas que menos le sirven (para pasar o descartar): al que ayuda le sobran los callejones; al saboteador, los buenos caminos
function peores(mano, ayuda, cuantas = 2) {
  const valor = c => c.tipo !== 'camino' ? 5 : ayuda ? (c.pasa ? 3 + lados(c) : 0) : (c.pasa ? 8 - lados(c) : 9);
  const orden = mano.map((c, i) => [valor(c), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return cuantas === 2 ? [orden[0], orden[1] ?? orden[0]] : orden.slice(0, cuantas);
}

// Un paso del turno de un rival: decide y juega (si su jugada no se pudiera, pasa o, si ya jugó, termina el turno).
// En el modo equipos un turno puede llevar dos pasos (acción y camino): se llama otra vez mientras siga siendo su turno.
export function turnoMaquina(mesa, azar) {
  if (mesa.fin || mesa.fase || mesa.turno === TU) return mesa;
  const { accion, motivo } = decidir(mesa, mesa.turno, azar);
  const r = jugar(mesa, mesa.turno, accion, motivo);
  if (r.jugadas > mesa.jugadas || r.fin || r.turno !== mesa.turno) return r.aviso ? r : { ...r, aviso: mesa.aviso };
  if (mesa.casa && (mesa.paso.accion || mesa.paso.camino)) return jugar(mesa, mesa.turno, { tipo: 'terminar' });
  return jugar(mesa, mesa.turno, { tipo: 'pasar', i: 0 }, 'pasa.');
}

// Spec 078: quién juega después del que está jugando (el siguiente con cartas)
export function siguienteJugador(mesa) {
  const n = mesa.jugadores.length;
  for (let paso = 1; paso < n; paso++) { const t = (mesa.turno + paso) % n; if (mesa.jugadores[t].mano.length) return t; }
  return null;
}

export const esTuTurno = mesa => !mesa.fin && mesa.turno === TU;
export { INICIO };
