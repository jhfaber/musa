// Practica con rivales (specs 072, 073 y 077): la pantalla de la mesa. Pinta la partida y manda tus toques a la lógica pura
// (logica/mesa.js); los rivales juegan solos con una pausa corta. practica.js la usa en el modo "👥 Con rivales".
import { COLUMNAS, FILA_MIN, FILA_MAX, INICIO, clave, girar, espaciosValidos } from './logica/mina.js';
import {
  leerCuadros, nuevaPartida, siguienteRonda, jugar, turnoMaquina, esTuTurno, TU, RONDAS, ICONO_HERRAMIENTA, textoCarta,
  NOMBRE_ENANO, ETIQUETA_ROL, nombreDe, PIEZAS_MESA, cambiarPiezaMesa, validas, limites, papelesPosibles, puedeObjetivo, A_JUGADOR, bloqueado, enfrente,
  descontarReloj, faltan, siguienteJugador, senalado, munecoQueMueve, descartesFigura, minaPara, derrumbable, decirColor, mirarComoCapitan, decirMeta, elegirGanador, NOMBRE_META
} from './logica/mesa.js';
import { METAS } from './logica/mina.js';
import { negrita, nombreCarta, queHace, dibujo, imagenCarta as imagenAccion } from './practica-dibujo.js';
import { abrirMazo, leerMazo } from './mazo.js';
import { botonesHtml as botonesSaboteadores, tocar as tocarSaboteadores, leerSaboteadores, alCambiarSaboteadores } from './saboteadores.js';

// Musa (comun/guardar.js) es global del script clásico: no cuelga de window
const musa = () => (typeof Musa === 'undefined' ? null : Musa);
const GUARDADO = 'musa.saboteur.practica.v1';
const PAUSA = 750;   // ms entre turno y turno de los rivales
const OBJETIVO = {
  buscador: 'quieres llegar al oro',
  saboteador: 'quieres que nadie llegue al oro (sin que te descubran)',
  azul: 'quieres que tu equipo llegue al 🐉 dragón (sin puertas verdes en el camino)',
  verde: 'quieres que tu equipo llegue a la 🕷️ araña (sin puertas azules en el camino)',
  jefe: 'ganas si llega cualquier equipo a su meta; solo pierdes si gana el saboteador'
};
const nombre = (c, casa) => (c.tipo === 'camino' ? nombreCarta(c) : textoCarta(c, casa));
const EXPLICA = {
  robo: '**Robo:** se pone frente a ti (tócate). Al final de la ronda, ya repartido el oro, le quitas 1 a otro jugador (aquí, a quien más tenga). No vale si terminas Atrapado.',
  quitamanos: '**¡Quita las manos!:** toca a quien tenga un 💰 Robo enfrente para quitárselo.',
  atrapado: '**Atrapado:** toca a otro jugador. Mientras lo tenga no puede poner caminos, y si sigue Atrapado al final no cobra ni roba.',
  libertad: '**Libertad:** toca a quien esté ⛓️ Atrapado (también a ti) para soltarlo.',
  inspeccion: '**Inspección:** toca a otro jugador y ves su enano en secreto.',
  sombreros: '**Cambio de sombreros:** toca a cualquier jugador (también a ti): cambia su enano por uno de los que no se repartieron.',
  manos: '**Cambio de manos:** toca a otro jugador: te quedas con su mano y él con la tuya (y roba 1).'
};
// Spec 081: en el modo base el Atrapado solo frena; al final cobra y roba como todos
const EXPLICA_CASA = {
  robo: '**Robo:** se pone frente a ti (tócate). Al final de la ronda, ya repartido el oro, le quitas 1 a otro jugador (aquí, a quien más tenga).',
  atrapado: '**Atrapado:** toca a otro jugador. Mientras lo tenga no puede poner caminos (se quita con Libertad o descartando 2). Al final de la ronda cobra igual.',
  // Spec 093
  manos: '**🔄 Relevo:** es tu acción. El descarte vuelve al mazo y se baraja, y cada uno **completa su mano** hasta 6 (nadie pierde lo que tiene). Esta carta sale del juego.',
  tregua: '**🥖 Provisiones:** es tu acción. Todos **completan su mano** hasta 6.'
};
// Spec 093: en el modo base la escalera no se derrumba y detrás de una puerta solo construye quien dijo ese color
const explicaCasa = c => (c.escalera ? `${queHace(c)} 🏠 Aquí **no se derrumba**: es un punto de avance seguro.`
  : c.puerta ? `${queHace(c)} 🏠 Detrás de ella solo construye quien dijo ${c.puerta === 'azul' ? '🔵' : '🟢'} (y el 🎩 Jefe).` : null);
const explica = (c, casa) => casa && explicaCasa(c) ? explicaCasa(c) : casa && EXPLICA_CASA[c.tipo] ? EXPLICA_CASA[c.tipo] : c.tipo === 'sabotaje' ? `**Sabotaje:** tócale el nombre a otro jugador para romperle ${ICONO_HERRAMIENTA[c.herramienta]}. Mientras la tenga rota no puede poner caminos.`
  : c.tipo === 'reparar' ? `**Reparación:** toca a quien tenga ${c.arregla.map(h => ICONO_HERRAMIENTA[h]).join(' o ')} roto (también a ti) para arreglarlo.${c.arregla.length > 1 ? ' Arregla solo una.' : ''}`
  : EXPLICA[c.tipo] ?? queHace(c);
const icono = enano => NOMBRE_ENANO[enano].split(' ')[0];
const COLOR = { azul: '🔵', verde: '🟢', jefe: '🎩' };
// Spec 078: en ⚔️ Equipos cada jugador se pinta con el color que dijo
const TINTE = { azul: '#5b9cf0', verde: '#4cc47f', saboteador: '#e0677a', jefe: '#f2c46b' };
const EQUIPO_NOMBRE = { azul: '🔵 Azules', verde: '🟢 Verdes', saboteador: '🕵️ Saboteadores', jefe: '🎩 Jefe' };
// Spec 083: lo que dice la ayuda según cuántos saboteadores se eligieron
const textoSaboteadores = s => (s === null ? '1 saboteador, y con número par también el 🎩 Jefe' : s ? `con ${s} saboteador${s > 1 ? 'es' : ''}` : 'sin saboteador');
// Spec 087: las metas del modo base (imagen al voltearla, emoji si la miraste) y hacia dónde dijo cada uno que hay que ir
const IMAGEN_META = { dragon: 'meta-dragon', arana: 'meta-arana', roca: 'meta-roca-negra' };
const EMOJI_META = { dragon: '🐉', arana: '🕷️', roca: '🪨' };
const FLECHA = Object.fromEntries(METAS.map((k, i) => [k, ['⬆️', '➡️', '⬇️'][i]]));
const LUGAR = Object.fromEntries(METAS.map((k, i) => [k, ['arriba', 'al medio', 'abajo'][i]]));
const CORTO = Object.fromEntries(METAS.map((k, i) => [k, ['arriba', 'medio', 'abajo'][i]]));
// Spec 080: la imagen de cada enano para la tarjeta de "Tu enano"
const IMAGEN_ENANO = { azul: 'enano-buscador-azul', verde: 'enano-buscador-verde', saboteador: 'enano-saboteador-base', buscador: 'enano-buscador-base', jefe: 'enano-jefe' };
// La miniatura de una carta (registro): el camino dibujado o la imagen de la acción
const miniatura = (c, base) => (!c ? '' : `<span class="mesa-mini" aria-hidden="true">${c.tipo === 'camino' ? dibujo(c) : `<img src="${base}${imagenAccion(c)}" alt="">`}</span>`);
const textoFalta = d => (d >= 15 ? '🔒 cerrado' : d === 0 ? '¡toca la meta!' : `faltan ${d}`);
const minutos = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// Spec 077: cómo termina una ronda del modo equipos
const GANA_CASA = { azul: '🐉 <b>¡Gana el equipo azul!</b>', verde: '🕷️ <b>¡Gana el equipo verde!</b>', saboteador: '🕵️ <b>¡Gana el saboteador!</b>' };

export function crearRivales({ base, reglas, alCambiar }) {
  const cuadros = leerCuadros(reglas);
  const guardado = musa()?.leer(GUARDADO, null)?.rivales ?? {};
  // Spec 080: siempre empieza en ⚔️ Equipos (el modo guardado no se lee) y sin las piezas que ya no existen
  const ajustes = { jugadores: 5, papel: 'azar', aprendiz: false, rivales: 'agresivo', abiertas: false, ...guardado, modo: 'equipos', piezas: validas(guardado.piezas ?? (guardado.especiales ? ['especiales'] : [])) };
  delete ajustes.especiales;
  let avisoPiezas = '';
  let mesa = null;
  let elegida = null, girada = false, descartandoDos = false;
  let derrumbando = null;   // spec 077: las 3 cartas elegidas para descartar y derrumbar
  let muneco = null;        // spec 099: las cartas elegidas para descartar con la 🧍 figura (3 para ponerla, 2 para pasarla)
  let reloj = null, tic = null;
  const casa = () => ajustes.modo !== 'piezas';

  const guardar = () => musa()?.guardar(GUARDADO, { ...(musa()?.leer(GUARDADO, null) ?? {}), rivales: ajustes });
  const limpiarMano = () => { elegida = null; girada = false; descartandoDos = false; derrumbando = null; muneco = null; };
  const cuantasFigura = () => descartesFigura(mesa, TU);
  const apuntando = () => muneco?.length === cuantasFigura() && esTuTurno(mesa);   // falta tocar a quien le pones la figura
  const ajustar = () => {   // la cantidad y tu papel siempre dentro de lo que permiten el modo y las piezas
    const { min, max } = limites(cuadros, casa());
    ajustes.jugadores = Math.min(max, Math.max(min, ajustes.jugadores));
    if (ajustes.papel !== 'azar' && !papelesPosibles(ajustes.piezas, cuadros, ajustes.jugadores, casa(), casa() ? leerSaboteadores() : null).includes(ajustes.papel)) ajustes.papel = 'azar';
  };
  // Spec 082: en ⚔️ Equipos se reparte del mazo armado en "🃏 Armar el mazo"
  const opciones = () => ({ modo: casa() ? 'equipos' : 'piezas', jugadores: ajustes.jugadores, papel: ajustes.papel, piezas: ajustes.piezas,
    mazo: casa() ? leerMazo() : undefined, saboteadores: casa() ? leerSaboteadores() : null,   // spec 083
    rivales: ajustes.rivales === 'neutral' ? 'neutral' : 'agresivo',   // spec 089
    abiertas: casa() && !!ajustes.abiertas });   // spec 092
  // Spec 083: si cambian los saboteadores (aquí o en Cómo jugar), partida nueva con esa cantidad
  alCambiarSaboteadores(() => { if (mesa && casa()) { nueva(); alCambiar(); } });
  const tu = () => mesa.jugadores[TU];
  // Spec 084: en ⚔️ Equipos cada jugador se pinta con lo que ES (tú lo ves; los rivales no lo saben)
  const colorDe = x => (mesa.casa ? TINTE[mesa.jugadores[x].enano] ?? TINTE[mesa.jugadores[x].dice] : mesa.jugadores[x].color);
  const capitanDe = x => mesa.casa && (mesa.capitan?.azul === x || mesa.capitan?.verde === x);
  const carta = () => { if (elegida === null) return null; const c = tu().mano[elegida]; return girada ? girar(c) : c; };

  function nueva() { detener(); ajustar(); mesa = nuevaPartida(Math.random, opciones(), cuadros); limpiarMano(); programar(); correrReloj(); }
  function detener() { clearTimeout(reloj); reloj = null; clearInterval(tic); tic = null; }
  // Spec 077: los minutos de la ronda (spec 094: 20 la primera, 15 las demás) corren mientras estás en la Practica (la lógica descuenta; aquí solo se mide)
  function correrReloj() {
    clearInterval(tic); tic = null;
    if (!mesa?.casa || mesa.fin) return;
    let antes = Date.now();
    // Cada 250 ms descuenta el reloj de la ronda
    tic = setInterval(() => {
      const ahora = Date.now();
      const agotado = mesa.reloj.agotado;
      const turno = mesa.turnoN;
      mesa = descontarReloj(mesa, ahora - antes);
      antes = ahora;
      if (mesa.fin) { clearInterval(tic); tic = null; }
      if (mesa.turnoN !== turno || mesa.fin) { limpiarMano(); alCambiar(); programar(); return; }
      if (mesa.reloj.agotado !== agotado) alCambiar();
      else {
        document.querySelectorAll('[data-reloj]').forEach(x => { x.textContent = minutos(mesa.reloj.restante); });
      }
    }, 250);
  }
  // Los rivales juegan uno por uno, con una pausa para que se vea lo que hace cada uno
  function programar() {
    clearTimeout(reloj); reloj = null;
    if (!mesa || mesa.fin || mesa.turno === TU) return;
    if (mesa.fase) return;   // spec 087: nadie juega mientras dices tu color, miras como capitán o eliges ganador
    reloj = setTimeout(() => { mesa = turnoMaquina(mesa, Math.random); alCambiar(); programar(); }, PAUSA);
  }
  function tuJugada(accion) {
    const antes = mesa.jugadas;
    mesa = jugar(mesa, TU, accion);
    if (mesa.jugadas > antes || mesa.turno !== TU || mesa.fin) { limpiarMano(); programar(); }
  }
  const sinObjetivo = c => mesa.casa && (c?.tipo === 'manos' || c?.tipo === 'tregua');   // spec 093 y 099: 🔄 Relevo y 🥖 Provisiones
  const objetivoValido = x => { const c = carta(); return !!c && esTuTurno(mesa) && A_JUGADOR.includes(c.tipo) && puedeObjetivo(mesa, TU, c, x); };

  function casilla(k) {
    if (k === INICIO) return `<span class="mina-carta"><img src="${base}cartas/camino-escalera.webp" alt="Carta de inicio"></span>`;
    const meta = mesa.mina.metas[k];
    if (meta && meta.tipo) {   // spec 087: dragón, araña o roca; encima, quiénes dicen que hay que ir ahí
      const dicen = mesa.jugadores.map((j, x) => [j, x]).filter(([j]) => j.vamos === k)
        .map(([j, x]) => `<i style="--color:${TINTE[j.dice]}" title="${j.nombre} dice: vamos ahí">${x === TU ? 'Tú' : j.nombre[0]}</i>`).join('');
      const marcas = dicen ? `<span class="mesa-vamos">${dicen}</span>` : '';
      if (meta.abierta) return `<span class="mina-carta mina-meta--abierta"><img src="${base}cartas/${IMAGEN_META[meta.tipo]}.webp" alt="${NOMBRE_META[meta.tipo]}">${marcas}</span>`;
      const visto = meta.vista || tu().sabe[k] || (mesa.fin && ajustes.aprendiz);
      const tipo = visto ? (typeof visto === 'string' ? visto : meta.tipo) : null;
      return `<button class="mina-carta mina-meta" data-casilla="${k}" aria-label="Meta boca abajo${tipo ? `: ${NOMBRE_META[tipo]}` : ''}">${tipo ? EMOJI_META[tipo] : '?'}${marcas}</button>`;
    }
    if (meta) {
      if (meta.abierta) return `<span class="mina-carta mina-meta--abierta"><img src="${base}cartas/${meta.oro ? 'meta-oro' : 'meta-roca-negra'}.webp" alt="${meta.oro ? 'Oro' : 'Roca'}"></span>`;
      const visto = meta.vista || (mesa.fin && ajustes.aprendiz);
      return `<button class="mina-carta mina-meta" data-casilla="${k}" aria-label="Meta boca abajo">${visto ? (meta.oro ? '🥇' : '🪨') : '?'}</button>`;
    }
    const c = mesa.mina.tablero[k];
    const num = mesa.numeros?.[k];
    if (c) return `<button class="mina-carta mina-puesta" data-casilla="${k}" aria-label="${nombreCarta(c)} puesto${num ? `, obra ${num}` : ''}">${dibujo(c)}${num ? `<span class="mesa-num" style="--color:${colorDe(mesa.obras[num - 1].quien)}">${num}</span>` : ''}</button>`;
    return `<button class="mina-hueco" data-casilla="${k}" aria-label="Espacio vacío"></button>`;
  }

  // Spec 080: cada jugador es una ficha con su inicial en un círculo de su color, las cartas que tiene y sus trabas
  function fichaJugador(j, x, conObjetivo, siguiente) {
    const valido = objetivoValido(x);
    const visto = x === TU || mesa.fin || ajustes.aprendiz ? j.enano : tu().conoce[x];
    const enano = visto ? `<span class="mesa-enano" title="${nombreDe(visto, mesa.casa)}">${icono(visto)}</span>` : '';
    const trabas = [...j.rotas.map(h => ICONO_HERRAMIENTA[h]), ...(j.atrapado ? ['⛓️'] : [])];
    const juega = mesa.turno === x && !mesa.fin;
    const etiqueta = juega ? '<span class="mesa-le-toca">juega</span>' : x === siguiente && !mesa.fin ? '<span class="mesa-sigue">sigue</span>' : '';
    const munecos = mesa.casa && senalado(mesa, x) ? '<span class="mesa-muneco" title="Tiene la figura del saboteur: no puede construir ni derrumbar">🧍</span>' : '';
    // Spec 092: con las manos abiertas se ven las cartas de los rivales
    const abierta = mesa.casa && mesa.opciones?.abiertas && x !== TU && j.mano.length ? `<span class="mesa-mano-abierta" aria-label="Sus cartas">${j.mano.map(c => miniatura(c, base)).join('')}</span>` : '';
    return `<button class="mesa-jugador${juega ? ' mesa-jugador--turno' : ''}${x === siguiente && !juega && !mesa.fin ? ' mesa-jugador--sigue' : ''}${valido || (apuntando() && x !== TU) ? ' mesa-jugador--objetivo' : ''}${x === TU ? ' mesa-jugador--tu' : ''}"
        data-objetivo="${x}" ${conObjetivo && !valido && !apuntando() ? 'disabled' : ''} style="--color:${colorDe(x)}" role="listitem"
        aria-label="${j.nombre}${mesa.casa ? `, dice ${j.dice}` : ''}${j.rotas.length ? `, herramientas rotas: ${j.rotas.join(', ')}` : ''}${j.atrapado ? ', Atrapado' : ''}${j.robo ? ', con Robo' : ''}, ${j.mano.length} cartas${juega ? ', juega' : ''}">
      <span class="mesa-avatar">${j.nombre[0]}${enano}</span>
      <span class="mesa-info">
        <span class="mesa-nombre">${j.nombre}</span>
        <span class="mesa-estado">${mesa.casa ? `<span class="mesa-dijo" title="Dijo ${j.dice}${j.vamos ? ` y que hay que ir ${LUGAR[j.vamos]}` : ''}">${capitanDe(x) ? '👑' : ''}🗣️${COLOR[j.dice]}${j.vamos ? FLECHA[j.vamos] : ''}</span>` : ''}<i class="mesa-abanico" aria-hidden="true"></i>${j.mano.length}${j.robo ? ' · 💰' : ''}${mesa.oro[x] ? ` · 🪙${mesa.oro[x]}` : ''}</span>
      </span>
      ${etiqueta}${munecos ? `<span class="mesa-munecos">${munecos}</span>` : ''}${abierta}
      ${trabas.length ? `<span class="mesa-trabas">${trabas.map(t => `<i>${t}</i>`).join('')}</span>` : ''}
    </button>`;
  }

  function jugadoresHtml() {
    const c = carta();
    const conObjetivo = c && A_JUGADOR.includes(c.tipo) && esTuTurno(mesa);
    const siguiente = mesa.fin ? null : siguienteJugador(mesa);
    if (!mesa.casa) return `<div class="mesa-jugadores" role="list" aria-label="Jugadores">${mesa.jugadores.map((j, x) => fichaJugador(j, x, conObjetivo, siguiente)).join('')}</div>`;
    // Spec 078, 080 y 084: una tarjeta por lo que ES cada uno (azules, verdes y, si hay, saboteadores), primero la tuya
    const falta = faltan(mesa);
    const mio = tu().enano;
    const grupos = [mio, ...['azul', 'verde', 'saboteador', 'jefe'].filter(e => e !== mio)]
      .filter(e => e === 'azul' || e === 'verde' || mesa.jugadores.some(j => j.enano === e));
    return `<div class="mesa-equipos">${grupos.map(e => {
      const miembros = mesa.jugadores.map((j, x) => [j, x]).filter(([j]) => j.enano === e);
      const cartas = miembros.reduce((t, [j]) => t + j.mano.length, 0);
      const avance = e === 'saboteador' ? '<span class="mesa-avance mesa-avance--sab">quieren que nadie llegue</span>'
        : e === 'jefe' ? '<span class="mesa-avance mesa-avance--sab">gana si llega cualquiera</span>'
        : `<span class="mesa-avance${falta[e] === 0 ? ' mesa-avance--meta' : falta[e] >= 15 ? ' mesa-avance--cerrado' : ''}">🛤️ ${textoFalta(falta[e])}</span>`;
      return `<section class="mesa-equipo${e === mio ? ' mesa-equipo--mio' : ''}${e === 'saboteador' ? ' mesa-equipo--sab' : ''}" style="--equipo:${TINTE[e]}" aria-label="${EQUIPO_NOMBRE[e]}">
        <header class="mesa-equipo-cab">
          <b>${EQUIPO_NOMBRE[e]}</b>${e === mio ? `<small>${e === 'saboteador' || e === 'jefe' ? 'tu bando' : 'tu equipo'}</small>` : ''}
          ${avance}
        </header>
        <div class="mesa-jugadores" role="list">${miembros.map(([j, x]) => fichaJugador(j, x, conObjetivo, siguiente)).join('')}</div>
        <footer class="mesa-equipo-pie"><span>🃏 ${cartas} en la mano</span></footer>
      </section>`;
    }).join('')}</div>`;
  }

  // Spec 085: los equipos en una línea cada uno (para la pantalla completa): círculos con la inicial, quién juega, quién
  // sigue, las trabas y la figura; se tocan igual que las fichas grandes para jugarle una carta a alguien
  function compactoHtml() {
    const c = carta();
    const conObjetivo = c && A_JUGADOR.includes(c.tipo) && esTuTurno(mesa);
    const siguiente = mesa.fin ? null : siguienteJugador(mesa);
    const falta = mesa.casa ? faltan(mesa) : null;
    const punto = (j, x) => {
      const valido = objetivoValido(x);
      const trabas = [...j.rotas.map(h => ICONO_HERRAMIENTA[h]), ...(j.atrapado ? ['⛓️'] : [])];
      const conMuneco = mesa.casa && senalado(mesa, x);
      const juega = mesa.turno === x && !mesa.fin;
      return `<button class="mesa-punto${juega ? ' mesa-punto--turno' : ''}${x === siguiente && !juega ? ' mesa-punto--sigue' : ''}${valido || (apuntando() && x !== TU) ? ' mesa-punto--objetivo' : ''}${x === TU ? ' mesa-punto--tu' : ''}"
          data-objetivo="${x}" ${conObjetivo && !valido && !apuntando() ? 'disabled' : ''} style="--color:${colorDe(x)}"
          aria-label="${j.nombre}${capitanDe(x) ? ', capitán' : ''}${trabas.length ? `, con ${trabas.length} traba${trabas.length > 1 ? 's' : ''}` : ''}${juega ? ', juega' : ''}">${capitanDe(x) ? '<i class="mesa-punto-corona">👑</i>' : ''}${x === TU ? 'Tú' : j.nombre[0]}${trabas.length ? `<i class="mesa-punto-traba">${trabas.join('')}</i>` : ''}${conMuneco ? '<i class="mesa-punto-muneco">🧍</i>' : ''}</button>`;
    };
    const filas = !mesa.casa ? [[null, mesa.jugadores.map((j, x) => [j, x])]]
      : [tu().enano, ...['azul', 'verde', 'saboteador', 'jefe'].filter(e => e !== tu().enano)]
        .map(e => [e, mesa.jugadores.map((j, x) => [j, x]).filter(([j]) => j.enano === e)]).filter(([e, m]) => m.length || (e !== 'saboteador' && e !== 'jefe'));
    return `<div class="mesa-compacto">${filas.map(([e, miembros]) => `<div class="mesa-fila-equipo" style="--equipo:${TINTE[e] ?? '#c9b8ff'}">
      ${e ? `<span class="mesa-fila-avance">${e === 'saboteador' ? '🕵️' : e === 'jefe' ? '🎩' : `${COLOR[e]} ${falta[e] >= 15 ? '🔒' : falta[e]}`}</span>` : ''}
      <span class="mesa-fila-puntos">${miembros.map(([j, x]) => punto(j, x)).join('')}</span>

    </div>`).join('')}</div>`;
  }

  // Spec 078: lo que lleva el turno de quien juega (⚡ acción y 🛤️ camino), sacado del registro de este turno
  function turnoHtml() {
    if (!mesa.casa || mesa.fin || mesa.fase) return '';
    const hechas = mesa.registro.filter(r => r.turno === mesa.turnoN && r.quien === mesa.turno && r.clase !== 'info' && !['vamos', 'capitan', 'elegir'].includes(r.tipo));
    const camino = hechas.find(r => r.tipo === 'camino');
    const accion = hechas.find(r => r.tipo !== 'camino' && r.tipo !== 'pasar');
    const j = mesa.jugadores[mesa.turno];
    const casilla = (icono, titulo, r, usado) => `<div class="mesa-casilla${usado ? ' mesa-casilla--hecha' : ''}">
      <b>${icono} ${titulo}</b><small>${r ? `✓ ${r.texto}` : usado ? '✓' : 'libre'}</small></div>`;
    const titulo = mesa.turno === TU ? '👉 Tu turno' : `⏳ Turno de ${j.nombre} <span style="color:${colorDe(mesa.turno)}">${COLOR[j.dice]}</span>`;
    return `<div class="mesa-turno${mesa.turno === TU ? ' mesa-turno--tu' : ''}" aria-live="polite">
      <p class="mesa-turno-titulo">${titulo} <small>· turno ${mesa.turnoN}</small></p>
      <div class="mesa-casillas">${casilla('⚡', 'Acción', accion, mesa.paso.accion)}${casilla('🛤️', 'Camino', camino, mesa.paso.camino)}</div>
    </div>`;
  }

  function ayuda() {
    if (mesa.fin || mesa.fase === 'decir' || mesa.fase === 'elegir') return '';
    if (mesa.fase === 'mirar') return '👑 <b>Eres capitán:</b> toca una <b>meta</b> para mirarla en secreto.';
    if (!esTuTurno(mesa)) return mesa.casa ? '' : `⏳ Juega <b>${mesa.jugadores[mesa.turno].nombre}</b>…`;
    if (muneco) {
      const n = cuantasFigura();
      return muneco.length < n ? `Elige <b>${n} cartas</b> para descartar (llevas ${muneco.length}).`
        : `Ahora toca al <b>jugador</b> ${n === 2 ? 'al que le pasas' : 'que señalas con'} la 🧍 figura: no podrá construir ni derrumbar.`;
    }
    if (derrumbando) return derrumbando.length < 3 ? `Elige <b>3 cartas</b> para descartar (llevas ${derrumbando.length}).` : 'Ahora toca el <b>camino puesto</b> que quieres derrumbar.';
    const jugo = mesa.casa && (mesa.paso.accion || mesa.paso.camino);
    if (jugo && elegida === null) return `Te queda ${mesa.paso.accion ? 'el <b>🛤️ camino</b>' : 'la <b>⚡ acción</b>'}, o toca <b>Terminar turno</b>.`;
    if (mesa.casa && elegida === null && !bloqueado(tu())) return 'Una <b>⚡ acción</b> y un <b>🛤️ camino</b>, en el orden que quieras.';
    if (descartandoDos) return 'Elige <b>otra carta</b> para descartar junto con la elegida.';
    const c = carta();
    const traba = tu().atrapado ? 'Estás ⛓️ <b>Atrapado</b>' : 'Tienes una herramienta rota';
    const figura = mesa.casa && senalado(mesa, TU);
    if (figura && (!c || c.tipo === 'camino' || c.tipo === 'derrumbe')) return 'Tienes la 🧍 <b>figura del saboteur</b>: no puedes construir ni derrumbar. Pásasela a otro <b>descartando 2</b>.';
    if (!c) return bloqueado(tu()) ? `${traba}: no puedes poner caminos. Quítatelo, <b>descarta 2</b> o juega otra carta.` : 'Tu turno: elige una carta de tu mano.';
    if (c.tipo === 'camino') return bloqueado(tu()) ? `${traba}: no puedes poner caminos.` : 'Toca un espacio <b>verde</b> para poner el camino. ¿No encaja? Gírala.';
    if (c.tipo === 'mapa') return mesa.casa ? 'Toca una <b>meta</b> boca abajo para mirarla en secreto: ¿dónde está el 🐉 dragón y dónde la 🕷️ araña?' : 'Toca una <b>meta</b> boca abajo para mirarla en secreto.';
    if (c.tipo === 'derrumbe') return 'Toca un <b>camino puesto</b> para quitarlo (las 🪜 escaleras no se derrumban).';
    if (sinObjetivo(c)) return 'Toca <b>▶ Jugar carta</b>.';
    return mesa.jugadores.some((_, x) => objetivoValido(x)) ? 'Toca a un <b>jugador</b> de la mesa (los que se pueden están marcados).' : 'Ahora nadie puede recibir esta carta: juega otra o pasa.';
  }

  // Spec 078: en ⚔️ Equipos la tabla final va por equipo (de verdad) y el saboteador al final
  const equipoReal = j => (j.enano === 'azul' || j.enano === 'verde' ? j.enano : null);
  const ordenTabla = () => {
    const filas = mesa.jugadores.map((j, x) => [j, x]);
    const orden = { azul: 0, verde: 1, jefe: 2, saboteador: 3 };
    return mesa.casa ? filas.sort((a, b) => (orden[a[0].enano] ?? 3) - (orden[b[0].enano] ?? 3)) : filas;
  };

  function resultadoHtml() {
    const r = mesa.resultado;
    const ultima = !mesa.casa && mesa.ronda >= RONDAS;
    const titulo = mesa.casa ? `${GANA_CASA[r.ganan] ?? '😶 <b>Nadie gana esta ronda.</b>'} Ronda ${mesa.ronda}.`
      : `${mesa.fin === 'oro' ? '🏆 <b>¡Llegaron al oro!</b>' : '😵 <b>Nadie llegó al oro.</b>'} Ronda ${mesa.ronda} de ${RONDAS}.`;
    const campeones = r.campeones?.map(x => mesa.jugadores[x].nombre);
    return `<div class="mina-fin">
      <p>${titulo}</p>
      <div class="mina-gana">
        <h4>${r.ganado[TU] > 0 ? `🎉 Ganaste ${r.ganado[TU]} 🪙` : r.ganado[TU] < 0 ? 'Te robaron 1 🪙' : 'Esta ronda no ganaste oro'}</h4>
        ${r.texto.map(t => `<p>${negrita(t)}</p>`).join('')}
        <table class="mesa-tabla"><thead><tr><th>Jugador</th><th>${mesa.casa ? 'Rol' : 'Enano'}</th><th>Ronda</th><th>Total</th></tr></thead><tbody>
          ${ordenTabla().map(([j, x]) => `<tr${x === TU ? ' class="mesa-tabla--tu"' : ''}><td><i style="--color:${mesa.casa ? TINTE[equipoReal(j)] ?? '#c9b8ff' : j.color}"></i>${j.nombre}${j.atrapado ? ' ⛓️' : ''}</td><td>${nombreDe(j.enano, mesa.casa)}</td><td>${r.ganado[x] ? `${r.ganado[x] > 0 ? '+' : ''}${r.ganado[x]}` : '—'}</td><td><b>${mesa.oro[x]}</b></td></tr>`).join('')}
        </tbody></table>
        ${ultima ? `<p class="mesa-campeon">🏆 ${campeones.length > 1 ? `Empate: comparten la victoria <b>${campeones.join(', ')}</b>` : campeones[0] === 'Tú' ? '<b>¡Ganaste la partida!</b>' : `Ganó la partida <b>${campeones[0]}</b>`}.</p>` : ''}
      </div>
      <button class="boton" data-rival="${ultima ? 'nueva' : 'ronda'}">${ultima ? 'Nueva partida' : mesa.casa ? 'Otra ronda (el oro se suma)' : `Siguiente ronda (${mesa.ronda + 1} de ${RONDAS})`}</button>
    </div>`;
  }

  // Spec 078: dos registros aparte. 🛤️ Construcción: cada obra numerada (el número sale en su carta de la mina) con lo que
  // le falta al túnel después; ⚡ Acciones: lo demás, con su número de turno. Lo último arriba; la ronda entera con scroll.
  function registroHtml() {
    const falta = f => (mesa.casa ? `🔵 ${textoFalta(f.azul)} · 🟢 ${textoFalta(f.verde)}` : `🛤️ ${textoFalta(f.todos)}`);
    const obras = [...mesa.obras].reverse().map(o => `<li class="${o.derrumbada ? 'mesa-obra--tachada' : ''}${o.derrumbe ? ' mesa-obra--derrumbe' : ''}" style="--color:${colorDe(o.quien)}">
      <b class="mesa-obra-num">${o.derrumbe ? '💥' : o.n}</b>${miniatura(o.carta, base)}<span>${o.texto}<small class="mesa-falta">${falta(o.falta)}</small></span></li>`).join('');
    const acciones = mesa.registro.filter(r => r.clase !== 'obra').map(r => `<li style="--color:${r.clase === 'info' ? '#c9b8ff' : colorDe(r.quien)}">
      ${r.turno ? `<b class="mesa-obra-num">T${r.turno}</b>` : ''}${miniatura(r.carta, base)}<span>${r.texto}${ajustes.aprendiz && r.motivo ? `<small>${r.motivo}</small>` : ''}</span></li>`).join('');
    const motivosObra = ajustes.aprendiz ? mesa.registro.filter(r => r.clase === 'obra' && r.motivo).slice(0, 1).map(r => `<p class="mesa-nota-obra">🎓 ${r.motivo}</p>`).join('') : '';
    return `<div class="mesa-registros">
      <section class="mesa-log" aria-label="Construcción del túnel"><h4>🛤️ Construcción <small>${mesa.obras.filter(o => !o.derrumbe && !o.derrumbada).length} en la mina</small></h4>
        ${motivosObra}${obras ? `<ol class="mesa-registro">${obras}</ol>` : '<p class="mina-nota">Todavía no se puso ningún camino.</p>'}</section>
      <section class="mesa-log" aria-label="Acciones"><h4>⚡ Acciones</h4>
        ${acciones ? `<ol class="mesa-registro">${acciones}</ol>` : '<p class="mina-nota">Todavía no hay acciones.</p>'}</section>
    </div>`;
  }

  // Spec 087: al empezar dices tu color (puede ser mentira); si una carta tuya abre las dos metas, eliges quién gana
  function faseHtml() {
    if (mesa.fase === 'decir') {
      const yo = tu().enano;
      return `<div class="mesa-fase" style="--equipo:${TINTE[yo] ?? '#e0677a'}">
        <p class="mesa-fase-titulo">🗣️ ¿Qué color dices que eres?</p>
        <p class="mina-nota">Eres <b>${nombreDe(yo, mesa.casa)}</b>.${yo === 'jefe' ? ' Lo normal es decir que eres Jefe (así, quien te trabe se delata); también puedes decir un color para despistar.' : ''} Puedes decir la verdad… o mentir. Después se sortea un 👑 capitán entre los que dicen cada color y mira una meta en secreto.</p>
        <div class="mesa-fase-botones">${[...(yo === 'jefe' ? ['jefe'] : []), 'azul', 'verde'].map(e => `<button class="mesa-btn mesa-btn--principal${e === 'jefe' ? ' mesa-btn--ancho' : ''}" data-decir="${e}" style="--equipo:${TINTE[e]}"><span class="mesa-btn-ico" aria-hidden="true">${COLOR[e]}</span>${e === 'jefe' ? 'Digo que soy Jefe' : `Digo ${e}`}</button>`).join('')}</div>
      </div>`;
    }
    if (mesa.fase === 'elegir') return `<div class="mesa-fase">
        <p class="mesa-fase-titulo">🐉🕷️ Tu carta abrió las dos metas</p>
        <p class="mina-nota">Quien pone la carta elige qué equipo gana.</p>
        <div class="mesa-fase-botones">${['azul', 'verde'].map(e => `<button class="mesa-btn mesa-btn--principal" data-ganador="${e}" style="--equipo:${TINTE[e]}"><span class="mesa-btn-ico" aria-hidden="true">${COLOR[e]}</span>Gana el ${e}</button>`).join('')}</div>
      </div>`;
    return '';
  }
  // Spec 087: "🗣️ Vamos a…": dices adónde ir cuando quieras (verdad o mentira); lo ven todos
  function vamosHtml() {
    if (!mesa.casa || mesa.fin || mesa.fase) return '';
    const mio = tu().vamos;
    return `<div class="chips mina-chips mesa-vamos-fila" role="group" aria-label="Decir a qué meta ir"><span class="mina-etiqueta">🗣️ Vamos:</span>${METAS.map(k =>
      `<button class="chip${mio === k ? ' chip--activo' : ''}" data-vamos="${k}" aria-pressed="${mio === k}" aria-label="Vamos ${LUGAR[k]}">${FLECHA[k]} ${CORTO[k]}</button>`).join('')}</div>`;
  }

  // Spec 080: los botones del turno, parejos: ícono arriba y texto corto abajo
  const boton = (accion, ico, texto, activo, clase = '') => `<button class="mesa-btn${clase}" data-rival="${accion}" ${activo ? '' : 'disabled'}><span class="mesa-btn-ico" aria-hidden="true">${ico}</span>${texto}</button>`;

  // Spec 080: tu mano como abanico de cartas (la elegida sube); la marca ⚡ / 🛤️ queda como cinta en la esquina
  function manoHtml(turno, marcada, usada) {
    const mano = tu().mano;
    if (!mano.length) return '<p class="mina-nota">Te quedaste sin cartas: te saltan el resto de la ronda.</p>';
    const medio = (mano.length - 1) / 2;
    return `<div class="mina-mano mesa-abanico-mano${turno ? '' : ' mina-mano--espera'}" style="--n:${mano.length}">
      ${mano.map((m, i) => {
        const d = i - medio;
        return `<button class="mina-mano-carta${marcada(i) ? ' mina-mano-carta--elegida' : ''}${usada(m) ? ' mina-mano-carta--usada' : ''}" data-mano="${i}"
          style="--giro:${(d * 4).toFixed(1)}deg;--baja:${(d * d * 1.6).toFixed(1)}px" aria-label="${nombre(m, mesa.casa)}${mesa.casa ? (m.tipo === 'camino' ? ', camino' : ', acción') : ''}" ${turno ? '' : 'disabled'}>
          ${mesa.casa ? `<span class="mesa-marca mesa-marca--${m.tipo === 'camino' ? 'camino' : 'accion'}">${m.tipo === 'camino' ? '🛤️' : '⚡'}</span>` : ''}
          ${m.tipo === 'camino' ? dibujo(i === elegida && girada ? girar(m) : m) : `<img src="${base}${imagenAccion(m)}" alt="">`}
        </button>`;
      }).join('')}
    </div>`;
  }

  return {
    // Panel de la mesa: piezas, cuántos juegan, tu papel y modo aprendiz
    ajustesHtml: () => {
      ajustar();
      const { min, max } = limites(cuadros, casa());
      const papeles = [['azar', '🎲 Al azar'], ...papelesPosibles(ajustes.piezas, cuadros, ajustes.jugadores, casa(), casa() ? leerSaboteadores() : null).map(e => [e, nombreDe(e, casa())])];
      const modos = `<div class="chips mina-chips" role="group" aria-label="Modo"><span class="mina-etiqueta">Modo:</span>${[['equipos', '⚔️ Equipos'], ['piezas', '🧩 Juego base y piezas']]
        .map(([v, t]) => `<button class="chip${(casa() ? 'equipos' : 'piezas') === v ? ' chip--activo' : ''}" data-modo-mesa="${v}" aria-pressed="${(casa() ? 'equipos' : 'piezas') === v}">${t}</button>`).join('')}</div>`;
      const piezas = casa() ? '' : `
      <p class="mina-etiqueta">Piezas en juego:</p>
      <div class="chips mina-chips mina-modos" role="group" aria-label="Piezas">${Object.entries(PIEZAS_MESA).map(([id, m]) =>
        `<button class="chip${ajustes.piezas.includes(id) ? ' chip--activo' : ''}" data-pieza-mesa="${id}" aria-pressed="${ajustes.piezas.includes(id)}">${ajustes.piezas.includes(id) ? '✓ ' : ''}${m.icono} ${m.nombre}</button>`).join('')}</div>
      ${ajustes.piezas.length ? '<div class="chips mina-chips"><button class="chip" data-rival="base">⛏️ Solo juego base</button></div>' : ''}
      ${avisoPiezas ? `<p class="mina-aviso-piezas">${avisoPiezas}</p>` : ''}`;
      const mazo = casa() ? `<div class="chips mina-chips"><button class="chip" data-rival="mazo">🃏 Armar el mazo (${Object.values(leerMazo()).reduce((a, b) => a + b, 0)} cartas)</button></div>` : '';
      return `${modos}${mazo}${casa() ? botonesSaboteadores(ajustes.jugadores) : ''}${piezas}
      <div class="chips mina-chips" role="group" aria-label="Cuántos juegan"><span class="mina-etiqueta">Jugadores:</span>${Array.from({ length: max - min + 1 }, (_, i) => min + i).map(n =>
        `<button class="chip${n === ajustes.jugadores ? ' chip--activo' : ''}" data-jugadores="${n}">${n}</button>`).join('')}</div>
      ${casa() ? `<div class="chips mina-chips" role="group" aria-label="Cómo juegan los rivales"><span class="mina-etiqueta">Rivales:</span>${[['neutral', '🤝 Neutral'], ['agresivo', '🔥 Agresivo']].map(([v, t]) =>
        `<button class="chip${(ajustes.rivales ?? 'agresivo') === v ? ' chip--activo' : ''}" data-rivales="${v}" aria-pressed="${(ajustes.rivales ?? 'agresivo') === v}">${t}</button>`).join('')}</div>` : ''}
      <div class="chips mina-chips" role="group" aria-label="Tu ${casa() ? 'rol' : 'papel'}"><span class="mina-etiqueta">Tu ${casa() ? 'rol' : 'papel'}:</span>${papeles.map(([v, t]) =>
        `<button class="chip${v === ajustes.papel ? ' chip--activo' : ''}" data-papel="${v}">${t}</button>`).join('')}</div>
      <div class="chips mina-chips">
        ${casa() ? `<button class="chip${ajustes.abiertas ? ' chip--activo' : ''}" data-rival="abiertas" aria-pressed="${!!ajustes.abiertas}">${ajustes.abiertas ? '✓ ' : ''}👀 Manos abiertas</button>` : ''}
        <button class="chip${ajustes.aprendiz ? ' chip--activo' : ''}" data-rival="aprendiz" aria-pressed="${ajustes.aprendiz}">${ajustes.aprendiz ? '✓ ' : ''}🎓 Modo aprendiz</button>
      </div>
      <p class="mina-modo-ayuda">${ajustes.aprendiz ? `🎓 Ves el ${mesa.casa ? 'rol' : 'enano'} de cada rival y por qué hizo cada jugada. ` : ''}${casa()
        ? `⚔️ <b>Equipos</b> 🏠: 🔵 azules van por el 🐉 dragón y 🟢 verdes por la 🕷️ araña (${textoSaboteadores(leerSaboteadores())}). Un 👑 capitán por color mira una meta; lo que se dice puede ser mentira. ${ajustes.rivales === 'neutral' ? '🤝 Rivales neutrales: cavan y frenan de vez en cuando.' : '🔥 Rivales agresivos: cuando el otro equipo está a 3 cartas o menos, derrumban y traban para frenarlo.'} En tu turno, <b>una acción y un camino</b>; descarta 2 para quitarte una traba o 3 para derrumbar (las 🪜 escaleras no se derrumban). Si dijiste un color, no construyes detrás de una puerta del otro. <b>20 minutos</b> la primera ronda y <b>15</b> las demás.`
        : 'El disfraz, la fiesta y el peaje se practican en <b>Solo</b>.'}</p>`;
    },
    // Spec 080: el reloj, la ronda y el mazo como chips iguales
    resumen: () => (mesa.casa
      ? [`⏱️ <b data-reloj${mesa.reloj.agotado ? ' class="mesa-reloj--fin"' : ''}>${minutos(mesa.reloj.restante)}</b>`, `⚔️ 👥 ${mesa.jugadores.length}`, `Ronda <b>${mesa.ronda}</b>`, `🂠 <b>${mesa.mazo.length}</b>`]
      : [`👥 ${mesa.jugadores.length}`, ['Base', ...mesa.piezas.map(p => PIEZAS_MESA[p].icono)].join(' + '), `Ronda <b>${mesa.ronda}</b>/${RONDAS}`, `🂠 <b>${mesa.mazo.length}</b>`])
      .map(t => `<span class="mesa-stat">${t}</span>`).join(''),
    partes() {
      const c = carta();
      const turno = esTuTurno(mesa);
      const validos = new Set(turno && c?.tipo === 'camino' && !bloqueado(tu()) ? espaciosValidos(minaPara(mesa, TU), c) : []);
      if (turno && derrumbando?.length === 3) Object.entries(mesa.mina.tablero).forEach(([k, x]) => { if (derrumbable(mesa, x)) validos.add(k); });
      const filas = [];
      for (let f = FILA_MIN; f <= FILA_MAX; f++) for (let col = 0; col < COLUMNAS; col++) filas.push(clave(col, f));
      const mapa = (turno && c?.tipo === 'mapa') || mesa.fase === 'mirar';
      const f = mesa.casa ? faltan(mesa) : null;
      const carrera = f ? `<p class="mesa-carrera"><span style="--equipo:${TINTE.azul}">🔵 ${textoFalta(f.azul)}</span><span style="--equipo:${TINTE.verde}">🟢 ${textoFalta(f.verde)}</span></p>` : '';
      const mina = `<div class="mina-tablero" style="--columnas:${COLUMNAS};--valida:${mesa.casa ? TINTE[tu().dice] : '#5fd08a'}">
        ${filas.map(k => `<div class="mina-celda${validos.has(k) || (mapa && mesa.mina.metas[k] && !mesa.mina.metas[k].abierta) ? ' mina-celda--valida' : ''}">${casilla(k)}</div>`).join('')}
      </div>`;
      const tablero = `${carrera}${mina}`;
      // Spec 080: "Tu enano" como tarjeta de identidad, con la carta del enano
      const yo = tu();
      const arriba = `${jugadoresHtml()}
        <div class="mesa-yo" style="--equipo:${mesa.casa && TINTE[yo.enano] ? TINTE[yo.enano] : yo.enano === 'saboteador' ? '#e0677a' : '#f0be5a'}">
          <span class="mesa-yo-carta"><img src="${base}cartas/${IMAGEN_ENANO[yo.enano] ?? 'enano-buscador-base'}.webp" alt="">${mesa.casa && ETIQUETA_ROL[yo.enano] ? `<i class="mesa-rol" style="--rol:${ETIQUETA_ROL[yo.enano][1]}">${ETIQUETA_ROL[yo.enano][0]}</i>` : ''}</span>
          <div><small>${mesa.casa ? 'Tu rol' : 'Tu enano'}</small><b>${nombreDe(yo.enano, mesa.casa)}</b><span>${OBJETIVO[yo.enano]}.</span>
            <span class="mesa-yo-datos">${mesa.casa && senalado(mesa, TU) ? '<span>🧍 Tienes la figura del saboteur: no puedes construir ni derrumbar</span>' : ''}${mesa.casa && mesa.fase !== 'decir' ? `<span>${capitanDe(TU) ? '👑 Capitán · ' : ''}🗣️ Dijiste ${COLOR[yo.dice]}${yo.vamos ? ` · ${FLECHA[yo.vamos]}` : ''}</span>` : ''}<span>🪙 Llevas <b>${mesa.oro[TU]}</b></span></span></div>
        </div>`;
      const quitables = enfrente(tu()).filter(x => x !== 'robo');
      const marcada = i => (derrumbando ? derrumbando.includes(i) : muneco ? muneco.includes(i) : i === elegida);
      const jugo = mesa.casa && (mesa.paso.accion || mesa.paso.camino);
      const accionLibre = !mesa.casa || !mesa.paso.accion;
      // Spec 078: la carta cuya casilla (⚡ o 🛤️) ya usaste se ve apagada; igual sirve para descartar
      const usada = m => mesa.casa && turno && (m.tipo === 'camino' ? mesa.paso.camino : mesa.paso.accion);
      // Spec 085: las partes por separado, para que la pantalla completa ponga juntas la mina y la mano
      const turnoAviso = `${turnoHtml()}
        <p class="mina-aviso" aria-live="polite">${mesa.aviso ? `<b>${negrita(mesa.aviso)}</b> ` : ''}${ayuda()}</p>${vamosHtml()}`;
      const quehace = c && turno && !descartandoDos ? `<p class="mina-quehace">${negrita(explica(c, mesa.casa))}</p>` : '';
      const manoBotones = mesa.fin ? resultadoHtml() : mesa.fase === 'decir' || mesa.fase === 'elegir' ? faseHtml() : `
          ${manoHtml(turno, marcada, usada)}
          <div class="mesa-acciones">
            ${derrumbando || muneco ? boton('cancelar', '✕', 'Cancelar', true) : `
            ${jugo ? boton('terminar', '✅', 'Terminar turno', turno, ' mesa-btn--principal')
              : boton('pasar', '🗑️', mesa.casa ? 'Pasar · descarta 1' : 'Pasar', turno && elegida !== null)}
            ${sinObjetivo(c) ? boton('jugarCarta', '▶', 'Jugar carta', turno && accionLibre, ' mesa-btn--principal') : boton('girar', '↻', 'Girar', turno && c?.tipo === 'camino')}
            ${quitables.length && accionLibre ? boton('dos', ICONO_HERRAMIENTA[quitables[0]] ?? '⛓️', 'Descarta 2 · quitar', turno && elegida !== null && tu().mano.length >= 2) : ''}
            ${mesa.casa && accionLibre ? boton('tres', '💥', 'Descarta 3 · derrumbar', turno && tu().mano.length >= 3 && !senalado(mesa, TU) && Object.values(mesa.mina.tablero).some(x => derrumbable(mesa, x))) : ''}
            ${mesa.casa && accionLibre ? boton('muneco', '🧍', senalado(mesa, TU) ? 'Pasar la figura · descarta 2' : 'Figura · descarta 3',
              turno && munecoQueMueve(mesa, TU) >= 0 && tu().mano.length >= cuantasFigura()) : ''}`}
          </div>`;
      const nuevaBtn = mesa.fin ? '' : '<button class="mesa-nueva" data-rival="nueva">🔄 Nueva partida</button>';
      const abajo = `${turnoAviso}${quehace}${manoBotones}${nuevaBtn}${registroHtml()}`;
      return { tablero, arriba, abajo, mina, compacto: compactoHtml(), juego: `${turnoAviso}${manoBotones}`, resto: `${arriba}${quehace}${nuevaBtn}${registroHtml()}` };
    },
    // Un toque dentro de la mesa: true si lo atendió
    click(boton) {
      const d = boton.dataset;
      if (d.modoMesa) { ajustes.modo = d.modoMesa; guardar(); nueva(); return true; }
      if (d.piezaMesa) {
        const r = cambiarPiezaMesa(ajustes.piezas, d.piezaMesa, !ajustes.piezas.includes(d.piezaMesa));
        ajustes.piezas = r.piezas; avisoPiezas = r.aviso; guardar(); nueva(); return true;
      }
      if (d.rival === 'base') { ajustes.piezas = []; avisoPiezas = ''; guardar(); nueva(); return true; }
      if (d.jugadores) { ajustes.jugadores = Number(d.jugadores); guardar(); nueva(); return true; }
      if (d.papel) { ajustes.papel = d.papel; guardar(); nueva(); return true; }
      if (d.rivales) { ajustes.rivales = d.rivales; guardar(); nueva(); return true; }   // spec 089
      if (d.rival === 'aprendiz') { ajustes.aprendiz = !ajustes.aprendiz; guardar(); return true; }
      if (d.rival === 'abiertas') { ajustes.abiertas = !ajustes.abiertas; guardar(); nueva(); return true; }   // spec 092
      if (d.rival === 'nueva') { nueva(); return true; }
      if (d.saboteadores !== undefined) { tocarSaboteadores(boton); return true; }
      if (d.rival === 'mazo') { abrirMazo({ base, jugadores: ajustes.jugadores, alCerrar: cambio => { if (cambio) nueva(); alCambiar(); } }); return true; }
      if (d.rival === 'ronda') { mesa = siguienteRonda(Math.random, mesa); limpiarMano(); programar(); correrReloj(); return true; }
      // Spec 087: decir tu color, mirar como capitán, decir adónde ir y elegir ganador
      if (d.decir) { mesa = decirColor(mesa, d.decir, Math.random); limpiarMano(); programar(); return true; }
      if (mesa.fase === 'mirar') { if (d.casilla && mesa.mina.metas[d.casilla]) { mesa = mirarComoCapitan(mesa, d.casilla); programar(); } return true; }
      if (d.vamos) { mesa = decirMeta(mesa, TU, d.vamos); return true; }
      if (d.ganador) { mesa = elegirGanador(mesa, d.ganador); limpiarMano(); programar(); return true; }
      if (mesa.fase) return true;
      if (!esTuTurno(mesa)) return d.mano !== undefined || d.casilla !== undefined || d.objetivo !== undefined;
      if (d.rival === 'cancelar') { limpiarMano(); return true; }
      if (d.mano !== undefined) {
        const i = Number(d.mano);
        if (muneco) {   // spec 099: elegir las cartas para descartar (3 para poner la figura, 2 para pasarla)
          muneco = muneco.includes(i) ? muneco.filter(x => x !== i) : muneco.length < cuantasFigura() ? [...muneco, i] : muneco;
          return true;
        }
        if (derrumbando) {   // spec 077: elegir 3 cartas para descartar y derrumbar
          derrumbando = derrumbando.includes(i) ? derrumbando.filter(x => x !== i) : derrumbando.length < 3 ? [...derrumbando, i] : derrumbando;
          return true;
        }
        if (descartandoDos && elegida !== null && i !== elegida) { tuJugada({ tipo: 'descartar2', i: elegida, j: i }); return true; }
        elegida = elegida === i ? null : i; girada = false; descartandoDos = false; mesa = { ...mesa, aviso: '' };
        return true;
      }
      if (d.rival === 'girar') { girada = !girada; return true; }
      if (d.rival === 'jugarCarta' && sinObjetivo(carta())) { tuJugada({ tipo: carta().tipo, i: elegida, semilla: Math.floor(Math.random() * 4294967296) }); return true; }
      if (d.rival === 'pasar') { if (elegida !== null) tuJugada({ tipo: 'pasar', i: elegida }); return true; }
      if (d.rival === 'dos' && elegida !== null) { descartandoDos = !descartandoDos; return true; }
      if (d.rival === 'muneco') { muneco = elegida !== null ? [elegida] : []; elegida = null; girada = false; descartandoDos = false; derrumbando = null; return true; }
      if (d.objetivo !== undefined && apuntando()) { tuJugada({ tipo: 'muneco', i: muneco[0], j: muneco[1], x: muneco[2], objetivo: Number(d.objetivo) }); return true; }
      if (d.rival === 'tres') { derrumbando = elegida !== null ? [elegida] : []; elegida = null; girada = false; descartandoDos = false; muneco = null; return true; }
      if (d.rival === 'terminar') { tuJugada({ tipo: 'terminar' }); return true; }
      if (d.casilla && derrumbando?.length === 3) { tuJugada({ tipo: 'descartar3', indices: derrumbando, k: d.casilla }); return true; }
      if (d.objetivo !== undefined && elegida !== null) {
        const c = carta();
        if (A_JUGADOR.includes(c.tipo)) tuJugada({ tipo: c.tipo, i: elegida, objetivo: Number(d.objetivo) });
        return true;
      }
      if (d.casilla && elegida !== null) {
        const tipo = tu().mano[elegida].tipo;
        if (tipo === 'camino') tuJugada({ tipo: 'camino', i: elegida, k: d.casilla, girada });
        else if (tipo === 'mapa' || tipo === 'derrumbe') tuJugada({ tipo, i: elegida, k: d.casilla });
        return true;
      }
      return false;
    },
    activar() { if (!mesa) nueva(); else { programar(); correrReloj(); } },
    detener
  };
}
