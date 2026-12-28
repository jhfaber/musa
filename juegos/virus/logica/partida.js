// Virus! (base + Virus! 2 Evolution), reglas de la Practica (spec 101). Funciones puras: cada paso devuelve un estado
// nuevo y el azar se inyecta. No tocan el DOM ni la hora.
export const TU = 0;
export const MIN_JUGADORES = 2;
export const MAX_JUGADORES = 10;
export const MANO = 3;
export const NOMBRES = ['Tú', 'Ana', 'Beto', 'Caro', 'Dani', 'Eli', 'Fede', 'Gabi', 'Hugo', 'Inés'];

export const ORGANO = { rojo: 'corazón', verde: 'estómago', azul: 'cerebro', amarillo: 'hueso', multi: 'órgano multicolor', bionico: 'órgano biónico' };
export const TRATAMIENTO = {
  trasplante: 'Trasplante', ladron: 'Ladrón de órganos', contagio: 'Contagio', guante: 'Guante de látex', error: 'Error médico',
  horas: 'Horas extra', segunda: 'Segunda opinión', traje: 'Traje de protección', cuarentena: 'Cuarentena'
};

// ---- Mazo y mesa ----
export function nuevoMazo(datos, expansion = true) {
  const mazo = [];
  for (const g of datos.mazo) {
    if (g.exp && !expansion) continue;
    for (let k = 0; k < g.cant; k++) {
      const c = { id: mazo.length, tipo: g.tipo };
      if (g.color) c.color = g.color;
      if (g.evo) c.evo = true;
      if (g.trat) c.trat = g.trat;
      mazo.push(c);
    }
  }
  return mazo;
}

export function metaPara(datos, n) {
  return datos.meta.find(m => n >= m.desde && n <= m.hasta)?.organos ?? 4;
}

function barajar(lista, azar) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(azar() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
  return a;
}

export function nuevaPartida(azar, n, datos, { expansion = true, meta = null } = {}) {
  if (!(n >= MIN_JUGADORES && n <= MAX_JUGADORES)) throw new Error('Jugadores fuera de rango');
  const e = {
    n, nombres: NOMBRES.slice(0, n), expansion, meta: meta ?? metaPara(datos, n),
    mazo: barajar(nuevoMazo(datos, expansion), azar), descarte: [], fuera: [],
    cuerpos: Array.from({ length: n }, () => []), manos: Array.from({ length: n }, () => []),
    turno: 0, inicio: 0, ronda: 1, turnos: 0, fase: 'turno', espera: null, enJuego: null, extra: null,
    ganador: null, log: [], ultima: null
  };
  for (let r = 0; r < MANO; r++) for (let j = 0; j < n; j++) e.manos[j].push(e.mazo.pop());
  e.inicio = e.turno = Math.floor(azar() * n);
  apunta(e, null, `Empieza ${e.turno === TU ? 'tu turno' : e.nombres[e.turno]}. Gana quien tenga <b>${e.meta} órganos sanos</b>.`);
  return empezarTurno(e, azar);
}

const copia = e => structuredClone(e);
// En los textos, [él|tú] elige la forma según quién jugó: "[pone|pones]" → "Ana pone" / "Tú pones"
function apunta(e, jugador, texto, por) {
  texto = texto.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, el, tu) => (jugador === TU ? tu : el));
  e.log.push({ jugador, texto, ...(por ? { por } : {}) }); if (e.log.length > 60) e.log.shift(); }

function robar(e, azar) {
  if (!e.mazo.length) {
    if (!e.descarte.length) return null;
    e.mazo = barajar(e.descarte, azar); e.descarte = [];
    apunta(e, null, 'Se acabó el mazo: se baraja el descarte.');
  }
  return e.mazo.pop();
}
function completarMano(e, j, azar) {
  while (e.manos[j].length < MANO) { const c = robar(e, azar); if (!c) break; e.manos[j].push(c); }
}

// ---- Estado de los órganos ----
export const casa = (a, b) => a === b || a === 'multi' || b === 'multi';
export const inmune = s => s.meds.length === 2;
export const sano = s => s.virus.length === 0;
export const sanos = cuerpo => cuerpo.filter(sano).length;
export const tieneColor = (cuerpo, color) => cuerpo.some(s => s.organo.color === color);
export const quienActua = e => (e.fase === 'fin' ? null : e.espera ? e.espera.quien : e.turno);

export function estadoOrgano(s) {
  if (s.organo.color === 'bionico') return 'biónico';
  if (inmune(s)) return 'inmunizado';
  if (s.virus.length) return 'infectado';
  if (s.meds.length) return 'vacunado';
  return 'libre';
}

export function nombreCarta(c) {
  if (c.tipo === 'organo') return ORGANO[c.color].replace(/^(corazón|estómago|cerebro|hueso)$/, 'órgano: $1');
  if (c.tipo === 'virus') return `${c.evo ? 'virus evolucionado' : 'virus'} ${colorTexto(c.color)}`;
  if (c.tipo === 'medicina') return `${c.evo ? 'medicina experimental' : 'medicina'} ${colorTexto(c.color)}`;
  return TRATAMIENTO[c.trat];
}
const colorTexto = c => ({ rojo: 'rojo', verde: 'verde', azul: 'azul', amarillo: 'amarillo', multi: 'multicolor' })[c] ?? c;
const de = (e, p) => (p === TU ? 'tu' : `de ${e.nombres[p]}`);
const organoDe = (e, p, s) => (p === TU ? `tu ${ORGANO[s.organo.color]}` : `el ${ORGANO[s.organo.color]} de ${e.nombres[p]}`);

// ---- Jugadas posibles ----
// Cada jugada: { id (carta), k (qué hace) y su objetivo: p/i (un órgano), a/b (dos órganos), p (un jugador) }
function puedeVirus(c, s) {
  if (s.organo.color === 'bionico' || inmune(s) || !casa(c.color, s.organo.color)) return false;
  if (s.meds.length === 1) {
    const m = s.meds[0];
    if (m.evo && (m.color === 'multi' || !c.evo)) return false;   // la experimental resiste al virus común
  }
  return true;
}
function puedeMedicina(c, s) {
  if (s.organo.color === 'bionico' || inmune(s) || !casa(c.color, s.organo.color)) return false;
  if (s.virus.length) return !s.virus[0].evo || !!c.evo;          // el evolucionado solo se cura con experimental
  return true;
}

// Contagio: cada virus tuyo pasa a un órgano libre (sin virus ni medicinas) de otro, empezando por quien va mejor
export function contagiar(e, j, excluir = []) {
  const usados = new Set(), movs = [];
  const otros = e.cuerpos.map((_, p) => p).filter(p => p !== j && !excluir.includes(p))
    .sort((x, y) => sanos(e.cuerpos[y]) - sanos(e.cuerpos[x]) || ((x - j + e.n) % e.n) - ((y - j + e.n) % e.n));
  e.cuerpos[j].forEach((s, i) => {
    if (!s.virus.length) return;
    const v = s.virus[0];
    for (const p of otros) {
      const t = e.cuerpos[p].findIndex((r, k) => !usados.has(`${p}.${k}`) && r.organo.color !== 'bionico' && !r.virus.length && !r.meds.length && casa(v.color, r.organo.color));
      if (t >= 0) { usados.add(`${p}.${t}`); movs.push({ de: i, p, i: t }); return; }
    }
  });
  return movs;
}

export function jugadas(e, j, id, excluir = []) {
  const c = e.manos[j].find(x => x.id === id) ?? (e.enJuego?.carta.id === id ? e.enJuego.carta : null);
  if (!c) return [];
  const out = [], cs = e.cuerpos, libre = p => !excluir.includes(p);
  const enExtra = !!e.extra;
  if (c.tipo === 'organo') {
    if (!tieneColor(cs[j], c.color)) out.push({ id, k: 'organo' });
  } else if (c.tipo === 'virus') {
    cs.forEach((cuerpo, p) => libre(p) && cuerpo.forEach((s, i) => { if (puedeVirus(c, s)) out.push({ id, k: 'virus', p, i }); }));
  } else if (c.tipo === 'medicina') {
    cs[j].forEach((s, i) => { if (puedeMedicina(c, s)) out.push({ id, k: 'medicina', p: j, i }); });
  } else switch (c.trat) {
    case 'trasplante':
      for (let p = 0; p < e.n; p++) for (let q = p + 1; q < e.n; q++) {
        if (!libre(p) || !libre(q)) continue;
        cs[p].forEach((x, i) => { if (inmune(x)) return; cs[q].forEach((y, k) => {
          if (inmune(y)) return;
          const choca = (cuerpo, quita, pone) => cuerpo.some((r, t) => t !== quita && r.organo.color === pone.organo.color);
          if (x.organo.color !== y.organo.color && (choca(cs[p], i, y) || choca(cs[q], k, x))) return;
          out.push({ id, k: 'trasplante', a: { p, i }, b: { p: q, i: k } });
        }); });
      }
      break;
    case 'ladron':
      cs.forEach((cuerpo, p) => p !== j && libre(p) && cuerpo.forEach((s, i) => { if (!inmune(s) && !tieneColor(cs[j], s.organo.color)) out.push({ id, k: 'ladron', p, i }); }));
      break;
    case 'error':
      for (let p = 0; p < e.n; p++) if (p !== j && libre(p)) out.push({ id, k: 'error', p });
      break;
    case 'contagio':
      if (contagiar(e, j, excluir).length) out.push({ id, k: 'contagio' });
      break;
    case 'guante':
      out.push({ id, k: 'guante' });
      break;
    case 'segunda':
      for (let p = 0; p < e.n; p++) if (p !== j && libre(p)) out.push({ id, k: 'segunda', p });
      break;
    case 'horas':
      if (!enExtra) out.push({ id, k: 'horas' });
      break;
    case 'cuarentena':
      cs[j].forEach((s, i) => { if (s.virus.length) out.push({ id, k: 'cuarentena', p: j, i }); });
      break;
    // traje: se usa en el turno de otro, cuando te atacan
  }
  return out;
}

// Todas las jugadas de quien tiene el turno (las cartas que no se pueden jugar no aparecen)
export const todasLasJugadas = (e, j) => e.manos[j].flatMap(c => jugadas(e, j, c.id));

// A quién perjudica la jugada (los que pueden usar el Traje)
export function victimas(e, j, jug) {
  switch (jug.k) {
    case 'virus': case 'ladron': case 'error': case 'segunda': return jug.p !== j ? [jug.p] : [];
    case 'trasplante': return [jug.a.p, jug.b.p].filter(p => p !== j);
    case 'contagio': return [...new Set(contagiar(e, j, e.enJuego?.excluir ?? []).map(m => m.p))];
    case 'guante': return e.cuerpos.map((_, p) => p).filter(p => p !== j && !(e.enJuego?.excluir ?? []).includes(p));
    default: return [];
  }
}

// ---- Efecto de una jugada sobre los cuerpos (también lo usan los rivales para medir) ----
export function efecto(e, j, jug, carta, excluir = []) {
  const cs = e.cuerpos.map(c => c.map(s => ({ organo: s.organo, virus: s.virus.slice(), meds: s.meds.slice() })));
  const descarte = [], fuera = [];
  let texto = '';
  switch (jug.k) {
    case 'organo':
      cs[j].push({ organo: carta, virus: [], meds: [] });
      texto = `[pone|pones] ${ORGANO[carta.color] === 'órgano multicolor' || ORGANO[carta.color] === 'órgano biónico' ? `el ${ORGANO[carta.color]}` : `un ${ORGANO[carta.color]}`}.`;
      break;
    case 'virus': {
      const s = cs[jug.p][jug.i], antes = organoDe(e, jug.p, s);
      if (s.meds.length === 1) { descarte.push(s.meds.pop(), carta); texto = `le [quita|quitas] la vacuna ${antes.startsWith('el ') ? `al ${antes.slice(3)}` : `a ${antes}`} con un ${nombreCarta(carta)}.`; }
      else if (s.virus.length === 1) { cs[jug.p].splice(jug.i, 1); descarte.push(s.organo, ...s.virus, carta); texto = `<b>[destruye|destruyes]</b> ${antes} con un ${nombreCarta(carta)}.`; }
      else { s.virus.push(carta); texto = `[infecta|infectas] ${antes} con un ${nombreCarta(carta)}.`; }
      break;
    }
    case 'medicina': {
      const s = cs[j][jug.i], nom = ORGANO[s.organo.color];
      if (s.virus.length) { descarte.push(s.virus.pop(), carta); texto = `[cura su|curas tu] ${nom}.`; }
      else { s.meds.push(carta); texto = s.meds.length === 2 ? `<b>[inmuniza su|inmunizas tu]</b> ${nom}: ya nadie lo puede tocar.` : `[vacuna su|vacunas tu] ${nom}.`; }
      break;
    }
    case 'trasplante': {
      const x = cs[jug.a.p][jug.a.i], y = cs[jug.b.p][jug.b.i];
      texto = `[hace|haces] un Trasplante: cambia ${organoDe(e, jug.a.p, x)} por ${organoDe(e, jug.b.p, y)}.`;
      cs[jug.a.p][jug.a.i] = y; cs[jug.b.p][jug.b.i] = x;
      descarte.push(carta);
      break;
    }
    case 'ladron': {
      const [s] = cs[jug.p].splice(jug.i, 1);
      cs[j].push(s); descarte.push(carta);
      texto = `[le roba|le robas] ${organoDe(e, jug.p, s)} con el Ladrón de órganos.`;
      break;
    }
    case 'error': {
      const t = cs[j]; cs[j] = cs[jug.p]; cs[jug.p] = t; descarte.push(carta);
      texto = `[juega|juegas] Error médico: [cambia su|cambias tu] cuerpo entero con el ${jug.p === TU ? 'tuyo' : `de ${e.nombres[jug.p]}`}.`;
      break;
    }
    case 'contagio': {
      const movs = contagiar(e, j, excluir);
      for (const m of movs) cs[m.p][m.i].virus.push(cs[j][m.de].virus.pop());
      descarte.push(carta);
      texto = `[juega|juegas] Contagio: le [pasa|pasas] ${movs.length === 1 ? 'un virus' : `${movs.length} virus`} a ${[...new Set(movs.map(m => m.p === TU ? 'ti' : e.nombres[m.p]))].join(' y ')}.`;
      break;
    }
    case 'cuarentena': {
      const s = cs[j][jug.i]; fuera.push(s.virus.pop()); descarte.push(carta);
      texto = `[pone|pones] en Cuarentena el virus de [su|tu] ${ORGANO[s.organo.color]}: sale del juego.`;
      break;
    }
    default: descarte.push(carta);
  }
  return { cuerpos: cs, descarte, fuera, texto };
}

// ---- Jugar ----
export function jugar(e, j, jug, azar, por) {
  if (quienActua(e) !== j || e.espera) throw new Error('No es tu turno');
  e = copia(e);
  const k = e.manos[j].findIndex(c => c.id === jug.id);
  if (k < 0) throw new Error('Esa carta no está en la mano');
  if (!jugadas(e, j, jug.id).some(x => mismo(x, jug))) throw new Error('Jugada no válida');
  const [carta] = e.manos[j].splice(k, 1);
  e.enJuego = { carta, jug, excluir: [], preguntados: [], ...(por ? { por } : {}) };
  return resolver(e, azar);
}
const mismo = (x, y) => JSON.stringify(x) === JSON.stringify(y);

// Antes de aplicar: cada afectado que tenga el Traje decide si lo usa (en orden desde el que juega)
function resolver(e, azar) {
  const j = e.turno, { jug } = e.enJuego;
  const orden = victimas(e, j, jug).sort((x, y) => ((x - j + e.n) % e.n) - ((y - j + e.n) % e.n));
  const v = orden.find(p => !e.enJuego.preguntados.includes(p) && e.manos[p].some(c => c.trat === 'traje'));
  if (v !== undefined) { e.espera = { tipo: 'traje', quien: v }; return e; }
  return aplicar(e, azar);
}

export function responderTraje(e, usar, azar) {
  if (e.espera?.tipo !== 'traje') throw new Error('Nadie está esperando el Traje');
  e = copia(e);
  const v = e.espera.quien, j = e.turno, en = e.enJuego;
  e.espera = null;
  en.preguntados.push(v);
  if (!usar) return resolver(e, azar);
  const k = e.manos[v].findIndex(c => c.trat === 'traje');
  e.descarte.push(...e.manos[v].splice(k, 1));
  en.excluir.push(v);
  apunta(e, v, `[se pone|te pones] el <b>Traje de protección</b>: ${nombreCarta(en.carta)} no [le|te] hace nada.`);
  if (en.jug.k === 'guante' || en.jug.k === 'contagio') {
    if (en.jug.k === 'contagio' && !contagiar(e, j, en.excluir).length) return perder(e, azar);
    return resolver(e, azar);
  }
  // Una carta contra una sola persona: el que la jugó busca otro objetivo (puede ser él mismo)
  const otras = jugadas(e, j, en.carta.id, en.excluir);
  if (!otras.length) return perder(e, azar);
  e.espera = { tipo: 'otro', quien: j };
  return e;
}

export function redirigir(e, jug, azar) {
  if (e.espera?.tipo !== 'otro') throw new Error('No hay que elegir otro objetivo');
  e = copia(e);
  if (!jugadas(e, e.turno, e.enJuego.carta.id, e.enJuego.excluir).some(x => mismo(x, jug))) throw new Error('Jugada no válida');
  e.espera = null;
  e.enJuego.jug = jug;
  return resolver(e, azar);
}
// Opciones para el nuevo objetivo
export const otrosObjetivos = e => (e.espera?.tipo === 'otro' ? jugadas(e, e.turno, e.enJuego.carta.id, e.enJuego.excluir) : []);

function perder(e, azar) {
  e.descarte.push(e.enJuego.carta);
  apunta(e, e.turno, `[se queda|te quedas] sin objetivo: ${nombreCarta(e.enJuego.carta)} va al descarte.`);
  e.enJuego = null;
  return despuesDeJugar(e, null, azar);
}

function aplicar(e, azar) {
  const j = e.turno, { carta, jug, excluir } = e.enJuego;
  const r = efecto(e, j, jug, carta, excluir);
  e.cuerpos = r.cuerpos; e.descarte.push(...r.descarte); e.fuera.push(...r.fuera);
  e.ultima = { j, k: jug.k, p: jug.p ?? null };
  if (jug.k === 'guante') {
    const botan = e.cuerpos.map((_, p) => p).filter(p => p !== j && !excluir.includes(p));
    for (const p of botan) { e.descarte.push(...e.manos[p]); e.manos[p] = []; }
    r.texto = `[juega|juegas] el <b>Guante de látex</b>: ${botan.length ? 'los demás botan su mano y en su turno solo roban' : 'nadie bota nada'}.`;
  }
  if (jug.k === 'segunda') {
    const t = e.manos[j]; e.manos[j] = e.manos[jug.p]; e.manos[jug.p] = t;
    r.texto = `[pide|pides] una Segunda opinión: [cambia su|cambias tu] mano con ${jug.p === TU ? 'la tuya' : `la de ${e.nombres[jug.p]}`}.`;
  }
  if (jug.k === 'horas') r.texto = '[juega|juegas] <b>Horas extra</b>: [puede jugar sus|puedes jugar tus] otras dos cartas.';
  apunta(e, j, r.texto, e.enJuego.por);
  e.enJuego = null;
  // ¿Alguien completó su cuerpo? Primero el que jugó
  for (let d = 0; d < e.n; d++) {
    const p = (j + d) % e.n;
    if (sanos(e.cuerpos[p]) >= e.meta) {
      e.ganador = p; e.fase = 'fin';
      apunta(e, null, `🏆 ${p === TU ? '¡<b>Ganaste</b>!' : `Gana <b>${e.nombres[p]}</b>`} con ${e.meta} órganos sanos, en la ronda ${e.ronda}.`);
      return e;
    }
  }
  return despuesDeJugar(e, jug.k, azar);
}

// Horas extra deja jugar 2 cartas más; Segunda opinión, 1 de las que recibiste (sin descartar)
function despuesDeJugar(e, k, azar) {
  const j = e.turno;
  if (e.extra) e.extra.quedan--;
  else if (k === 'horas') e.extra = { quedan: 2, por: 'horas' };
  else if (k === 'segunda') e.extra = { quedan: 1, por: 'segunda' };
  if (e.extra && (e.extra.quedan <= 0 || !todasLasJugadas(e, j).length)) e.extra = null;
  if (e.extra) return e;
  return terminarTurno(e, azar);
}

export function pasar(e, azar) {
  if (!e.extra || e.espera) throw new Error('Solo se pasa en una jugada extra');
  e = copia(e);
  e.extra = null;
  return terminarTurno(e, azar);
}

export function descartar(e, j, ids, azar, por) {
  if (quienActua(e) !== j || e.espera || e.extra) throw new Error('Ahora no se puede descartar');
  if (!(ids.length >= 1 && ids.length <= MANO)) throw new Error('Se descartan de 1 a 3 cartas');
  e = copia(e);
  for (const id of ids) {
    const k = e.manos[j].findIndex(c => c.id === id);
    if (k < 0) throw new Error('Esa carta no está en la mano');
    e.descarte.push(...e.manos[j].splice(k, 1));
  }
  apunta(e, j, `[descarta|descartas] ${ids.length === 1 ? 'una carta' : `${ids.length} cartas`}.`, por);
  return terminarTurno(e, azar);
}

function terminarTurno(e, azar) {
  completarMano(e, e.turno, azar);
  e.turno = (e.turno + 1) % e.n;
  e.turnos++;
  if (e.turno === e.inicio) e.ronda++;
  return empezarTurno(e, azar);
}

// Sin cartas (por el Guante) no puedes jugar ni descartar: solo robas y pasa el turno
function empezarTurno(e, azar) {
  let vueltas = 0;
  while (!e.manos[e.turno].length && vueltas++ < e.n) {
    completarMano(e, e.turno, azar);
    apunta(e, e.turno, '[no tiene cartas: solo roba|no tienes cartas: solo robas] y pasa el turno.');
    e.turno = (e.turno + 1) % e.n;
    e.turnos++;
    if (e.turno === e.inicio) e.ronda++;
  }
  return e;
}

// Para las pruebas: todas las cartas en juego, en cualquier lugar
export function todasLasCartas(e) {
  const out = [...e.mazo, ...e.descarte, ...e.fuera, ...e.manos.flat()];
  for (const cuerpo of e.cuerpos) for (const s of cuerpo) out.push(s.organo, ...s.virus, ...s.meds);
  if (e.enJuego) out.push(e.enJuego.carta);
  return out;
}
