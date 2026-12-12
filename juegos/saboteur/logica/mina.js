// Practica la mina (specs 053 y 067): lógica pura del minijuego de Saboteur para un jugador.
// Sin DOM ni Date.now(): el azar se inyecta (una función que devuelve un número en [0, 1)).
// Cada función recibe un estado y devuelve uno nuevo; nunca cambia el que recibe.
// Reglas de Saboteur 2 (manual, págs. 10–16): escaleras, puente, curva doble, puertas de color y cristales.

export const COLUMNAS = 9;          // la carta de inicio en la columna 0 y las metas en la 8 (7 cartas entre ellas)
export const FILA_MIN = -3;
export const FILA_MAX = 3;
export const MANO = 6;   // spec 080: la mano es de 6, como en el modo base
export const INICIO = '0,0';
export const METAS = ['8,-2', '8,0', '8,2'];

const LADOS = ['n', 'e', 's', 'o'];
const OPUESTO = { n: 's', s: 'n', e: 'o', o: 'e' };
const PASO = { n: [0, -1], s: [0, 1], e: [1, 0], o: [-1, 0] };
const NOMBRE_LADO = { n: 'de arriba', s: 'de abajo', e: 'de la derecha', o: 'de la izquierda' };

export const clave = (c, f) => `${c},${f}`;
export const posicion = k => k.split(',').map(Number);
const vecino = (k, lado) => { const [c, f] = posicion(k); return clave(c + PASO[lado][0], f + PASO[lado][1]); };

// Un camino: sus aberturas (n, e, s, o) y si el túnel "pasa" por el centro (false = callejón sin salida).
// Extras opcionales: tramos (caminos dentro de la carta que no se tocan), escalera, puerta ('azul' | 'verde'), cristales.
const camino = (forma, lados, pasa = true, extra = {}) =>
  ({ tipo: 'camino', forma, lados: Object.fromEntries(LADOS.map(l => [l, lados.includes(l)])), pasa, ...extra });
const CRUCE = camino('cruce', 'neso');

// Tramos de una carta: grupos de lados unidos por dentro. Un camino normal tiene uno; un callejón, ninguno que pase.
export function tramos(carta) {
  if (carta.tramos) return carta.tramos;
  const abiertos = LADOS.filter(l => carta.lados[l]);
  return carta.pasa ? [abiertos] : abiertos.map(l => [l]);
}

// Mazo aproximado del juego base (el manual no da el detalle): 40 caminos y 6 acciones
export function mazoBase() {
  const cartas = [];
  const meter = (n, carta) => { for (let i = 0; i < n; i++) cartas.push(structuredClone(carta)); };
  meter(5, camino('cruce', 'neso'));
  meter(5, camino('t', 'nse'));      // T vertical con salida a la derecha
  meter(5, camino('t', 'eos'));      // T horizontal con salida abajo
  meter(4, camino('recto', 'ns'));
  meter(3, camino('recto', 'eo'));
  meter(5, camino('curva', 'se'));
  meter(4, camino('curva', 'so'));
  meter(2, camino('sin-salida', 'neso', false));
  meter(2, camino('sin-salida', 'nse', false));
  meter(2, camino('sin-salida', 'ns', false));
  meter(1, camino('sin-salida', 'eo', false));
  meter(1, camino('sin-salida', 'se', false));
  meter(1, camino('sin-salida', 'n', false));
  meter(3, { tipo: 'mapa' });
  meter(3, { tipo: 'derrumbe' });
  return cartas;
}

// Cartas de Saboteur 2 por grupo (cantidades de la p. 13; las formas exactas son aproximadas)
export const CARTAS_S2 = {
  especiales: () => [
    camino('escalera', 'ns', true, { escalera: true }), camino('escalera', 'ns', true, { escalera: true }),
    camino('escalera', 'nse', true, { escalera: true }), camino('escalera', 'eos', true, { escalera: true }),
    camino('puente', 'neso', true, { tramos: [['n', 's'], ['e', 'o']] }), camino('puente', 'neso', true, { tramos: [['n', 's'], ['e', 'o']] }),
    camino('curva-doble', 'neso', true, { tramos: [['n', 'e'], ['s', 'o']] }), camino('curva-doble', 'neso', true, { tramos: [['n', 'o'], ['s', 'e']] })
  ],
  puertas: () => ['azul', 'verde'].flatMap(color => [
    camino('puerta', 'eo', true, { puerta: color }), camino('puerta', 'ns', true, { puerta: color }), camino('puerta', 'neso', true, { puerta: color })
  ]),
  cristales: () => [
    camino('cristales', 'eo', true, { cristales: 1 }), camino('cristales', 'se', true, { cristales: 1 }),
    camino('cristales', 'nse', true, { cristales: 2 }), camino('cristales', 'neso', true, { cristales: 1 })
  ]
};

// Piezas de la práctica (spec 070): se prenden y se apagan, y se combinan como en la mesa (manual, págs. 10–21)
export const PIEZAS = {
  especiales: { nombre: 'Caminos especiales', icono: '🪜', cartas: ['especiales'], roles: [] },
  equipos: { nombre: 'Equipos', icono: '🔵🟢', cartas: ['puertas'], roles: ['azul', 'verde', 'saboteador'] },
  disfraces: { nombre: 'Disfraces', icono: '🎭', cartas: [], roles: [], postal: 'disfraces', choca: ['fiesta'] },
  fiesta: { nombre: 'Fiesta', icono: '🎉', cartas: [], roles: [], postal: 'fiesta', choca: ['disfraces'] },
  peaje: { nombre: 'Peaje', icono: '🚧', cartas: [], roles: [], peaje: true }
};
const ORDEN = Object.keys(PIEZAS);
const ordenar = lista => ORDEN.filter(p => lista.includes(p));

// Prender o apagar una pieza respetando lo que necesita y con qué choca: { piezas, aviso }
export function cambiarPieza(actuales, pieza, prender) {
  let piezas = new Set(actuales);
  const avisos = [];
  if (prender) {
    piezas.add(pieza);
    for (const n of PIEZAS[pieza].necesita ?? []) if (!piezas.has(n)) { piezas.add(n); avisos.push(`${PIEZAS[pieza].nombre} necesita ${PIEZAS[n].nombre}: se prendió.`); }
    for (const c of PIEZAS[pieza].choca ?? []) if (piezas.has(c)) { piezas.delete(c); avisos.push(`${PIEZAS[c].nombre} se apagó: es la misma postal, una cara cada vez.`); }
  } else {
    piezas.delete(pieza);
    for (const [p, def] of Object.entries(PIEZAS)) if (piezas.has(p) && def.necesita?.includes(pieza)) { piezas.delete(p); avisos.push(`${def.nombre} se apagó: necesita ${PIEZAS[pieza].nombre}.`); }
  }
  return { piezas: ordenar([...piezas]), aviso: avisos.join(' ') };
}

export const rolesDe = piezas => piezas.flatMap(p => PIEZAS[p]?.roles ?? []);
export const postalDe = piezas => piezas.map(p => PIEZAS[p]?.postal).find(Boolean) ?? null;
export function mazoDePiezas(piezas = []) {
  return [...mazoBase(), ...piezas.flatMap(p => PIEZAS[p]?.cartas ?? []).flatMap(g => CARTAS_S2[g]())];
}

// Dónde va la postal (2 espacios). Aproximado: la foto del manual (p. 21) no deja leer el espacio exacto.
export const POSTAL = { disfraces: ['5,0', '6,0'], fiesta: ['5,1', '6,1'] };
// Enanos para practicar la postal, según las piezas: sin Equipos, una partida de 5 con el juego base
// (2 saboteadores y 4 buscadores); con Equipos, azules, verdes y saboteadores (spec 080: sin Jefe, Aprovechado ni Geólogo).
export function enanosDe(piezas) {
  if (!piezas.includes('equipos')) return ['saboteador', 'saboteador', 'buscador', 'buscador', 'buscador', 'buscador'];
  return ['azul', 'azul', 'verde', 'verde', 'saboteador', 'saboteador'];
}

export function barajar(cartas, azar) {
  const copia = [...cartas];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

// Girar de cabeza (180°): arriba ↔ abajo e izquierda ↔ derecha (también los tramos)
export function girar(carta) {
  if (carta.tipo !== 'camino') return carta;
  const g = { ...carta, lados: { n: carta.lados.s, s: carta.lados.n, e: carta.lados.o, o: carta.lados.e } };
  if (carta.tramos) g.tramos = carta.tramos.map(t => t.map(l => OPUESTO[l]));
  return g;
}

export function nuevaPartida(azar, mazo = mazoBase(), piezas = []) {
  const barajado = barajar(mazo, azar);
  const oro = Math.floor(azar() * METAS.length);
  const tablero = { [INICIO]: { ...CRUCE, inicio: true } };
  const extra = {};
  const cara = postalDe(piezas);
  if (cara) {
    POSTAL[cara].forEach((k, mitad) => { tablero[k] = { ...CRUCE, forma: 'postal', postal: cara, mitad, fijo: true }; });
    const enanos = barajar(enanosDe(piezas), azar);
    const jugadores = enanos.slice(0, -1);
    extra.postal = { cara, casillas: POSTAL[cara], usada: false };
    // La Fiesta reparte de nuevo los enanos de los jugadores: el resultado se decide aquí para que la lógica siga siendo pura
    extra.enanos = { tuyo: jugadores[0], inicial: jugadores[0], apartado: enanos.at(-1), fiesta: barajar(jugadores, azar)[0] };
  }
  if (piezas.includes('peaje')) {
    extra.peaje = { oro: { tu: 1, rival: 1 }, enanos: [1, 2].map(id => ({ id, casilla: null, dueno: null, usado: false })), pagado: 0, cobrado: 0, cartasGastadas: 0 };
  }
  return {
    piezas,
    ...extra,
    tablero,
    metas: Object.fromEntries(METAS.map((k, i) => [k, { oro: i === oro, abierta: false, vista: false }])),
    mano: barajado.slice(0, MANO),
    mazo: barajado.slice(MANO),
    jugadas: 0,
    fin: null,                 // null mientras se juega; 'oro' o 'sin-cartas'
    aviso: ''
  };
}

const dentro = k => { const [c, f] = posicion(k); return c >= 0 && c < COLUMNAS && f >= FILA_MIN && f <= FILA_MAX; };

// Lo que hay en una casilla para efectos de los túneles: un camino, una meta abierta (cruce) o nada
function cartaEn(estado, k) {
  if (estado.tablero[k]) return estado.tablero[k];
  const meta = estado.metas[k];
  return meta?.abierta ? CRUCE : null;
}

// Lados abiertos a los que se llega desde la carta de inicio: { casilla: Set(lados) }.
// Las escaleras están unidas directamente al inicio y entre sí (p. 13). Con "equipo", las puertas del otro color cierran el paso (p. 13).
export function alcanzados(estado, equipo = null) {
  const cierra = carta => equipo && carta.puerta && carta.puerta !== equipo;
  const llegada = { [INICIO]: new Set(LADOS) };
  const pendientes = [INICIO];
  for (const [k, carta] of Object.entries(estado.tablero)) {
    if (carta.escalera && !cierra(carta)) { llegada[k] = new Set(tramos(carta).flat()); pendientes.push(k); }
  }
  while (pendientes.length) {
    const k = pendientes.pop();
    const carta = cartaEn(estado, k);
    for (const lado of llegada[k]) {
      if (!carta.lados[lado]) continue;
      const otra = vecino(k, lado);
      const destino = cartaEn(estado, otra);
      if (!destino || !destino.lados[OPUESTO[lado]] || cierra(destino)) continue;
      const nuevos = tramos(destino).find(t => t.includes(OPUESTO[lado])) ?? [OPUESTO[lado]];
      const ya = llegada[otra] ?? (llegada[otra] = new Set());
      const antes = ya.size;
      nuevos.forEach(l => ya.add(l));
      if (ya.size > antes) pendientes.push(otra);
    }
  }
  return llegada;
}

const enanoEn = (estado, k) => estado.peaje?.enanos.find(e => e.casilla === k) ?? null;
const juntoAMeta = k => LADOS.some(lado => METAS.includes(vecino(k, lado)));

// ¿Se puede poner este camino aquí? { ok, motivo }
// Spec 081: con estado.libre (modo base de la casa) los lados no tienen que coincidir: basta con que un túnel de la
// carta siga el túnel que llega al inicio. Por donde un túnel da contra roca simplemente no se pasa.
export function revisar(estado, carta, k) {
  if (carta.tipo !== 'camino') return { ok: false, motivo: 'Esa carta no es un camino.' };
  if (!dentro(k)) return { ok: false, motivo: 'Fuera de la mina.' };
  if (estado.tablero[k] || estado.metas[k]) return { ok: false, motivo: 'Ese espacio ya está ocupado.' };
  const enano = enanoEn(estado, k);
  if (enano?.dueno === 'rival' && estado.peaje.oro.tu < 1) return { ok: false, motivo: 'Ahí hay un enano del peaje: cobra 1 oro y no tienes.' };
  if (carta.escalera && juntoAMeta(k)) return { ok: false, motivo: 'La escalera no puede ir junto a una meta.' };
  let vecinos = 0;
  for (const lado of LADOS) {
    const otra = cartaEn(estado, vecino(k, lado));
    if (!otra) continue;
    vecinos++;
    if (!estado.libre && otra.lados[OPUESTO[lado]] !== carta.lados[lado]) {
      return { ok: false, motivo: `El lado ${NOMBRE_LADO[lado]} no coincide con la carta de al lado.` };
    }
  }
  if (!vecinos) return { ok: false, motivo: 'Tiene que quedar pegada a otra carta.' };
  if (carta.escalera) return { ok: true, motivo: '' };   // la escalera ya está unida al inicio por sí misma
  // Spec 093: con estado.construye (el color que dijo quien juega) no se construye detrás de una puerta del otro color
  const llegada = alcanzados(estado, estado.construye ?? null);
  const conectada = LADOS.some(lado => carta.lados[lado] && llegada[vecino(k, lado)]?.has(OPUESTO[lado]));
  if (!conectada) return { ok: false, motivo: estado.construye && LADOS.some(lado => carta.lados[lado] && alcanzados(estado)[vecino(k, lado)]?.has(OPUESTO[lado])) ? `Dijiste ${estado.construye === 'azul' ? '🔵 azul' : '🟢 verde'}: no puedes construir detrás de una puerta del otro color.` : 'No queda conectada con la carta de inicio.' };
  return { ok: true, motivo: '' };
}

export function espaciosValidos(estado, carta) {
  const lista = [];
  for (let c = 0; c < COLUMNAS; c++) for (let f = FILA_MIN; f <= FILA_MAX; f++) {
    const k = clave(c, f);
    if (revisar(estado, carta, k).ok) lista.push(k);
  }
  return lista;
}

// Saca la carta i de la mano y roba una del mazo; si ya no quedan cartas, termina sin oro
function usarCarta(estado, i) {
  const mano = estado.mano.filter((_, j) => j !== i);
  const mazo = [...estado.mazo];
  if (mazo.length) mano.push(mazo.shift());
  const fin = estado.fin ?? (mano.length ? null : 'sin-cartas');
  return { ...estado, mano, mazo, jugadas: estado.jugadas + 1, fin };
}

// Voltea las metas a las que llega un túnel conectado
function voltearMetas(estado) {
  const llegada = alcanzados(estado);
  const metas = { ...estado.metas };
  let fin = estado.fin;
  let aviso = '';
  for (const k of METAS) {
    if (metas[k].abierta) continue;
    const toca = LADOS.some(lado => llegada[vecino(k, lado)]?.has(OPUESTO[lado]));
    if (!toca) continue;
    metas[k] = { ...metas[k], abierta: true };
    if (metas[k].oro) { fin = 'oro'; aviso = '¡Oro! Llegaste al tesoro.'; }
    else aviso = 'Era roca. Sigue buscando.';
  }
  return { ...estado, metas, fin, aviso };
}

export function ponerCamino(estado, i, k, girada = false) {
  if (estado.fin) return estado;
  const carta = girada ? girar(estado.mano[i]) : estado.mano[i];
  const r = revisar(estado, carta, k);
  if (!r.ok) return { ...estado, aviso: r.motivo };
  const tablero = { ...estado.tablero, [k]: carta };
  let siguiente = { ...estado, tablero, aviso: '' };
  const enano = enanoEn(estado, k);
  let pago = '';
  if (enano) {   // pasar por el peaje: se paga 1 oro a quien puso el enano y el enano sale por esta ronda
    const peaje = structuredClone(estado.peaje);
    const e = peaje.enanos.find(x => x.id === enano.id);
    if (e.dueno === 'rival') { peaje.oro.tu--; peaje.oro.rival++; peaje.pagado++; pago = 'Pagaste 1 oro al rival por pasar su peaje. '; }
    else pago = 'Pasaste por tu propio peaje (no pagas nada). ';
    e.casilla = null; e.usado = true;
    siguiente = { ...siguiente, peaje };
  }
  siguiente = activarPostal(voltearMetas(usarCarta(siguiente, i)));
  return pago ? { ...siguiente, aviso: pago + siguiente.aviso } : siguiente;
}

// Postal (p. 21): el primero que la conecta con el inicio cambia su enano (Disfraces) o se reparten de nuevo (Fiesta)
function activarPostal(estado) {
  if (!estado.postal || estado.postal.usada) return estado;
  const llegada = alcanzados(estado);
  if (!estado.postal.casillas.some(k => llegada[k])) return estado;
  const antes = estado.enanos.tuyo;
  const enanos = estado.postal.cara === 'disfraces'
    ? { ...estado.enanos, tuyo: estado.enanos.apartado, apartado: antes }
    : { ...estado.enanos, tuyo: estado.enanos.fiesta };
  const cambio = enanos.tuyo === antes ? `sigues siendo **${NOMBRE_ENANO[enanos.tuyo]}**` : `ahora eres **${NOMBRE_ENANO[enanos.tuyo]}**`;
  const texto = estado.postal.cara === 'disfraces' ? `🎭 ¡Departamento de disfraces! Cambiaste tu enano en secreto: ${cambio}.` : `🎉 ¡Fiesta del túnel! Se repartieron de nuevo los enanos: ${cambio}.`;
  return { ...estado, enanos, postal: { ...estado.postal, usada: true }, aviso: [estado.aviso, texto].filter(Boolean).join(' ') };
}

// Peaje (p. 20): extremos abiertos del túnel, donde se puede poner un enano
export function extremosAbiertos(estado) {
  const llegada = alcanzados(estado);
  const lista = new Set();
  for (const [k, lados] of Object.entries(llegada)) {
    const carta = cartaEn(estado, k);
    for (const lado of lados) {
      if (!carta?.lados[lado]) continue;
      const otra = vecino(k, lado);
      if (dentro(otra) && !estado.tablero[otra] && !estado.metas[otra] && !enanoEn(estado, otra)) lista.add(otra);
    }
  }
  return [...lista];
}

const enanoLibre = estado => estado.peaje?.enanos.find(e => !e.usado && !e.casilla) ?? null;

// Pones un enano del peaje: descartas la carta i y ese turno no robas
export function ponerPeaje(estado, i, k) {
  if (estado.fin || !estado.peaje) return estado;
  const libre = enanoLibre(estado);
  if (!libre) return { ...estado, aviso: 'Los 2 enanos del peaje ya se usaron esta ronda.' };
  if (!extremosAbiertos(estado).includes(k)) return { ...estado, aviso: 'El enano va en el extremo abierto de un camino conectado.' };
  const peaje = structuredClone(estado.peaje);
  Object.assign(peaje.enanos.find(e => e.id === libre.id), { casilla: k, dueno: 'tu' });
  peaje.cartasGastadas++;
  const mano = estado.mano.filter((_, j) => j !== i);
  return { ...estado, peaje, mano, jugadas: estado.jugadas + 1, fin: mano.length ? null : 'sin-cartas', aviso: 'Pusiste un enano del peaje. Este turno no robas: juegas con 1 carta menos.' };
}

// El rival de práctica: a veces pone un enano en un extremo abierto de tu túnel (el azar se inyecta).
// Ajuste de la práctica (pedido de John, 10-dic-2026): como máximo 1 enano por ronda, para que siempre te quede otro.
export function turnoRival(estado, azar, probabilidad = 0.3) {
  if (estado.fin || !estado.peaje || estado.peaje.rivalPuso) return estado;
  const libre = enanoLibre(estado);
  const extremos = extremosAbiertos(estado);
  if (!libre || !extremos.length || azar() >= probabilidad) return estado;
  const masLejos = Math.max(...extremos.map(k => posicion(k)[0]));
  const opciones = extremos.filter(k => posicion(k)[0] === masLejos);
  const k = opciones[Math.floor(azar() * opciones.length)];
  const peaje = structuredClone(estado.peaje);
  Object.assign(peaje.enanos.find(e => e.id === libre.id), { casilla: k, dueno: 'rival' });
  peaje.rivalPuso = true;
  return { ...estado, peaje, aviso: [estado.aviso, '🚧 El rival puso un enano del peaje: para poner un camino ahí hay que pagarle 1 oro.'].filter(Boolean).join(' ') };
}

export function pasar(estado, i) {
  if (estado.fin) return estado;
  return { ...usarCarta(estado, i), aviso: 'Descartaste una carta.' };
}

export function usarMapa(estado, i, k) {
  if (estado.fin || estado.mano[i]?.tipo !== 'mapa') return estado;
  const meta = estado.metas[k];
  if (!meta || meta.abierta) return { ...estado, aviso: 'Toca una meta que siga boca abajo.' };
  const metas = { ...estado.metas, [k]: { ...meta, vista: true } };
  return { ...usarCarta({ ...estado, metas }, i), aviso: meta.oro ? 'Miraste: ¡ahí está el oro!' : 'Miraste: ahí hay roca.' };
}

export function usarDerrumbe(estado, i, k) {
  if (estado.fin || estado.mano[i]?.tipo !== 'derrumbe') return estado;
  const carta = estado.tablero[k];
  if (!carta || carta.inicio) return { ...estado, aviso: 'Toca un camino puesto (no la carta de inicio).' };
  if (carta.fijo) return { ...estado, aviso: 'La postal no se puede quitar.' };
  const { [k]: _, ...tablero } = estado.tablero;
  return { ...usarCarta({ ...estado, tablero }, i), aviso: carta.escalera ? 'Derrumbe: quitaste la escalera.' : 'Derrumbe: quitaste ese camino.' };
}

// --- ¿Quién gana? (manual, págs. 10–11 y 16) ---

const OTRO = { azul: 'verde', verde: 'azul' };
const metaOro = estado => METAS.find(k => estado.metas[k].oro);
// ¿Puede llegar este equipo al oro sin cruzar puertas del otro color?
export function puedePasar(estado, equipo) {
  const llegada = alcanzados(estado, equipo);
  const k = metaOro(estado);
  return LADOS.some(lado => llegada[vecino(k, lado)]?.has(OPUESTO[lado]));
}


// Oro por enano según cuántos ganaron (p. 16)
export const oroPorEnano = n => (n <= 1 ? 5 : n === 2 ? 4 : n === 3 ? 3 : n === 4 ? 2 : 1);

const NOMBRE_ENANO = { buscador: 'buscador', saboteador: 'saboteador', azul: 'buscador azul', verde: 'buscador verde' };

// ¿Ganó este enano? Según el resultado de quienGanaPorRoles
function ganaElEnano(r, enano) {
  if (enano === 'buscador') return !!r.buscadores;
  if (enano === 'saboteador') return !!r.saboteadores;
  if (enano === 'azul' || enano === 'verde') return r.equipos.includes(enano);
  return false;
}

// conecto: quién puso la carta que llegó al oro ('azul' | 'verde' | 'neutral'). Con la postal sale de tu enano: tú la pusiste.
export function quienGana(estado, conecto = 'azul') {
  if (estado.enanos) conecto = ['azul', 'verde'].includes(estado.enanos.tuyo) ? estado.enanos.tuyo : 'neutral';
  const r = quienGanaPorRoles(estado, conecto);
  if (estado.enanos) {   // postal: ganas según el enano que tienes al final
    const { tuyo, inicial } = estado.enanos;
    r.ganaste = ganaElEnano(r, tuyo);
    r.motivo.push(`Empezaste como **${NOMBRE_ENANO[inicial]}** y terminaste como **${NOMBRE_ENANO[tuyo]}**${estado.postal.usada ? '' : ' (nadie conectó la postal)'}.`);
    r.motivo.push(r.ganaste ? '🏆 **Ganaste** con tu enano final.' : '😞 **Perdiste** con tu enano final.');
  }
  if (estado.peaje) {
    const p = estado.peaje;
    r.motivo.push(`🚧 Peaje: pagaste **${p.pagado}** oro, te quedan **${p.oro.tu}**; el rival tiene **${p.oro.rival}**. Poner enanos te costó **${p.cartasGastadas}** carta${p.cartasGastadas === 1 ? '' : 's'}.`);
  }
  return r;
}

// roles: los enanos en juego. En Solo salen de las piezas; la mesa con rivales (spec 073) pasa los que de verdad se repartieron.
export function quienGanaPorRoles(estado, conecto, roles = rolesDe(estado.piezas ?? [])) {
  const hay = r => roles.includes(r);
  const r = { equipos: [], saboteadores: false, motivo: [], casa: false };
  if (!hay('azul')) {   // juego base o caminos especiales: no hay equipos
    if (estado.fin === 'oro') { r.buscadores = true; r.motivo.push('El túnel llegó al oro: **ganan los buscadores**.'); }
    else { r.saboteadores = true; r.motivo.push('Nadie llegó al oro: **ganan los saboteadores**.'); }
    return r;
  }
  if (estado.fin !== 'oro') {
    r.saboteadores = true;
    r.motivo.push('Nadie llegó al oro: **ganan los saboteadores**.');
  } else {
    const pasa = { azul: puedePasar(estado, 'azul'), verde: puedePasar(estado, 'verde') };
    r.pasa = pasa;
    if (conecto === 'neutral') {
      r.equipos = ['azul', 'verde'].filter(e => pasa[e]);
      r.motivo.push(r.equipos.length === 2
        ? 'Conectó alguien sin equipo y ninguna puerta bloquea: **ganan los dos equipos**.'
        : r.equipos.length ? `Conectó alguien sin equipo; solo el equipo **${r.equipos[0]}** puede pasar las puertas: gana ese equipo.` : '');
    } else if (pasa[conecto]) {
      r.equipos = [conecto];
      r.motivo.push(`Conectó el equipo **${conecto}** y sus puertas lo dejan pasar: **gana el equipo ${conecto}**.`);
    } else if (pasa[OTRO[conecto]]) {
      r.equipos = [OTRO[conecto]];
      r.motivo.push(`Conectó el equipo ${conecto}, pero una puerta **${OTRO[conecto]}** le cierra el paso. Caso especial: **gana el equipo ${OTRO[conecto]}**.`);
    }
    if (!r.equipos.length) {
      r.saboteadores = true; r.casa = true;
      r.motivo.push('Hay conexión, pero **las puertas bloquean a los dos equipos**. *(Regla de la casa: ganan los saboteadores.)*');
    }
  }
  r.motivo = r.motivo.filter(Boolean);
  return r;
}
