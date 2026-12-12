// Practica de Cabo (specs 074 y 075): el visor de reglas la carga al abrir la pestaña "Practica".
// Una partida contra rivales de la máquina: armar la mesa, la mano (robar, cambiar, poderes, ¡Cabo!) y el marcador.
// Las reglas viven en logica/mano.js y cómo piensan los rivales en logica/rival.js; aquí solo se pinta y se toca.
import {
  nuevaPartida, otraMano, listo, cantarCabo, robar, cambiar, descartar, usarPoder, dejarPoder, objetivos, poderDe,
  sabe, ganadores, nombreLugar, TU, ABAJO, MIN_JUGADORES, MAX_JUGADORES, mirarParaCambiar, puedePegar, pegar
} from './logica/mano.js';
import { jugarRival, pegarRivales } from './logica/rival.js';

const PAUSA = 1300;   // ms entre jugada y jugada de los rivales
const VENTANA = 2600; // ms para pegar después de un descarte (spec 075), y para ver la carta que un rival mostró
const COLOR = ['#f2c46b', '#5fd08a', '#7fb2ff', '#ff8a78'];
const ICONO = { propia: '👀', ajena: '🕵️', cambio: '🔄' };
const NOMBRE_PODER = { propia: 'Peek', ajena: 'Spy', cambio: 'Swap' };   // como vienen escritos en las cartas
const QUE_HACE = {
  propia: 'toca una de <b>tus</b> cartas para mirarla',
  ajena: 'toca una carta de <b>otro</b> jugador: se la muestras a <b>todos</b> 🏠',
  cambio: 'toca una carta de <b>otro</b> jugador para mirarla; después decides si la cambias por una tuya 🏠'
};

export function montar(contenedor, { base, reglas }) {
  if (!document.querySelector('link[data-practica-cabo]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `${base}practica.css`; css.dataset.practicaCabo = '';
    document.head.appendChild(css);
  }
  const numeros = reglas.numeros;
  const ajustes = { jugadores: 3, aprendiz: false, memoria: false };
  let e = null;            // la partida (logica/mano.js)
  let elegidos = [];       // tus lugares marcados para cambiar
  let pegando = false;     // tocaste "📌 Pegar": falta tocar tu carta
  let mostrar = null;      // la carta que acabas de mirar con un poder (hasta tocar Seguir)
  let reloj = null;
  const parar = () => { clearTimeout(reloj); reloj = null; };

  const nombre = j => `<b style="color:${COLOR[j]}">${e.nombres[j]}</b>`;
  // Tu jugada: es tu turno, no hay carta a la vista y no está abierto el momento de pegar
  const mio = () => e.turno === TU && e.fase !== 'fin' && !e.mirando && !mostrar && e.pegable === null;
  const mirada = () => (e.fase === 'poder' && e.poder?.mirada) || null;

  // Una carta: cara (con su número y, si tiene, el poder) o reverso (con la marca de memoria si la ayuda está puesta)
  function carta(v, { tapada, marca, clase = '' } = {}) {
    if (tapada) return `<span class="cb-c cb-c--tapada ${clase}">${marca !== undefined ? `<i class="cb-marca">${marca}</i>` : ''}</span>`;
    const p = poderDe(numeros, v);
    const tono = v === 0 ? ' cb-c--cero' : v === 13 ? ' cb-c--trece' : p ? ` cb-c--${p}` : '';
    return `<span class="cb-c${tono} ${clase}"><b>${v}</b>${p ? `<small>${ICONO[p]}</small>` : ''}</span>`;
  }

  // ¿Ves la carta (j, s)? Al final, boca arriba, tus dos de abajo al empezar, la que acabas de mirar, o modo aprendiz
  function laVes(j, s, c) {
    if (e.fase === 'fin' || c.abierta) return true;
    if (e.mirando && j === TU && ABAJO.includes(s)) return true;
    if (mostrar && mostrar.jugador === j && mostrar.lugar === s) return true;
    const m = mirada();
    if (m && e.turno === TU && m.jugador === j && m.lugar === s) return true;
    return ajustes.aprendiz && j !== TU;
  }

  // ¿Se puede tocar la carta (j, s) ahora?
  function tocable(j, s) {
    if (pegando) return j === TU && !!e.cuadros[TU][s];
    if (!mio()) return false;
    if (e.fase === 'decidir') return j === TU;
    if (e.fase !== 'poder') return false;
    return objetivos(e, e.poder.tipo).some(o => o.jugador === j && o.lugar === s);
  }

  function cuadro(j) {
    const filas = e.cuadros[j].map((c, s) => {
      if (!c) return '<span class="cb-hueco" aria-label="Hueco"></span>';
      const ves = laVes(j, s, c);
      const marca = ajustes.memoria && !ves ? sabe(e, TU, j, s) : undefined;
      const clases = [
        elegidos.includes(s) && j === TU ? 'cb-c--elegida' : '',
        mirada() && mirada().jugador === j && mirada().lugar === s ? 'cb-c--vista' : '',
        mostrar && mostrar.jugador === j && mostrar.lugar === s ? 'cb-c--vista' : '',
        ajustes.aprendiz && j !== TU && e.fase !== 'fin' && !c.abierta ? 'cb-c--espiada' : '',
        c.abierta && e.fase !== 'fin' ? 'cb-c--abierta' : ''
      ].join(' ');
      const html = carta(c.v, { tapada: !ves, marca, clase: clases });
      return tocable(j, s)
        ? `<button class="cb-toca" data-j="${j}" data-s="${s}" aria-label="Carta ${nombreLugar(s)}${j === TU ? '' : ` de ${e.nombres[j]}`}">${html}</button>`
        : html;
    }).join('');
    const suma = e.fase === 'fin' ? ` · <b>${e.fin.sumas[j]}</b>` : '';
    return `<div class="cb-jugador${j === TU ? ' cb-jugador--tu' : ''}${e.turno === j && e.fase !== 'fin' ? ' cb-jugador--turno' : ''}" style="--color:${COLOR[j]}">
        <p class="cb-quien">${e.cabo === j ? '🔒 ' : ''}${e.nombres[j]}${suma}</p>
        <div class="cb-cuadro">${filas}</div>
      </div>`;
  }

  function centro() {
    const arriba = e.descarte.at(-1);
    const puedeRobar = mio() && e.fase === 'robar';
    const mazo = `<span class="cb-c cb-c--tapada cb-c--mazo"><i class="cb-cuenta">${e.mazo.length}</i></span>`;
    const desc = arriba === undefined ? '<span class="cb-hueco"></span>' : carta(arriba);
    return `<div class="cb-centro">
        <figure>${puedeRobar ? `<button class="cb-toca" data-accion="mazo" aria-label="Robar del mazo">${mazo}</button>` : mazo}<figcaption>Mazo</figcaption></figure>
        <figure>${puedeRobar && arriba !== undefined ? `<button class="cb-toca" data-accion="descarte" aria-label="Tomar el ${arriba} del descarte">${desc}</button>` : desc}<figcaption>Descarte</figcaption></figure>
        ${e.robada && e.turno === TU ? `<figure class="cb-robada">${carta(e.robada.v, { clase: 'cb-c--nueva' })}<figcaption>Robaste</figcaption></figure>` : ''}
      </div>`;
  }

  function aviso() {
    if (e.fase === 'fin') return resumen();
    if (e.mirando) return 'Mira tus <b>dos cartas de abajo</b> y acuérdate de dónde están. Después se tapan.';
    if (pegando) return `Toca la carta tuya que crees que es un <b>${e.pegable}</b>. Si te equivocas, robas 1 de castigo.`;
    if (mostrar) {
      const cual = mostrar.jugador === TU ? `tu carta ${nombreLugar(mostrar.lugar)}` : `la carta ${nombreLugar(mostrar.lugar)} de ${nombre(mostrar.jugador)}`;
      if (mostrar.publico && mostrar.quien !== TU) return `🕵️ ${nombre(mostrar.quien)} usó el Spy y muestra ${cual}: es un <b>${mostrar.v}</b>. ¡Todos lo vieron!`;
      return `Es un <b>${mostrar.v}</b> (${cual})${mostrar.publico ? ': lo vieron <b>todos</b>' : ''}. ¡Acuérdate!`;
    }
    if (e.pegable !== null && e.fase !== 'fin') return `📌 ¿Alguien tiene un <b>${e.pegable}</b>? Es el momento de <b>pegar</b>…`;
    if (e.turno !== TU) return `Juega ${nombre(e.turno)}…`;
    const final = e.cabo !== null ? `${nombre(e.cabo)} cantó Cabo: es tu <b>última jugada</b>. ` : '';
    if (e.fase === 'robar') return `${final}Tu turno: <b>roba</b> del mazo o toma el descarte${e.cabo === null ? ', o canta <b>¡Cabo!</b>' : ''}.`;
    if (e.fase === 'decidir') {
      const p = poderDe(numeros, e.robada.v);
      return `Robaste un <b>${e.robada.v}</b>. Toca la carta que cambias (varias, solo si son del mismo número)${e.robada.de === 'mazo' ? ` o <b>descártala</b>${p ? ` y usa su poder ${ICONO[p]} ${NOMBRE_PODER[p]}` : ''}` : ''}.`;
    }
    const m = mirada();
    if (m) return `🔄 <b>Swap:</b> la carta de ${nombre(m.jugador)} es un <b>${m.v}</b>. Toca una de <b>tus</b> cartas para cambiarla, o <b>No cambiar</b>.`;
    return `Poder del <b>${e.poder.v}</b>: ${ICONO[e.poder.tipo]} <b>${NOMBRE_PODER[e.poder.tipo]}</b> — ${QUE_HACE[e.poder.tipo]}.`;
  }

  function resumen() {
    const f = e.fin;
    const partes = [];
    if (f.kamikaze !== null) partes.push(`💥 <b>¡Kamikaze!</b> ${nombre(f.kamikaze)} terminó con dos 12 y dos 13: se anota 0 y los demás ${numeros.kamikaze.otros}.`);
    else if (e.cabo !== null) {
      const otros = f.sumas.filter((_, j) => j !== e.cabo);
      const menor = Math.min(...otros);
      const quien = f.sumas.findIndex((s, j) => j !== e.cabo && s === menor);
      const tu = e.cabo === TU;
      partes.push(f.caboGana
        ? `${tu ? 'Cantaste' : `${nombre(e.cabo)} cantó`} Cabo con <b>${f.sumas[e.cabo]}</b> y nadie tenía menos: ${tu ? 'te anotas' : 'se anota'} <b>0</b>.`
        : `${tu ? 'Cantaste' : `${nombre(e.cabo)} cantó`} Cabo con <b>${f.sumas[e.cabo]}</b>, pero ${quien === TU ? 'tú tenías' : `${nombre(quien)} tenía`} <b>${menor}</b>: ${tu ? 'te anotas' : 'se anota'} ${f.sumas[e.cabo]} + ${numeros.castigo}.`);
    } else partes.push('Se acabaron las cartas del mazo: cada uno se anota su suma.');
    f.bajaron.forEach((b, j) => { if (b) partes.push(`🎯 ${nombre(j)} llegó justo a ${numeros.justo} y baja a <b>${numeros.baja_a}</b>.`); });
    if (e.finPartida) {
      const g = ganadores(e);
      partes.push(g.includes(TU)
        ? `🏆 <b>¡Ganaste la partida${g.length > 1 ? ' (empatada)' : ''}!</b>`
        : `Alguien pasó de ${numeros.limite}: gana ${g.map(nombre).join(' y ')} con <b>${e.totales[g[0]]}</b>.`);
    }
    return partes.join(' ');
  }

  function marcador() {
    if (e.fase !== 'fin') {
      return `<div class="cb-marcador">${e.nombres.map((n, j) => `<span class="cb-total" style="--color:${COLOR[j]}">${n} <b>${e.totales[j]}</b></span>`).join('')}<span class="cb-mano">Mano ${e.numeroMano + 1} · hasta ${numeros.limite}</span></div>`;
    }
    const g = e.finPartida ? ganadores(e) : [];
    return `<table class="cb-tabla"><thead><tr><th></th><th>Suma</th><th>Mano</th><th>Total</th></tr></thead><tbody>
      ${e.nombres.map((n, j) => `<tr style="--color:${COLOR[j]}"><td>${g.includes(j) ? '👑 ' : ''}${n}</td><td>${e.fin.sumas[j]}</td><td>+${e.fin.puntos[j]}</td><td><b>${e.totales[j]}</b></td></tr>`).join('')}
      </tbody></table>`;
  }

  function botones() {
    if (e.fase === 'fin') {
      return e.finPartida ? '<button class="boton" data-accion="nueva">Nueva partida</button>'
        : '<button class="boton" data-accion="otra">Otra mano</button><button class="boton boton--texto" data-accion="nueva">Nueva partida</button>';
    }
    if (e.mirando) return '<button class="boton" data-accion="listo">Listo, ya me acuerdo</button>';
    if (mostrar) return '<button class="boton" data-accion="seguir">Seguir</button>';
    if (pegando) return '<button class="boton boton--texto" data-accion="no-pegar">✕ Mejor no</button>';
    if (e.pegable !== null && puedePegar(e, TU)) return `<button class="boton cb-pegar" data-accion="pegar">📌 Pegar un ${e.pegable}</button>`;
    if (!mio()) return '';
    if (e.fase === 'robar') {
      const arriba = e.descarte.at(-1);
      return `<button class="boton" data-accion="mazo">Robar del mazo</button>
        ${arriba !== undefined ? `<button class="boton boton--texto" data-accion="descarte">Tomar el ${arriba}</button>` : ''}
        ${e.cabo === null ? '<button class="boton cb-cabo" data-accion="cabo">¡Cabo!</button>' : ''}`;
    }
    if (e.fase === 'decidir') {
      const p = poderDe(numeros, e.robada.v);
      return `<button class="boton" data-accion="cambiar" ${elegidos.length ? '' : 'disabled'}>Cambiar${elegidos.length > 1 ? ` ${elegidos.length}` : ''}</button>
        ${e.robada.de === 'mazo' ? `<button class="boton boton--texto" data-accion="descartar">Descartar${p ? ` y usar ${ICONO[p]} ${NOMBRE_PODER[p]}` : ''}</button>` : ''}`;
    }
    return `<button class="boton boton--texto" data-accion="dejar">${mirada() ? 'No cambiar' : 'No usarlo'}</button>`;
  }

  // El registro habla de cada uno en tercera persona; lo tuyo se dice de tú: "Tú usaste…", "tu carta", "te quedas"
  const aTi = t => t.replace(/([a-záéíú]+)ó(?=[\s,.:;]|$)/g, '$1aste').replace(/\bsu carta\b/g, 'tu carta').replace(/\bse queda\b/g, 'te quedas');

  function registro() {
    const ultimos = e.log.slice(-6).reverse();
    if (!ultimos.length) return '';
    return `<ol class="cb-registro" aria-label="Lo que pasó">${ultimos.map(r =>
      `<li style="--color:${COLOR[r.jugador]}"><b>${e.nombres[r.jugador]}</b> ${r.jugador === TU ? aTi(r.texto) : r.texto}${ajustes.aprendiz && r.por && r.jugador !== TU ? `<small>🎓 ${r.por}</small>` : ''}</li>`).join('')}</ol>`;
  }

  function pintarInicio() {
    contenedor.innerHTML = `
      <section class="regla cb">
        <div class="cb-inicio">
          <p>Juega Cabo contra rivales que juegan solos y <b>no hacen trampa</b>: solo saben lo que vieron, y a veces se les olvida. Gana quien tenga menos puntos cuando alguien pase de <b>${numeros.limite}</b>.</p>
          <p class="cb-etiqueta">¿Cuántos juegan? (contándote a ti)</p>
          <div class="chips cb-chips">${Array.from({ length: MAX_JUGADORES - MIN_JUGADORES + 1 }, (_, k) => k + MIN_JUGADORES).map(n =>
            `<button class="chip${n === ajustes.jugadores ? ' chip--activo' : ''}" data-jugadores="${n}">${n}</button>`).join('')}</div>
          <div class="chips cb-chips">
            <button class="chip${ajustes.aprendiz ? ' chip--activo' : ''}" data-ajuste="aprendiz" aria-pressed="${ajustes.aprendiz}">${ajustes.aprendiz ? '✓ ' : ''}🎓 Modo aprendiz</button>
            <button class="chip${ajustes.memoria ? ' chip--activo' : ''}" data-ajuste="memoria" aria-pressed="${ajustes.memoria}">${ajustes.memoria ? '✓ ' : ''}🧠 Ayuda de memoria</button>
          </div>
          <p class="cb-ayuda">🎓 <b>Aprendiz:</b> ves las cartas de los rivales y por qué juegan así. 🧠 <b>Memoria:</b> las cartas que ya miraste llevan su número en pequeño. Sin ellas, se juega como en la mesa.</p>
          <button class="boton" data-accion="empezar">Repartir</button>
        </div>
      </section>`;
  }

  function pintar() {
    const rivales = e.nombres.map((_, j) => j).filter(j => j !== TU);
    contenedor.innerHTML = `
      <section class="regla cb${ajustes.aprendiz ? ' cb--aprendiz' : ''}">
        ${marcador()}
        <div class="cb-rivales cb-rivales--${rivales.length}">${rivales.map(cuadro).join('')}</div>
        ${centro()}
        <p class="cb-aviso" aria-live="polite">${aviso()}</p>
        ${cuadro(TU)}
        <div class="cb-botones">${botones()}</div>
        ${registro()}
      </section>`;
  }

  // Después de cada cambio: pinta y, si le toca a un rival, juega su turno tras una pausa
  function seguir() {
    parar();
    pintar();
    if (e.fase === 'fin' || e.mirando || pegando) return;
    // La carta que un rival mostró con el Spy se ve un momento (o hasta tocar Seguir)
    if (mostrar) { if (mostrar.auto) reloj = setTimeout(() => { mostrar = null; seguir(); }, VENTANA); return; }
    // 🏠 Pegar: un momento para que tú pegues; después pegan los rivales que se acuerden (o nadie) y se sigue
    if (e.pegable !== null) { reloj = setTimeout(() => { e = pegarRivales(e, Math.random); seguir(); }, VENTANA); return; }
    if (e.turno === TU) return;
    reloj = setTimeout(() => {
      e = jugarRival(e, Math.random);
      if (e.visto?.publico && e.visto.quien !== TU && e.fase !== 'fin') mostrar = { ...e.visto, auto: true };
      seguir();
    }, PAUSA);
  }

  function hacer(f, mira = false) {
    try { e = f(e); } catch (err) { console.warn(err.message); }
    elegidos = []; pegando = false;
    if (mira && e.visto?.quien === TU && e.fase !== 'fin') mostrar = e.visto;
    seguir();
  }

  contenedor.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.jugadores) { ajustes.jugadores = Number(b.dataset.jugadores); pintarInicio(); return; }
    if (b.dataset.ajuste) { ajustes[b.dataset.ajuste] = !ajustes[b.dataset.ajuste]; pintarInicio(); return; }
    const a = b.dataset.accion;
    if (a === 'empezar' || a === 'nueva') {
      parar();
      if (a === 'nueva') { e = null; pintarInicio(); return; }
      e = nuevaPartida(Math.random, ajustes.jugadores, numeros); mostrar = null; seguir(); return;
    }
    if (!e) return;
    if (a === 'otra') { e = otraMano(e, Math.random); mostrar = null; seguir(); return; }
    if (a === 'listo') { e = listo(e); seguir(); return; }
    if (a === 'seguir') { mostrar = null; seguir(); return; }
    if (a === 'pegar' && puedePegar(e, TU)) { pegando = true; seguir(); return; }
    if (a === 'no-pegar') { pegando = false; seguir(); return; }
    if (pegando && b.dataset.j !== undefined) {
      const s = Number(b.dataset.s);
      return hacer(x => pegar(x, TU, s, Math.random));
    }
    if (!mio()) return;
    if (a === 'cabo') return hacer(x => cantarCabo(x));
    if (a === 'mazo' || a === 'descarte') return hacer(x => robar(x, a, Math.random));
    if (a === 'cambiar' && elegidos.length) return hacer(x => cambiar(x, elegidos));
    if (a === 'descartar') return hacer(x => descartar(x));
    if (a === 'dejar') return hacer(x => dejarPoder(x));
    if (b.dataset.j === undefined) return;
    const j = Number(b.dataset.j), s = Number(b.dataset.s);
    if (e.fase === 'decidir') {
      elegidos = elegidos.includes(s) ? elegidos.filter(x => x !== s) : [...elegidos, s];
      pintar(); return;
    }
    const { tipo } = e.poder;
    if (tipo === 'propia' || tipo === 'ajena') return hacer(x => usarPoder(x, { jugador: j, lugar: s }), true);
    const m = mirada();
    if (!m) return hacer(x => mirarParaCambiar(x, { jugador: j, lugar: s }));
    return hacer(x => usarPoder(x, { lugar: s, jugador: m.jugador, lugarAjeno: m.lugar }));
  };

  pintarInicio();
  return () => { parar(); contenedor.onclick = null; };
}
