// Practica de Secret Hitler, La Comisión (spec 102): el visor de reglas la carga al abrir la pestaña "Practica".
// Las reglas viven en logica/comision.js, lo que se deduce en logica/deducir.js, los rivales en logica/rival.js y la
// pantalla de sospechas (spec 107) en logica/sospechas.js, tus marcas (spec 114) en logica/marcas.js;
// aquí solo se pinta y se toca. La partida se guarda en el celular para no perderla al cerrar.
import {
  nuevaPartida, pendientes, aplicar, vista, elegibles, objetivos, tamanoAhora, neinAhora,
  fascistas, mitad, TU, MIN_JUGADORES, MAX_JUGADORES, REPARTO, META, PODERES, PODER_DESDE, poderDe, HITLER_LEY, CASILLAS, DOS_NEIN, zonaHitler, leyQueSigue
} from './logica/comision.js';
import { jugarRivales } from './logica/rival.js';
import { deducir } from './logica/deducir.js';
import { puestos } from './logica/mesa.js';
import { sospechas, opiniones } from './logica/sospechas.js';
import { participacion, marcar, aciertos, MARCAS } from './logica/marcas.js';

const CLAVE = 'musa.secret-hitler.practica.v1';
const PAUSA = 900;       // ms entre jugada y jugada de los rivales
const PAUSA_LEY = 2400;  // después de abrir el sobre o contar los votos, para alcanzar a leerlo
const NOMBRES = ['Tú', 'Ana', 'Beto', 'Caro', 'Dani', 'Eva', 'Fede', 'Gabi', 'Hugo', 'Inés', 'Juli', 'Kike', 'Lola', 'Mateo'];
const COLOR = ['#f2c46b', '#7fb2ff', '#ff8a78', '#5fd08a', '#d59bff', '#f6a55a', '#5fd0d0', '#ff9ecb',
  '#c8e36b', '#a7a3ff', '#ffd36b', '#8fd6ff', '#e3a07a', '#b8f0c0'];
const ROL = { liberal: 'Liberal', fascista: 'Fascista', hitler: 'Hitler' };
const PODER = { investigar: 'Investigar', especial: 'Elección especial', ejecutar: 'Ejecución' };
const MARCA = { liberal: ['L', 'Liberal'], dudo: ['?', 'Dudo'], fascista: ['F', 'Fascista'] };   // spec 114
const MARCA_PODER = { investigar: '🔍 Investigar', especial: '🗳 Elige presidente', ejecutar: '💀 Ejecutar' };
// Bordes de las casillas medidos sobre img/comision-tablero.webp (1312 × 762 px), en % de su ancho y de su alto
const TABLERO = {
  x: [45, 289, 536, 781, 1026, 1270].map(v => +(v / 13.12).toFixed(2)),
  y: [45, 382, 720].map(v => +(v / 7.62).toFixed(2))
};
/* global Musa */
const leer = (c, d) => (typeof Musa !== 'undefined' ? Musa.leer(c, d) : d);
const guardar = (c, v) => { if (typeof Musa !== 'undefined') Musa.guardar(c, v); };

export function montar(contenedor, { base }) {
  if (!document.querySelector('link[data-practica-sh]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `${base}practica.css`; css.dataset.practicaSh = '';
    document.head.appendChild(css);
  }
  const guardado = leer(CLAVE, {}) || {};
  const ajustes = { jugadores: 12, rol: null, aprendiz: false, ...(guardado.ajustes || {}) };
  let e = guardado.partida && guardado.partida.fase !== 'fin' ? guardado.partida : null;
  let elegidos = [];         // tu comisión mientras la armas
  let verSospechas = false;  // la pantalla completa de sospechas (spec 107), solo en modo aprendiz
  let misMarcas = (e && guardado.marcas) || {};   // lo que tú crees de cada uno (spec 114), va con la partida
  let verMarcas = false;
  let leyesPintadas = e ? e.leyes.length : 0;
  let reloj = null;
  const parar = () => { clearTimeout(reloj); reloj = null; };
  const salvar = () => guardar(CLAVE, { ajustes, partida: e, marcas: misMarcas });

  const nom = j => NOMBRES[j];
  const quien = j => `<b class="sh-nombre" style="--color:${COLOR[j]}">${nom(j)}</b>`;
  const lista = js => { const t = js.map(quien); return t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t.at(-1)}` : t.join(''); };
  const v = (j, el, tu) => (j === TU ? tu : el);   // "propone" / "propones"
  const conTokens = t => String(t ?? '').replace(/@(\d+)/g, (_, j) => quien(Number(j)));
  const meToca = () => e && e.fase !== 'fin' && pendientes(e).includes(TU);
  const conozco = j => j === TU || (e.roles[TU] === 'fascista' && e.roles[j] !== 'liberal') || e.fase === 'fin';

  // ---------------------------------------------------------------- la mesa (rectangular, spec 116)
  function asiento(j, { x, y }) {
    const muerto = !e.vivos[j];
    const enCom = (e.fase === 'voto' || e.fase === 'sobre' || e.fase === 'comision') && (e.comision.includes(j) || elegidos.includes(j) || (e.fase === 'comision' && j === e.presidente));
    const ultimo = e.historial.at(-1);
    const verVoto = ultimo && ['sobre', 'poder', 'dicho', 'canciller', 'fin'].includes(e.fase) && ultimo.votos[j] !== null;
    const tocable = puedeTocar(j);
    const rol = conozco(j) ? e.roles[j] : null;
    const pista = ajustes.aprendiz && e.fase !== 'fin' && j !== TU && !conozco(j) && deduccion ? deduccion.malo[j] : null;
    const clases = ['sh-asiento', muerto && 'sh-asiento--muerto', enCom && 'sh-asiento--comision', tocable && 'sh-asiento--toca',
      pendientes(e).includes(j) && e.fase !== 'voto' && e.fase !== 'sobre' && 'sh-asiento--turno', j === TU && 'sh-asiento--tu'].filter(Boolean).join(' ');
    const marcas = [
      j === e.presidente && e.fase !== 'fin' ? '<i class="sh-placa sh-placa--p">Pres.</i>' : '',
      j === e.canciller && e.fase !== 'fin' && e.canciller !== null ? '<i class="sh-placa sh-placa--c">Canc.</i>' : ''
    ].join('');
    const etiqueta = `${nom(j)}${muerto ? ', ejecutado' : ''}${rol ? `, ${ROL[rol]}` : ''}${misMarcas[j] && j !== TU ? `, tu marca: ${MARCA[misMarcas[j]][1]}` : ''}`;
    const dentro = `
      <span class="sh-ficha" style="--color:${COLOR[j]}">${muerto ? '✝' : nom(j).slice(0, j === TU ? 2 : 1)}
        ${rol && rol !== 'liberal' ? `<i class="sh-rol sh-rol--${rol}">${rol === 'hitler' ? 'H' : 'F'}</i>` : rol === 'liberal' && e.fase === 'fin' ? '<i class="sh-rol sh-rol--liberal">L</i>' : ''}
        ${e.investigados.includes(j) ? '<i class="sh-lupa" title="Ya investigado">🔍</i>' : ''}
        ${misMarcas[j] && !rol && j !== TU ? `<i class="sh-marca sh-marca--${misMarcas[j]}" title="Tu marca: ${MARCA[misMarcas[j]][1]}">${MARCA[misMarcas[j]][0]}</i>` : ''}
      </span>
      ${j === TU ? '' : `<span class="sh-quien">${nom(j)}</span>`}
      ${marcas ? `<span class="sh-placas">${marcas}</span>` : ''}
      ${verVoto ? `<span class="sh-voto sh-voto--${ultimo.votos[j] ? 'ja' : 'nein'}">${ultimo.votos[j] ? 'ja!' : 'nein'}</span>` : ''}
      ${pista !== null ? `<span class="sh-pista" style="--p:${pista}">${Math.round(pista * 100)}%</span>` : ''}`;
    return tocable
      ? `<button class="${clases}" style="left:${x}%;top:${y}%" data-toca="${j}" aria-label="${etiqueta}">${dentro}</button>`
      : `<div class="${clases}" style="left:${x}%;top:${y}%" aria-label="${etiqueta}">${dentro}</div>`;
  }

  function puedeTocar(j) {
    if (!meToca()) return false;
    if (e.fase === 'canciller') return elegibles(e).includes(j);
    if (e.fase === 'comision') return e.vivos[j] && j !== e.canciller && j !== e.presidente;   // los dos van siempre (spec 113)
    if (e.fase === 'poder') return objetivos(e).includes(j);
    return false;
  }

  function mesa() {
    const orden = Array.from({ length: e.n }, (_, k) => k);
    const tracker = [0, 1, 2].map(k => `<i class="${k < e.rechazos ? 'lleno' : ''}"></i>`).join('');
    const { aspecto, lugares, paño } = puestos(e.n);
    return `<div class="sh-mesa" style="--aspecto:${aspecto};--pano-x:${paño.x}%;--pano-y:${paño.y}%">
      ${orden.map((j, i) => asiento(j, lugares[i])).join('')}
      <div class="sh-centro">
        ${e.fase === 'fin' ? `<p class="sh-centro-ley ${e.fin.ganador === 'liberal' ? 'sh-azul' : 'sh-rojo'}">Ganan los ${e.fin.ganador === 'liberal' ? 'liberales' : 'fascistas'}</p>` : `
        <p class="sh-centro-ley">Ley ${e.leyes.length + 1}</p>
        <p class="sh-centro-dato">Comisión de <b>${tamanoAhora(e)}</b> · <b>${neinAhora(e)}</b> × nein</p>
        <p class="sh-tracker" aria-label="Rechazos seguidos: ${e.rechazos} de 3">${tracker}</p>`}
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------- los tableros
  function ficha(ley, nueva) {
    return `<span class="sh-ley sh-ley--${ley.bando}${nueva ? ' sh-ley--nueva' : ''}">${ley.bando === 'liberal' ? 'Liberal' : 'Fascist'}${ley.porRechazos ? '<small>3 × rechazo</small>' : ley.nein !== null ? `<small>${ley.nein} × nein</small>` : ''}</span>`;
  }

  // El tablero de la comisión es la imagen de nano banana tal cual (spec 103); encima, una capa por casilla donde cae la ley
  function tableroComision() {
    const nuevas = e.leyes.length > leyesPintadas;
    const cas = Array.from({ length: CASILLAS }, (_, k) => {
      const ley = e.leyes[k];
      const fila = Math.floor(k / 5), col = k % 5;
      const [x0, x1] = [TABLERO.x[col], TABLERO.x[col + 1]], [y0, y1] = [TABLERO.y[fila], TABLERO.y[fila + 1]];
      const siguiente = k === e.leyes.length && e.fase !== 'fin';
      const hitler = k + 1 >= HITLER_LEY;    // spec 109: aquí Hitler canciller gana
      // Specs 111, 118 y 119: el poder del tablero completo (sea cual sea el color de la ley). Si depende de cuántos
      // juegan, lleva la marca "👥 > N" y se apaga en las mesas donde no vale
      const poder = PODERES[k + 1], desde = PODER_DESDE[k + 1];
      const vale = poderDe(k + 1, e.n) !== null;
      const marcas = [poder && `<span class="sh-marca-poder${vale ? '' : ' sh-marca-poder--no'}"${desde ? ` title="Solo con más de ${desde - 1} jugadores"` : ''}>${MARCA_PODER[poder]}${desde ? `<b class="sh-marca-mesa">👥 &gt; ${desde - 1}</b>` : ''}</span>`,
        DOS_NEIN.includes(k + 1) && '<span class="sh-marca-nein">2 nein</span>',   // spec 115
        hitler && '<span class="sh-marca-hitler">Hitler canciller gana</span>'].filter(Boolean).join('');
      return `<div class="sh-casilla${siguiente ? ' sh-casilla--sigue' : ''}${hitler ? ' sh-casilla--hitler' : ''}" style="left:${x0}%;top:${y0}%;width:${x1 - x0}%;height:${y1 - y0}%">
        ${ley ? ficha(ley, nuevas && k === e.leyes.length - 1) : marcas ? `<span class="sh-marcas">${marcas}</span>` : ''}</div>`;
    }).join('');
    // Con 6 y 6 puede hacer falta una 11.ª ley: se juega con la comisión de la 10.ª y va fuera del tablero (spec 106)
    const once = e.leyes[CASILLAS];
    const extra = e.leyes.length >= CASILLAS && (once || e.fase !== 'fin')
      ? `<div class="sh-once${once ? '' : ' sh-once--sigue'}"><span>Law 11 · fuera del tablero, decide la partida · sin poder · Hitler canciller gana</span>${once ? ficha(once, nuevas) : ''}</div>` : '';
    return `<figure class="sh-tablero" aria-label="Tablero de la comisión: ${Math.min(e.leyes.length, CASILLAS)} de ${CASILLAS} leyes">${cas}</figure>${extra}`;
  }

  function tablerosCaja() {
    const lib = e.leyes.filter(l => l.bando === 'liberal');
    const fas = e.leyes.filter(l => l.bando === 'fascista');
    const fila = (cuantas, leyes, b, poder) => Array.from({ length: cuantas }, (_, k) =>
      `<span class="sh-hueco sh-hueco--${b}">${leyes[k] ? `<span class="sh-mini sh-mini--${b}"></span>` : poder(k)}</span>`).join('');
    const pod = k => (k === META.fascista - 1 ? '<small>gana</small>' : '');   // los poderes van en el tablero de la comisión (spec 111)
    return `<div class="sh-caja">
      <p><b class="sh-azul">Liberal</b> ${lib.length}/${META.liberal}</p>
      <div class="sh-fila">${fila(META.liberal, lib, 'liberal', k => (k === META.liberal - 1 ? '<small>gana</small>' : ''))}</div>
      <p><b class="sh-rojo">Fascista</b> ${fas.length}/${META.fascista} <span>los poderes van en el tablero de la comisión</span></p>
      <div class="sh-fila">${fila(META.fascista, fas, 'fascista', pod)}</div>
    </div>`;
  }

  // ---------------------------------------------------------------- qué hacer ahora
  function aviso() {
    if (e.fase === 'fin') return final();
    if (!meToca()) {
      const p = pendientes(e);
      if (e.fase === 'voto') return 'Los demás están votando…';
      if (e.fase === 'sobre') return `La comisión pone sus cartas en el sobre (${e.comision.length - p.length}/${e.comision.length})…`;
      const textos = {
        canciller: `${quien(e.presidente)} es presidente y elige canciller…`,
        comision: `${quien(e.canciller)} arma la comisión de ${tamanoAhora(e)}…`,
        poder: `${quien(e.presidente)} usa su poder: <b>${PODER[e.poder]}</b>…`,
        dicho: `${quien(e.investigacion?.quien)} va a decir qué vio…`
      };
      return textos[e.fase] || '…';
    }
    switch (e.fase) {
      case 'canciller': return `Eres <b>presidente</b>. Toca a tu <b>canciller</b>${e.ultimos.presidente !== null ? ' (el último presidente y el último canciller no pueden)' : ''}.`;
      case 'comision': return `Eres <b>canciller</b>: vas siempre, y también el presidente (${quien(e.presidente)}). Toca a ${tamanoAhora(e) - 2} más para la comisión (<b>${elegidos.length + 2}/${tamanoAhora(e)}</b>).`;
      case 'voto': return `${e.canciller === TU ? 'Propones' : `${quien(e.canciller)} propone`} la comisión de ${lista(e.comision)}. ¿La apruebas?${zonaHitler(e) ? ` <em>Ojo: se vota la ley ${leyQueSigue(e)}; si el canciller es Hitler, ganan los fascistas.</em>` : ''}`;
      case 'sobre': return `Estás en la comisión. Pon tu carta en el sobre: hacen falta <b>${neinAhora(e)} nein</b> para una ley fascista.${e.roles[TU] === 'liberal' ? ' Eres liberal: <b>solo puedes poner ja!</b>' : ''}`;
      case 'poder': return { investigar: 'Poder: <b>investiga</b> a alguien (toca a quién). Verás su afiliación.', especial: 'Poder: <b>elección especial</b>. Toca a quien será el próximo presidente.', ejecutar: 'Poder: <b>ejecuta</b> a alguien (toca a quién). Si es Hitler, ganan los liberales.' }[e.poder];
      case 'dicho': { const { a } = e.investigacion; const vio = e.sabe[TU][a]; return `${quien(a)} es <b class="${vio === 'liberal' ? 'sh-azul' : 'sh-rojo'}">${vio}</b>. ¿Qué le dices a la mesa? (puedes mentir)`; }
    }
    return '';
  }

  function botones() {
    if (e.fase === 'fin') return '<button class="boton" data-accion="otra">Otra partida</button><button class="boton boton--texto" data-accion="mesa">Cambiar mesa</button>';
    if (!meToca()) return '';
    switch (e.fase) {
      case 'comision': {
        const listo = elegidos.length + 2 === tamanoAhora(e);
        return `<button class="boton" data-accion="proponer"${listo ? '' : ' disabled'}>Proponer la comisión</button>${elegidos.length ? '<button class="boton boton--texto" data-accion="limpiar">Borrar</button>' : ''}`;
      }
      case 'voto': return '<button class="sh-carta sh-carta--ja" data-voto="ja">ja!</button><button class="sh-carta sh-carta--nein" data-voto="nein">nein</button>';
      case 'sobre': return `<button class="sh-carta sh-carta--ja" data-sobre="ja">ja!</button>${e.roles[TU] === 'liberal' ? '' : '<button class="sh-carta sh-carta--nein" data-sobre="nein">nein</button>'}`;
      case 'dicho': return '<button class="boton sh-dice--liberal" data-dice="liberal">Digo: liberal</button><button class="boton sh-dice--fascista" data-dice="fascista">Digo: fascista</button>';
    }
    return '';
  }

  // El sobre recién abierto: las cartas revueltas (el orden no dice nada)
  function sobreAbierto() {
    const h = e.historial.at(-1);
    if (!h || h.nein === null || !['poder', 'dicho', 'canciller', 'comision', 'fin'].includes(e.fase)) return '';
    const cartas = [...Array(h.comision.length - h.nein).fill('ja'), ...Array(h.nein).fill('nein')];
    const orden = cartas.map((c, k) => ({ c, k: (k * 7 + e.leyes.length * 3) % 11 })).sort((a, b) => a.k - b.k).map(x => x.c);
    return `<div class="sh-sobre"><span>El sobre:</span>${orden.map(c => `<i class="sh-c sh-c--${c}">${c === 'ja' ? 'ja!' : 'nein'}</i>`).join('')}
      <b class="${h.ley === 'liberal' ? 'sh-azul' : 'sh-rojo'}">→ ley ${h.ley}</b></div>`;
  }

  function final() {
    const { ganador, motivo } = e.fin;
    const porque = {
      leyes: ganador === 'liberal' ? `${META.liberal} leyes liberales` : `${META.fascista} leyes fascistas`,
      hitler: `Hitler (${quien(e.roles.indexOf('hitler'))}) quedó de canciller con la ley ${e.leyes.length + 1} en juego`,
      ejecutado: `ejecutaron a Hitler (${quien(e.roles.indexOf('hitler'))})`
    }[motivo];
    const gane = (ganador === 'liberal') === (e.roles[TU] === 'liberal');
    return `${gane ? '🏆 <b>¡Ganaste!</b>' : '<b>Perdiste.</b>'} Ganan los <b class="${ganador === 'liberal' ? 'sh-azul' : 'sh-rojo'}">${ganador === 'liberal' ? 'liberales' : 'fascistas'}</b>: ${porque}.`;
  }

  function resumen() {
    if (e.fase !== 'fin') return '';
    const filas = e.secretos.map((s, k) => {
      const h = e.historial[s.ronda];
      const nein = Object.entries(s.cartas).filter(([, c]) => c === 'nein').map(([j]) => Number(j));
      return `<tr><td>${k + 1}</td><td>${h.comision.map(j => `<span class="sh-r sh-r--${e.roles[j]}">${nom(j)}</span>`).join(' ')}</td>
        <td>${nein.length ? nein.map(quien).join(', ') : '—'}</td><td class="${h.ley === 'liberal' ? 'sh-azul' : 'sh-rojo'}">${h.ley}</td></tr>`;
    }).join('');
    const roles = ['fascista', 'hitler'].map(r => e.roles.flatMap((x, j) => (x === r ? [j] : [])));
    return `<div class="sh-resumen">
      <p>Fascistas: ${lista(roles[0])}. Hitler: ${lista(roles[1])}.</p>
      <table><thead><tr><th>#</th><th>Comisión (rojo: fascista)</th><th>Pusieron nein</th><th>Ley</th></tr></thead><tbody>${filas}</tbody></table>
    </div>`;
  }

  // ---------------------------------------------------------------- lo que pasó: una tarjeta por ronda
  // Agrupa los eventos en rondas: cada 'inicio' o 'presidente' abre una nueva
  function rondas() {
    const lista = [];
    let r = null;
    e.eventos.forEach(ev => {
      if (ev.tipo === 'inicio' || ev.tipo === 'presidente') {
        r = { presidente: ev.presidente, canciller: null, comision: [], votos: null, ley: null, caos: false, poderes: [], razones: [], fin: null };
        lista.push(r);
        return;
      }
      if (!r) return;
      if (ev.por && (ev.presidente ?? ev.canciller ?? ev.quien ?? ev.jugador) !== TU)
        r.razones.push({ jugador: ev.presidente ?? ev.canciller ?? ev.quien ?? ev.jugador, por: ev.por, secreto: ev.secreto });
      switch (ev.tipo) {
        case 'canciller': r.canciller = ev.canciller; break;
        case 'comision': r.comision = ev.comision; break;
        case 'votos': r.votos = ev; break;
        case 'caos': r.caos = true; break;
        case 'ley': r.ley = ev; break;
        case 'investiga': r.poderes.push(`${quien(ev.quien)} ${v(ev.quien, 'investiga', 'investigas')} a ${quien(ev.a)}`); break;
        case 'dice': r.poderes.push(`${quien(ev.quien)} ${v(ev.quien, 'dice', 'dices')} que ${quien(ev.a)} es <b>${ev.dice}</b>`); break;
        case 'especial': r.poderes.push(`${quien(ev.quien)} ${v(ev.quien, 'elige', 'eliges')} a ${quien(ev.a)} como próximo presidente`); break;
        case 'ejecuta': r.poderes.push(`${quien(ev.quien)} ${v(ev.quien, 'ejecuta', 'ejecutas')} a ${quien(ev.a)}${ev.hitler ? ': <b>¡era Hitler!</b>' : ''}`); break;
        case 'fin': r.fin = ev; break;
      }
    });
    return lista;
  }

  function resultado(r) {
    if (r.fin?.motivo === 'hitler' && r.votos?.aprobada) return { clase: 'hitler', texto: '<b>¡Hitler canciller!</b> Ganan los fascistas' };
    if (r.ley) return {
      clase: r.ley.bando,
      texto: `<b>Ley ${r.ley.bando}</b>${r.caos ? ' · 3.er rechazo seguido, sin poder' : r.ley.porRechazos ? '' : ` · ${r.ley.nein} × nein`}`
    };
    if (r.votos && !r.votos.aprobada) return { clase: 'rechazada', texto: 'Sin ley' };
    if (r.votos) return { clase: 'espera', texto: 'Abriendo el sobre…' };
    return { clase: 'espera', texto: r.comision.length ? 'Votando…' : r.canciller !== null ? 'Armando la comisión…' : 'Eligiendo canciller…' };
  }

  function tarjeta(r, numero) {
    const res = resultado(r);
    const voto = r.votos ? `<span class="sh-t-voto sh-t-voto--${r.votos.aprobada ? 'si' : 'no'}">${r.votos.aprobada ? '✓ Aprobada' : '✗ Rechazada'} <small>${r.votos.si} ja! · ${r.votos.no} nein</small></span>` : '';
    const fin = e.fase === 'fin' && ajustes.aprendiz && r.razones.length
      ? `<details class="sh-t-por"><summary>🎓 Por qué</summary><ul>${r.razones.map(x =>
        `<li>${quien(x.jugador)}${x.secreto ? ' (sobre)' : ''}: ${conTokens(x.por)}</li>`).join('')}</ul></details>` : '';
    return `<li class="sh-t sh-t--${res.clase}">
      <div class="sh-t-cabeza"><span class="sh-t-num">Ronda ${numero}</span>${voto}</div>
      <div class="sh-t-gob">
        <div><span class="sh-t-etq">🎩 Presidente</span>${quien(r.presidente)}</div>
        <div><span class="sh-t-etq">⚖ Canciller</span>${r.canciller !== null ? quien(r.canciller) : '—'}</div>
      </div>
      ${r.comision.length ? `<div class="sh-t-com"><span class="sh-t-etq">Comisión</span><span class="sh-t-chips">${r.comision.map(quien).join('')}</span></div>` : ''}
      <div class="sh-t-res">${res.texto}</div>
      ${r.poderes.map(p => `<p class="sh-t-poder">⚡ ${p}</p>`).join('')}
      ${fin}
    </li>`;
  }

  function registro() {
    const lista = rondas();
    return `<ol class="sh-registro" aria-label="Lo que pasó">${lista.map((r, k) => tarjeta(r, k + 1)).reverse().join('')}</ol>`;
  }

  // ---------------------------------------------------------------- sospechas (spec 107): pantalla completa
  function pantallaSospechas() {
    const fin = e.fase === 'fin';
    const s = sospechas(vista(e, TU), { tuTurno: meToca() });
    const barra = (p, clase) => `<span class="sh-s-barra sh-s-barra--${clase}"><i style="width:${Math.round(p * 100)}%"></i></span><b>${Math.round(p * 100)}%</b>`;
    const filas = s.ranking.map(x => {
      const real = fin ? `<span class="sh-s-sabe sh-s-sabe--${e.roles[x.j]}">${ROL[e.roles[x.j]]}</span>` : '';
      const sabe = !fin && x.sabes ? `<span class="sh-s-sabe">${x.sabes === 'tú' ? 'tú' : x.sabes in ROL ? ROL[x.sabes] : x.sabes}</span>` : '';
      return `<li class="sh-s-fila${x.vivo ? '' : ' sh-s-fila--muerto'}${x.j === TU ? ' sh-s-fila--tu' : ''}">
        <div class="sh-s-nombre">${quien(x.j)}${x.vivo ? '' : ' <small>ejecutado</small>'}${sabe}${real}</div>
        ${x.j === TU ? '' : `<div class="sh-s-barras"><span>Fascista</span>${barra(x.malo, 'f')}<span>Hitler</span>${barra(x.hitler, 'h')}</div>`}
        ${x.razones.length ? `<ul class="sh-s-por">${x.razones.map(r => `<li>${conTokens(r)}</li>`).join('')}</ul>` : x.j === TU ? '' : '<p class="sh-s-nada">No ha estado en comisiones ni lo han investigado: el % sale de cómo ha votado.</p>'}
      </li>`;
    }).join('');
    const rec = fin ? '' : s.recomendacion
      ? `<div class="sh-s-rec"><p class="sh-t-etq">${s.recomendacion.comoLiberal ? 'Lo que haría un liberal en tu lugar (para no delatarte)' : 'Ahora te toca: esto haría un liberal de la máquina'}</p>
          <p class="sh-s-rec-texto">${conTokens(s.recomendacion.texto)}</p><p class="sh-s-rec-por">${conTokens(s.recomendacion.por)}</p></div>`
      : `<div class="sh-s-rec sh-s-rec--espera"><p>${meToca() ? 'Aquí no hay nada que recomendar: decide tú.' : 'Cuando te toque, aquí verás qué haría la mesa.'}</p></div>`;
    const hitler = !fin && s.peligroHitler ? `<p class="sh-s-ojo">⚠ Se vota la ley ${leyQueSigue(e)}: si aprueban a <b>Hitler de canciller</b>, ganan los fascistas. Mira la barra de Hitler.</p>` : '';
    const op = fin ? `<h3 class="sh-s-titulo">Lo que pensaba cada rival</h3><ul class="sh-s-op">${opiniones(e).map(o =>
      `<li>${quien(o.j)} <span class="sh-s-sabe sh-s-sabe--${o.rol}">${ROL[o.rol]}</span> ${o.sabia ? 'sabía quiénes eran los suyos'
        : `sospechaba de ${o.top.map(t => `${quien(t.k)} ${Math.round(t.p * 100)}%`).join(', ')}`}</li>`).join('')}</ul>` : '';
    return `<div class="sh-sos" role="dialog" aria-modal="true" aria-label="Sospechas">
      <div class="sh-sos-cabeza"><h2>🔎 Sospechas</h2><button class="sh-salir" data-accion="cerrar-sospechas" aria-label="Volver a la partida">✕</button></div>
      <p class="sh-nota">${s.deLaMesa ? 'Eres fascista: el % es <b>cómo ve la mesa</b> a cada uno, solo con lo público.' : 'Con lo público y lo que sabes tú. Nadie de la máquina te pasa sus secretos.'}</p>
      ${rec}${hitler}
      <h3 class="sh-s-titulo">${fin ? 'Cómo se veía cada uno' : 'Del más sospechoso al menos'}</h3>
      <ol class="sh-s-lista">${filas}</ol>
      ${op}
    </div>`;
  }

  // ---------------------------------------------------------------- tus marcas (spec 114): pantalla completa
  function pantallaMarcas() {
    const fin = e.fase === 'fin';
    const p = participacion(e.historial, e.n);
    const filas = Array.from({ length: e.n }, (_, j) => j).filter(j => j !== TU).map(j => {
      const c = p[j], m = misMarcas[j];
      const real = fin ? `<span class="sh-s-sabe sh-s-sabe--${e.roles[j]}">${ROL[e.roles[j]]}</span>` : '';
      const ojo = fin && (m === 'liberal' || m === 'fascista')
        ? ((m === 'liberal') === (e.roles[j] === 'liberal') ? '<b class="sh-m-ok">✓</b>' : '<b class="sh-m-mal">✗</b>') : '';
      const sabe = !fin && conozco(j) ? `<span class="sh-s-sabe sh-s-sabe--${e.roles[j]}">${ROL[e.roles[j]]}</span>` : '';
      return `<li class="sh-s-fila sh-m-fila${e.vivos[j] ? '' : ' sh-s-fila--muerto'}">
        <div class="sh-s-nombre">${quien(j)}${e.vivos[j] ? '' : ' <small>ejecutado</small>'}${sabe}${real}${ojo}</div>
        <div class="sh-m-botones" role="group" aria-label="Tu marca para ${nom(j)}">${MARCAS.map(k =>
          `<button class="sh-m-boton sh-m-boton--${k}${m === k ? ' activo' : ''}" data-marca="${k}" data-quien="${j}" aria-pressed="${m === k}">${MARCA[k][1]}</button>`).join('')}</div>
        <p class="sh-m-cuenta" aria-label="Presidente ${c.presidente}, canciller ${c.canciller}, en ${c.comisiones} comisiones aprobadas, ${c.fascistas} con ley fascista">
          <span title="Veces de presidente">🎩 ${c.presidente}</span><span title="Veces de canciller">⚖ ${c.canciller}</span>
          <span title="En comisiones aprobadas">👥 ${c.comisiones}</span><span title="De esas, con ley fascista">🟥 ${c.fascistas}</span></p>
      </li>`;
    }).join('');
    const r = fin ? aciertos(misMarcas, e.roles, TU) : null;
    const total = r ? `<p class="sh-m-total">Acertaste <b>${r.bien} de ${r.bien + r.mal}</b>${r.sinMarca ? ` (${r.sinMarca} sin marcar o en duda)` : ''}.</p>` : '';
    return `<div class="sh-sos" role="dialog" aria-modal="true" aria-label="Tus marcas">
      <div class="sh-sos-cabeza"><h2>🏷 Tus marcas</h2><button class="sh-salir" data-accion="cerrar-marcas" aria-label="Volver a la partida">✕</button></div>
      <p class="sh-nota">${fin ? 'Tu marca al lado del rol real (Hitler cuenta como fascista).' : 'Lo que tú crees de cada uno: solo lo ves tú. Toca la misma marca otra vez para quitarla.'}</p>
      ${total}
      <p class="sh-m-leyenda">🎩 presidente · ⚖ canciller · 👥 en comisiones aprobadas · 🟥 de esas, con ley fascista</p>
      <ol class="sh-s-lista">${filas}</ol>
    </div>`;
  }

  // ---------------------------------------------------------------- pantallas
  let deduccion = null;
  function pintar() {
    // La partida se repinta con cada jugada de los rivales: la pantalla de sospechas no pierde por dónde ibas
    const arriba = contenedor.querySelector('.sh-sos')?.scrollTop || 0;
    deduccion = ajustes.aprendiz && e.fase !== 'fin'
      ? deducir(vista(e, TU), { publico: e.roles[TU] === 'fascista' }) : null;
    const tuRol = e.roles[TU];
    const suyos = tuRol === 'fascista' ? e.roles.flatMap((r, j) => (r !== 'liberal' && j !== TU ? [j] : [])) : [];
    // Spec 110: el equipo completo contándote a ti, para que no parezca "4 contra 8"
    const equipo = js => {
      const t = ['<b>tú</b>', ...js.filter(j => e.roles[j] === 'fascista').map(quien), ...js.filter(j => e.roles[j] === 'hitler').map(j => `Hitler: ${quien(j)}`)];
      return `Equipo fascista (<b>${js.length + 1}</b>): ${t.slice(0, -1).join(', ')} y ${t.at(-1)}.`;
    };
    contenedor.innerHTML = `
      <section class="regla sh${grande ? ' sh--grande' : ''}${e.fase === 'fin' ? ` sh--fin sh--gana-${e.fin.ganador}` : ''}">
        <div class="sh-arriba">
          <span class="sh-mirol sh-mirol--${tuRol}">${ROL[tuRol]}</span>
          <span class="sh-mirol-texto">${tuRol === 'fascista' ? equipo(suyos) : tuRol === 'hitler' ? 'No sabes quiénes son los tuyos.' : 'No sabes quién es quién.'}</span>
          <button class="sh-sospechas-boton" data-accion="marcas">🏷 Marcas</button>
          ${ajustes.aprendiz ? '<button class="sh-sospechas-boton" data-accion="sospechas">🔎 Sospechas</button>' : ''}
          <button class="sh-salir" data-accion="grande" aria-label="${grande ? 'Salir de pantalla completa' : 'Pantalla completa'}">${grande ? '⤡' : '⛶'}</button>
          ${e.fase !== 'fin' ? '<button class="sh-salir" data-accion="mesa" aria-label="Dejar la partida">✕</button>' : ''}
        </div>
        <div class="sh-col sh-col--mesa">
          ${mesa()}
          ${ajustes.aprendiz && deduccion ? `<p class="sh-nota">🎓 El % es ${tuRol === 'fascista' ? 'cuánto sospecha de cada uno la mesa' : 'la probabilidad de que sea fascista (o Hitler) con lo que sabes'}.</p>` : ''}
          <div class="sh-accion">
            <p class="sh-aviso" aria-live="polite">${aviso()}</p>
            ${sobreAbierto()}
            <div class="sh-botones">${botones()}</div>
          </div>
        </div>
        <div class="sh-col sh-col--tableros">
          ${resumen()}
          ${tableroComision()}
          ${tablerosCaja()}
          ${registro()}
        </div>
        ${verSospechas && ajustes.aprendiz ? pantallaSospechas() : ''}
        ${verMarcas ? pantallaMarcas() : ''}
      </section>`;
    if ((verSospechas || verMarcas) && arriba) { const o = contenedor.querySelector('.sh-sos'); if (o) o.scrollTop = arriba; }
    leyesPintadas = e.leyes.length;
  }

  function pintarInicio() {
    const filas = Object.entries(REPARTO).map(([n, [l, f]]) => `<tr${Number(n) === ajustes.jugadores ? ' class="sh-activa"' : ''}><td>${n}</td><td>${l}</td><td>${f}</td><td>1</td><td>${f + 1}</td><td>${mitad(n)}</td></tr>`).join('');
    contenedor.innerHTML = `
      <section class="regla sh sh-inicio">
        <p>Juega <b>La Comisión</b> (la variante de papel para 10 a 14) contra rivales de la máquina que <b>no hacen trampa</b>:
          cada uno sabe solo lo que sabría en la mesa. Las reglas son las de la guía; cada ley se coloca en su casilla del tablero.</p>
        <p class="sh-etiqueta">¿Cuántos juegan? (contándote a ti)</p>
        <div class="chips sh-chips">${Array.from({ length: MAX_JUGADORES - MIN_JUGADORES + 1 }, (_, k) => k + MIN_JUGADORES).map(n =>
          `<button class="chip${n === ajustes.jugadores ? ' chip--activo' : ''}" data-jugadores="${n}">${n}</button>`).join('')}</div>
        <table class="sh-reparto"><thead><tr><th>Jugadores</th><th>Liberales</th><th>Fascistas</th><th>Hitler</th><th>Equipo fascista</th><th>Mitad</th></tr></thead><tbody>${filas}</tbody></table>
        <p class="sh-etiqueta">Tu rol</p>
        <div class="chips sh-chips">${[[null, '🎲 Al azar'], ['liberal', 'Liberal'], ['fascista', 'Fascista'], ['hitler', 'Hitler']].map(([r, t]) =>
          `<button class="chip${ajustes.rol === r ? ' chip--activo' : ''}" data-rol="${r ?? ''}">${t}</button>`).join('')}</div>
        <div class="chips sh-chips">
          <button class="chip${ajustes.aprendiz ? ' chip--activo' : ''}" data-ajuste="aprendiz" aria-pressed="${ajustes.aprendiz}">${ajustes.aprendiz ? '✓ ' : ''}🎓 Modo aprendiz</button>
        </div>
        <p class="sh-ayuda">🎓 <b>Aprendiz:</b> ves lo que se puede deducir de cada jugador y, al terminar, por qué hizo cada rival lo que hizo (antes delataría su rol).</p>
        <button class="boton" data-accion="empezar">Repartir los sobres</button>
      </section>`;
  }

  // ---------------------------------------------------------------- pantalla completa (spec 112, como Saboteur 071)
  // La del navegador si se puede; si no (iPhone, visores), una vista fija que cubre la página.
  let grande = false, cubre = false;
  const enPantalla = () => document.fullscreenElement || document.webkitFullscreenElement;
  const usarCubierta = () => {
    cubre = true; contenedor.classList.add('sh-cubre'); document.body.classList.add('sh-sin-scroll');
    history.pushState({ shGrande: true }, ''); pintar();
  };
  function entrar() {
    grande = true;
    const pedir = contenedor.requestFullscreen ?? contenedor.webkitRequestFullscreen;
    if (pedir && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled)) {
      try { Promise.resolve(pedir.call(contenedor)).catch(() => {}); } catch { /* sin permiso */ }
      setTimeout(() => { if (grande && !cubre && !enPantalla()) usarCubierta(); }, 400);
    } else usarCubierta();
    pintar();
  }
  function salir(desdeHistorial = false) {
    if (!grande) return;
    grande = false;
    if (enPantalla()) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document)?.catch?.(() => {});
    if (cubre) {
      cubre = false; contenedor.classList.remove('sh-cubre'); document.body.classList.remove('sh-sin-scroll');
      if (!desdeHistorial && history.state?.shGrande) history.back();
    }
  }
  const alCambiarPantalla = () => { if (grande && !cubre && !enPantalla()) { salir(); if (e) pintar(); } };
  const alVolver = () => { if (cubre) { salir(true); if (e) pintar(); } };
  const alTecla = ev => {
    if (ev.key !== 'Escape' || !cubre) return;
    if (verSospechas || verMarcas) { verSospechas = verMarcas = false; pintar(); return; }   // Esc cierra primero sospechas o marcas
    salir(); if (e) pintar();
  };
  document.addEventListener('fullscreenchange', alCambiarPantalla);
  document.addEventListener('webkitfullscreenchange', alCambiarPantalla);
  window.addEventListener('popstate', alVolver);
  document.addEventListener('keydown', alTecla);

  // Después de cada cambio: guarda, pinta y, si les toca a los rivales, juegan tras una pausa
  function seguir() {
    parar();
    salvar();
    pintar();
    if (e.fase === 'fin' || meToca()) return;
    const recienLey = e.eventos.slice(-3).some(x => x.tipo === 'ley' || x.tipo === 'votos');
    reloj = setTimeout(() => { e = jugarRivales(e, Math.random); seguir(); }, recienLey ? PAUSA_LEY : PAUSA);
  }

  function hacer(accion) {
    try { e = aplicar(e, TU, accion); } catch (err) { console.warn(err.message); }
    elegidos = [];
    seguir();
  }

  function empezar() {
    e = nuevaPartida(Math.random, ajustes.jugadores, { miRol: ajustes.rol });
    leyesPintadas = 0; elegidos = []; misMarcas = {};
    seguir();
  }

  contenedor.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.jugadores) { ajustes.jugadores = Number(b.dataset.jugadores); salvar(); pintarInicio(); return; }
    if (b.dataset.rol !== undefined) { ajustes.rol = b.dataset.rol || null; salvar(); pintarInicio(); return; }
    if (b.dataset.ajuste) { ajustes[b.dataset.ajuste] = !ajustes[b.dataset.ajuste]; salvar(); e ? pintar() : pintarInicio(); return; }
    const a = b.dataset.accion;
    if (a === 'empezar' || a === 'otra') { verSospechas = verMarcas = false; return empezar(); }
    if (a === 'grande') { if (grande) { salir(); pintar(); } else entrar(); return; }
    if (a === 'sospechas' || a === 'cerrar-sospechas') { verSospechas = a === 'sospechas'; verMarcas = false; pintar(); return; }
    if (a === 'marcas' || a === 'cerrar-marcas') { verMarcas = a === 'marcas'; verSospechas = false; pintar(); return; }
    if (b.dataset.marca) { misMarcas = marcar(misMarcas, Number(b.dataset.quien), b.dataset.marca); salvar(); pintar(); return; }
    if (a === 'mesa') {
      if (e && e.fase !== 'fin' && !confirm('¿Dejar esta partida?')) return;
      parar(); e = null; misMarcas = {}; verSospechas = verMarcas = false; salir(); salvar(); pintarInicio(); return;
    }
    if (!meToca()) return;
    if (b.dataset.toca !== undefined) {
      const j = Number(b.dataset.toca);
      if (e.fase === 'canciller') return hacer({ accion: 'canciller', canciller: j });
      if (e.fase === 'poder') return hacer({ accion: 'poder', a: j });
      if (e.fase === 'comision') {
        if (elegidos.includes(j)) elegidos = elegidos.filter(x => x !== j);
        else if (elegidos.length + 2 < tamanoAhora(e)) elegidos = [...elegidos, j];
        pintar(); return;
      }
    }
    if (a === 'limpiar') { elegidos = []; pintar(); return; }
    if (a === 'proponer') return hacer({ accion: 'comision', comision: [e.canciller, e.presidente, ...elegidos] });
    if (b.dataset.voto) return hacer({ accion: 'votar', ja: b.dataset.voto === 'ja' });
    if (b.dataset.sobre) return hacer({ accion: 'carta', carta: b.dataset.sobre });
    if (b.dataset.dice) return hacer({ accion: 'decir', dice: b.dataset.dice });
  };

  if (e) seguir(); else pintarInicio();
  return () => {
    parar(); salir(); contenedor.onclick = null;
    document.removeEventListener('fullscreenchange', alCambiarPantalla);
    document.removeEventListener('webkitfullscreenchange', alCambiarPantalla);
    window.removeEventListener('popstate', alVolver);
    document.removeEventListener('keydown', alTecla);
  };
}
