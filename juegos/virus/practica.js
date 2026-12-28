// Practica de Virus! (spec 101): el visor de reglas la carga al abrir la pestaña "Practica".
// Las reglas viven en logica/partida.js y cómo piensan los rivales en logica/rival.js; aquí solo se pinta y se toca.
import {
  nuevaPartida, jugadas, jugar, descartar, pasar, responderTraje, redirigir, otrosObjetivos, quienActua, metaPara,
  estadoOrgano, nombreCarta, sanos, ORGANO, TU, MIN_JUGADORES, MAX_JUGADORES
} from './logica/partida.js';
import { jugarRival, ESTILO } from './logica/rival.js';

const PAUSA = 1000;   // ms entre jugada y jugada de los rivales
const COLOR = ['#f2c46b', '#ff8a78', '#7fb2ff', '#5fd08a', '#d59bff', '#5fd0d0', '#ffb86b', '#f78fc4', '#b5e36b', '#9fb0ff'];
const EMOJI_ORG = { rojo: '❤️', verde: '🍽️', azul: '🧠', amarillo: '🦴', multi: '🌈', bionico: '⚙️' };
const EMOJI_TRAT = { trasplante: '🔁', ladron: '🦹', contagio: '🤧', guante: '🧤', error: '🩺', horas: '⏰', segunda: '👥', traje: '🦺', cuarentena: '🚧' };
const QUE_HACE = {
  organo: 'se pone en tu cuerpo.', virus: 'toca el órgano que infectas.', medicina: 'toca tu órgano: lo vacuna, lo cura o lo inmuniza.',
  trasplante: 'toca <b>dos órganos</b> de jugadores distintos para cambiarlos.', ladron: 'toca el órgano que te robas.',
  contagio: 'tus virus pasan a órganos libres de otros.', guante: 'todos los demás botan su mano.',
  error: 'toca el <b>nombre</b> de con quién cambias tu cuerpo.', segunda: 'toca el <b>nombre</b> de con quién cambias la mano.',
  horas: 'después juegas tus otras dos cartas.', cuarentena: 'toca tu órgano infectado.',
  traje: 'se usa cuando te atacan: la app te pregunta.'
};

export function montar(contenedor, { base, reglas }) {
  if (!document.querySelector('link[data-practica-virus]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `${base}practica.css`; css.dataset.practicaVirus = '';
    document.head.appendChild(css);
  }
  const datos = reglas.practica;
  const ajustes = { jugadores: 6, expansion: true, meta: null, aprendiz: false };
  let e = null;
  let elegida = null;      // id de la carta tocada
  let primera = null;      // Trasplante: el primer órgano tocado {p, i}
  let botando = null;      // Set de ids marcados para descartar
  let reloj = null;
  const parar = () => { clearTimeout(reloj); reloj = null; };

  const quien = j => (j === TU ? 'Tú' : e.nombres[j]);
  const nombre = j => `<b style="color:${COLOR[j]}">${quien(j)}</b>`;
  const mio = () => e.fase !== 'fin' && quienActua(e) === TU;
  const esperaOtro = () => mio() && e.espera?.tipo === 'otro';
  const esperaTraje = () => mio() && e.espera?.tipo === 'traje';

  // Jugadas de la carta en juego: la tocada en tu mano, o la que hay que redirigir
  function opciones() {
    if (esperaOtro()) return otrosObjetivos(e);
    if (!mio() || e.espera || elegida === null) return [];
    return jugadas(e, TU, elegida);
  }
  const cartaActiva = () => (esperaOtro() ? e.enJuego.carta : e.manos[TU].find(c => c.id === elegida) ?? null);

  // ---- Dibujos ----
  function organo(s, p, i, ops) {
    const est = estadoOrgano(s);
    const encima = [...s.virus.map(v => `<i class="vi-mini vi-mini--virus">${v.evo ? '🧬' : '🦠'}</i>`), ...s.meds.map(m => `<i class="vi-mini">${m.evo ? '🧪' : '💊'}</i>`)].join('');
    const html = `<span class="vi-org vi-org--${s.organo.color} vi-org--${est.replace('ó', 'o')}${primera && primera.p === p && primera.i === i ? ' vi-org--elegido' : ''}" title="${ORGANO[s.organo.color]} ${est}">
        <b>${EMOJI_ORG[s.organo.color]}</b>${encima ? `<span class="vi-encima">${encima}</span>` : ''}${est === 'inmunizado' ? '<em>🛡️</em>' : ''}</span>`;
    return tocable(p, i, ops) ? `<button class="vi-toca" data-p="${p}" data-i="${i}" aria-label="${ORGANO[s.organo.color]} ${est} ${p === TU ? 'tuyo' : `de ${e.nombres[p]}`}">${html}</button>` : html;
  }

  function tocable(p, i, ops) {
    return ops.some(o => {
      if (o.k === 'trasplante') {
        const es = x => x.p === p && x.i === i;
        if (!primera) return es(o.a) || es(o.b);
        if (primera.p === p && primera.i === i) return true;
        const pr = x => x.p === primera.p && x.i === primera.i;
        return (pr(o.a) && es(o.b)) || (pr(o.b) && es(o.a));
      }
      return o.p === p && o.i === i && ['virus', 'medicina', 'ladron', 'cuarentena'].includes(o.k);
    });
  }

  function carta(c, extra = '') {
    if (c.tipo === 'tratamiento') return `<span class="vi-carta vi-carta--trat ${extra}"><b>${EMOJI_TRAT[c.trat]}</b><small>${nombreCarta(c)}</small></span>`;
    const ico = c.tipo === 'organo' ? EMOJI_ORG[c.color] : c.tipo === 'virus' ? (c.evo ? '🧬' : '🦠') : (c.evo ? '🧪' : '💊');
    const nom = c.tipo === 'organo' ? (ORGANO[c.color][0].toUpperCase() + ORGANO[c.color].slice(1)) : c.tipo === 'virus' ? (c.evo ? 'Virus evol.' : 'Virus') : (c.evo ? 'Experimental' : 'Medicina');
    return `<span class="vi-carta vi-carta--${c.color} vi-carta--${c.tipo} ${extra}"><b>${ico}</b><small>${nom}</small></span>`;
  }

  function jugador(j, ops) {
    const turno = quienActua(e) === j;
    const porNombre = ops.some(o => (o.k === 'error' || o.k === 'segunda') && o.p === j);
    const cab = `<span class="vi-nombre">${quien(j)}</span>
      <span class="vi-sanos" title="Órganos sanos">${sanos(e.cuerpos[j])}/${e.meta}</span>
      ${j !== TU ? `<span class="vi-mano" title="Cartas en la mano">🂠${e.manos[j].length}</span>` : ''}
      ${j !== TU && ajustes.aprendiz ? `<span class="vi-estilo" title="${ESTILO(j)}">${{ atento: '👀', normal: '🙂', despistado: '😴' }[ESTILO(j)]}</span>` : ''}
      ${e.ganador === j ? '<span class="vi-corona">🏆</span>' : ''}`;
    const cuerpo = e.cuerpos[j].length ? e.cuerpos[j].map((s, i) => organo(s, j, i, ops)).join('') : '<span class="vi-vacio">sin órganos</span>';
    return `<div class="vi-jugador${j === TU ? ' vi-jugador--tu' : ''}${turno ? ' vi-jugador--turno' : ''}${e.ultima?.p === j && e.ultima.j !== j ? ' vi-jugador--golpe' : ''}" style="--color:${COLOR[j]}">
        ${porNombre ? `<button class="vi-quien vi-quien--toca" data-jugador="${j}">${cab}</button>` : `<p class="vi-quien">${cab}</p>`}
        <div class="vi-cuerpo">${cuerpo}</div>
      </div>`;
  }

  function mano() {
    if (!e.manos[TU].length) return '<p class="vi-vacio">Sin cartas: en tu turno solo robas.</p>';
    const puede = !e.espera && mio();
    return `<div class="vi-mano-tu">${e.manos[TU].map(c => {
      const sirve = jugadas(e, TU, c.id).length > 0;
      const clases = [elegida === c.id ? 'vi-carta--elegida' : '', botando?.has(c.id) ? 'vi-carta--bota' : '', ajustes.aprendiz && puede && !botando && !sirve ? 'vi-carta--apagada' : ''].join(' ');
      return puede ? `<button class="vi-toca-carta" data-carta="${c.id}" aria-pressed="${elegida === c.id || !!botando?.has(c.id)}">${carta(c, clases)}</button>` : carta(c, clases);
    }).join('')}</div>`;
  }

  function aviso() {
    if (e.fase === 'fin') return e.ganador === TU ? '🏆 <b>¡Ganaste!</b> Completaste tu cuerpo.' : `🏆 Gana ${nombre(e.ganador)} con ${e.meta} órganos sanos.`;
    const j = quienActua(e);
    if (esperaTraje()) {
      const en = e.enJuego;
      return `${nombre(e.turno)} te juega <b>${nombreCarta(en.carta)}</b>. ¿Te pones el <b>Traje de protección</b>?`;
    }
    if (esperaOtro()) return `🦺 ${e.enJuego.excluir.map(nombre).join(' y ')} se puso el Traje: elige <b>otro objetivo</b> para ${nombreCarta(e.enJuego.carta)}.`;
    if (j !== TU) return e.espera?.tipo === 'traje' ? `${nombre(j)} decide si se pone el Traje…` : `Juega ${nombre(j)}…`;
    if (botando) return `Toca las cartas que <b>descartas</b> (de 1 a 3) y confirma.`;
    if (e.extra) return e.extra.por === 'horas' ? '⏰ <b>Horas extra:</b> juega otra carta o termina tu turno.' : '👥 Puedes jugar <b>una</b> de las cartas que recibiste (no descartar).';
    const c = cartaActiva();
    if (c) {
      const ops = opciones();
      if (!ops.length) return `${carta(c, 'vi-carta--mini')} ahora no se puede jugar. Elige otra o descártala.`;
      const k = ops[0].k;
      if (k === 'trasplante' && primera) return '🔁 Ahora toca el <b>otro órgano</b> (de otro jugador), o el mismo para soltarlo.';
      return `${carta(c, 'vi-carta--mini')} ${QUE_HACE[k] ?? ''}`;
    }
    return `Tu turno: toca una carta para jugarla, o <b>descarta</b>. Vas ${sanos(e.cuerpos[TU])} de ${e.meta}.`;
  }

  function botones() {
    if (e.fase === 'fin') return '<button class="boton" data-accion="otra">Otra partida</button><button class="boton boton--texto" data-accion="mesa">Cambiar mesa</button>';
    if (!mio()) return '';
    if (esperaTraje()) return '<button class="boton" data-accion="traje-si">🦺 Ponerme el Traje</button><button class="boton boton--texto" data-accion="traje-no">No</button>';
    if (esperaOtro()) {
      const ops = opciones();
      return ops.filter(o => !('i' in o) && !o.a && !('p' in o)).length ? '<button class="boton" data-accion="jugar">Jugar</button>' : '';
    }
    if (botando) return `<button class="boton" data-accion="botar"${botando.size ? '' : ' disabled'}>Descartar ${botando.size || ''}</button><button class="boton boton--texto" data-accion="no-botar">Cancelar</button>`;
    const partes = [];
    const ops = opciones();
    if (ops.length === 1 && !('i' in ops[0]) && !ops[0].a && !('p' in ops[0])) partes.push(`<button class="boton" data-accion="jugar">Jugar ${nombreCarta(cartaActiva())}</button>`);
    if (e.extra) partes.push('<button class="boton boton--texto" data-accion="pasar">Terminar el turno</button>');
    else partes.push('<button class="boton boton--texto" data-accion="descartar">🗑️ Descartar</button>');
    return partes.join('');
  }

  function registro() {
    const ultimos = e.log.slice(-7).reverse();
    return `<ol class="vi-registro" aria-label="Lo que pasó">${ultimos.map(r => r.jugador === null
      ? `<li class="vi-registro-aviso">${r.texto}</li>`
      : `<li style="--color:${COLOR[r.jugador]}"><b>${quien(r.jugador)}</b> ${r.texto}${ajustes.aprendiz && r.por && r.jugador !== TU ? `<small>🎓 ${r.por}</small>` : ''}</li>`).join('')}</ol>`;
  }

  function pintarInicio() {
    const metaCuadro = metaPara(datos, ajustes.jugadores);
    const chip = (attr, valor, activo, texto) => `<button class="chip${activo ? ' chip--activo' : ''}" data-${attr}="${valor}" aria-pressed="${activo}">${texto}</button>`;
    contenedor.innerHTML = `
      <section class="regla vi">
        <div class="vi-inicio">
          <p>Juega Virus! contra rivales de la máquina que <b>no hacen trampa</b>: ven los cuerpos de todos y su propia mano, nada más. Unos están atentos a quién va ganando y otros no tanto.</p>
          <p class="vi-etiqueta">¿Cuántos juegan? (contándote a ti)</p>
          <div class="chips vi-chips">${Array.from({ length: MAX_JUGADORES - MIN_JUGADORES + 1 }, (_, k) => k + MIN_JUGADORES).map(n => chip('jugadores', n, n === ajustes.jugadores, n)).join('')}</div>
          <p class="vi-etiqueta">Órganos sanos para ganar</p>
          <div class="chips vi-chips">
            ${chip('meta', 'cuadro', ajustes.meta === null, `Según el cuadro (${metaCuadro})`)}
            ${chip('meta', 3, ajustes.meta === 3, '3')}${chip('meta', 4, ajustes.meta === 4, '4')}
          </div>
          <div class="chips vi-chips">
            ${chip('ajuste', 'expansion', ajustes.expansion, `${ajustes.expansion ? '✓ ' : ''}🧬 Con Virus! 2 Evolution`)}
            ${chip('ajuste', 'aprendiz', ajustes.aprendiz, `${ajustes.aprendiz ? '✓ ' : ''}🎓 Modo aprendiz`)}
          </div>
          <p class="vi-ayuda">🎓 <b>Aprendiz:</b> se apagan las cartas que no puedes jugar, ves por qué jugó así cada rival y cómo es: 👀 atento a quién va ganando, 🙂 normal o 😴 despistado.</p>
          <button class="boton" data-accion="empezar">Repartir</button>
        </div>
      </section>`;
  }

  function pintar() {
    const ops = opciones();
    const rivales = e.nombres.map((_, j) => j).filter(j => j !== TU);
    contenedor.innerHTML = `
      <section class="regla vi${e.fase === 'fin' ? ' vi--fin' : ''}">
        <div class="vi-barra"><span>Ronda ${e.ronda}</span><span>Gana con <b>${e.meta}</b> órganos sanos</span><span class="vi-mazo" title="Cartas en el mazo">🂠 ${e.mazo.length}</span></div>
        <div class="vi-rivales${rivales.length > 5 ? ' vi-rivales--muchos' : ''}">${rivales.map(j => jugador(j, ops)).join('')}</div>
        <p class="vi-aviso" aria-live="polite">${aviso()}</p>
        ${jugador(TU, ops)}
        ${mano()}
        <div class="vi-botones">${botones()}</div>
        ${registro()}
      </section>`;
  }

  // Después de cada cambio: pinta y, si le toca a un rival, juega tras una pausa
  function seguir() {
    parar();
    pintar();
    if (e.fase === 'fin' || quienActua(e) === TU) return;
    reloj = setTimeout(() => { e = jugarRival(e, Math.random); seguir(); }, PAUSA);
  }

  function hacer(f) {
    try { e = f(e); } catch (err) { console.warn(err.message); }
    elegida = null; primera = null; botando = null;
    seguir();
  }

  // Juega la opción elegida (o redirige si un Traje la anuló)
  const ejecutar = op => hacer(x => (x.espera?.tipo === 'otro' ? redirigir(x, op, Math.random) : jugar(x, TU, op, Math.random)));

  contenedor.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.jugadores) { ajustes.jugadores = Number(b.dataset.jugadores); pintarInicio(); return; }
    if (b.dataset.meta) { ajustes.meta = b.dataset.meta === 'cuadro' ? null : Number(b.dataset.meta); pintarInicio(); return; }
    if (b.dataset.ajuste) { ajustes[b.dataset.ajuste] = !ajustes[b.dataset.ajuste]; pintarInicio(); return; }
    const a = b.dataset.accion;
    const empezar = () => { e = nuevaPartida(Math.random, ajustes.jugadores, datos, { expansion: ajustes.expansion, meta: ajustes.meta }); elegida = primera = botando = null; seguir(); };
    if (a === 'empezar' || a === 'otra') return empezar();
    if (a === 'mesa') { parar(); e = null; pintarInicio(); return; }
    if (!e || !mio()) return;
    if (a === 'traje-si' || a === 'traje-no') return hacer(x => responderTraje(x, a === 'traje-si', Math.random));
    if (a === 'pasar') return hacer(x => pasar(x, Math.random));
    if (a === 'descartar') { botando = new Set(); elegida = primera = null; pintar(); return; }
    if (a === 'no-botar') { botando = null; pintar(); return; }
    if (a === 'botar') { const ids = [...botando]; return hacer(x => descartar(x, TU, ids, Math.random)); }
    if (a === 'jugar') { const op = opciones().find(o => !('i' in o) && !o.a && !('p' in o)); if (op) ejecutar(op); return; }
    if (b.dataset.carta !== undefined) {
      const id = Number(b.dataset.carta);
      if (botando) { if (botando.has(id)) botando.delete(id); else if (botando.size < 3) botando.add(id); pintar(); return; }
      elegida = elegida === id ? null : id; primera = null; pintar(); return;
    }
    if (b.dataset.jugador !== undefined) {
      const op = opciones().find(o => (o.k === 'error' || o.k === 'segunda') && o.p === Number(b.dataset.jugador));
      if (op) ejecutar(op);
      return;
    }
    if (b.dataset.p === undefined) return;
    const t = { p: Number(b.dataset.p), i: Number(b.dataset.i) };
    const ops = opciones();
    if (ops[0]?.k !== 'trasplante') { const op = ops.find(o => o.p === t.p && o.i === t.i); if (op) ejecutar(op); return; }
    if (!primera) { primera = t; pintar(); return; }
    if (primera.p === t.p && primera.i === t.i) { primera = null; pintar(); return; }
    const es = (x, y) => x.p === y.p && x.i === y.i;
    const op = ops.find(o => (es(o.a, primera) && es(o.b, t)) || (es(o.b, primera) && es(o.a, t)));
    if (op) ejecutar(op);
  };

  pintarInicio();
  return () => { parar(); contenedor.onclick = null; };
}
