// Practica de Flip 7 (spec 096): el visor de reglas la carga al abrir la pestaña "Practica".
// Una partida contra rivales de la máquina hasta 200. Las reglas viven en logica/ronda.js y cómo piensan los
// rivales en logica/rival.js; aquí solo se pinta y se toca.
import {
  nuevaPartida, siguienteRonda, decidir, resolver, opciones, quienActua, puedePlantarse, probQuemarse, puntos,
  etiqueta, nombreAccion, TU, MIN_JUGADORES, MAX_JUGADORES
} from './logica/ronda.js';
import { jugarRival } from './logica/rival.js';

const PAUSA = 1100;   // ms entre jugada y jugada de los rivales
const COLOR = ['#f2c46b', '#5fd08a', '#7fb2ff', '#ff8a78', '#d59bff', '#5fd0d0'];
const EMOJI = { una: '☝️', cuatro: '4️⃣', cambia: '🔄', roba: '🫳', bota: '🗑️' };
const QUE_HACE = {
  una: 'elige a quién: recibe <b>una carta</b> y después <b>se planta</b>.',
  cuatro: 'elige a quién: recibe <b>4 cartas</b>, una por una.',
  cambia: 'toca <b>dos cartas</b> boca arriba de jugadores distintos para cambiarlas.',
  roba: 'toca la carta que te <b>robas</b>.',
  bota: 'toca la carta que se <b>bota</b> (de cualquiera, también tuya).'
};
const ESTADO = { activo: '', plantado: '✋ Plantado', quemado: '💥 Quemado', fuera: 'Mirando' };

export function montar(contenedor, { base, reglas }) {
  if (!document.querySelector('link[data-practica-flip7]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `${base}practica.css`; css.dataset.practicaFlip7 = '';
    document.head.appendChild(css);
  }
  const datos = reglas.practica;
  const ajustes = { jugadores: 4, aprendiz: false, brutal: false };
  let e = null;
  let primera = null;   // Cambia: la primera carta que tocaste
  let reloj = null;
  const parar = () => { clearTimeout(reloj); reloj = null; };

  const nombre = j => `<b style="color:${COLOR[j]}">${j === TU ? 'Tú' : e.nombres[j]}</b>`;
  const mio = () => e.fase !== 'fin' && quienActua(e) === TU;
  const pendiente = () => (mio() && e.pendientes.length ? e.pendientes[0].carta : null);
  const deCartas = c => c && ['roba', 'bota', 'cambia'].includes(c.accion);

  // Una carta boca arriba: número (los especiales con su marca), resta, ÷2 o acción
  function carta(c, clase = '') {
    if (c.tipo === 'numero') {
      const esp = c.especial ? ` f7-c--${c.especial}` : '';
      const marca = { cero: '🚫', mala7: '🐈‍⬛', suerte13: '🍀' }[c.especial] ?? '';
      return `<span class="f7-c f7-c--num${esp} ${clase}" style="--h:${(c.v * 27) % 360}"><b>${c.v}</b>${marca ? `<small>${marca}</small>` : ''}</span>`;
    }
    if (c.tipo === 'resta' || c.tipo === 'mitad') return `<span class="f7-c f7-c--resta ${clase}"><b>${c.tipo === 'mitad' ? '÷2' : `−${c.v}`}</b></span>`;
    return `<span class="f7-c f7-c--accion f7-c--${c.accion} ${clase}"><b>${EMOJI[c.accion]}</b><small>${nombreAccion(c.accion)}</small></span>`;
  }

  // ¿Se puede tocar esta carta para la acción pendiente?
  function tocable(j, id) {
    const c = pendiente();
    if (!deCartas(c)) return false;
    const op = opciones(e);
    if (c.accion !== 'cambia') return op.some(o => o.j === j && o.id === id);
    const es = x => x.j === j && x.id === id;
    if (!primera) return op.some(o => es(o.a) || es(o.b));
    if (es(primera)) return true;
    const p = x => x.j === primera.j && x.id === primera.id;
    return op.some(o => (p(o.a) && es(o.b)) || (p(o.b) && es(o.a)));
  }

  function fila(j) {
    const m = e.mesa[j];
    const turno = quienActua(e) === j;
    const quemado = m.estado === 'quemado' && e.fase !== 'fin';
    const pinta = (c, enMods) => {
      const clases = [c.id === e.ultima ? 'f7-c--nueva' : '', primera && primera.id === c.id ? 'f7-c--elegida' : '', enMods ? 'f7-c--mod' : ''].join(' ');
      const html = carta(c, clases);
      return tocable(j, c.id) ? `<button class="f7-toca" data-j="${j}" data-id="${c.id}" aria-label="${etiqueta(c)}">${html}</button>` : html;
    };
    const p = puntos(e, j);
    const ahora = e.fase === 'fin' ? e.fin.puntos[j]?.total : (m.estado === 'quemado' ? 0 : p.total);
    const flip = e.flip7 === j ? ' f7-jugador--flip' : '';
    return `<div class="f7-jugador${j === TU ? ' f7-jugador--tu' : ''}${turno ? ' f7-jugador--turno' : ''}${quemado ? ' f7-jugador--quemado' : ''}${m.estado === 'fuera' ? ' f7-jugador--fuera' : ''}${flip}" style="--color:${COLOR[j]}">
        <p class="f7-quien"><span>${j === TU ? 'Tú' : e.nombres[j]}${j === e.repartidor ? ' <i title="Reparte">🂠</i>' : ''}</span>
          <em>${e.flip7 === j ? '🎉 Flip 7' : ESTADO[m.estado]}</em>
          ${m.estado !== 'fuera' ? `<b>${ahora ?? 0}</b>` : ''}</p>
        <div class="f7-fila">
          <div class="f7-mods">${m.mods.map(c => pinta(c, true)).join('')}</div>
          <div class="f7-nums">${m.nums.length ? m.nums.map(c => pinta(c, false)).join('') : '<span class="f7-vacia">sin cartas</span>'}</div>
        </div>
      </div>`;
  }

  function aviso() {
    if (e.fase === 'fin') return resumen();
    const j = quienActua(e);
    if (j !== TU) {
      const p = e.pendientes[0];
      return p ? `${nombre(j)} decide qué hacer con ${etiqueta(p.carta)}…` : `Juega ${nombre(j)}…`;
    }
    const c = pendiente();
    if (c) {
      if (c.tipo === 'bono') return `🎉 ¡Flip 7! <b>Modo brutal:</b> te sumas ${e.reglas.bono} o se los <b>quitas</b> a otro.`;
      if (c.tipo === 'resta' || c.tipo === 'mitad') return `Te salió ${carta(c, 'f7-c--mini')} Elige a quién se lo das${opciones(e).some(o => o.j === TU) ? ' (o te lo quedas)' : ''}.`;
      if (c.accion === 'cambia' && primera) return `🔄 Ahora toca la <b>otra carta</b> (de otro jugador), o toca la misma para soltarla.`;
      return `Te salió ${carta(c, 'f7-c--mini')} <b>${nombreAccion(c.accion)}:</b> ${QUE_HACE[c.accion]}`;
    }
    const cero = !puedePlantarse(e, TU);
    const riesgo = ajustes.aprendiz ? ` <span class="f7-riesgo">🎓 Riesgo de quemarte: <b>${Math.round(probQuemarse(e, TU) * 100)}%</b></span>` : '';
    return `Tu turno: ¿<b>otra</b> carta o <b>te plantas</b> con ${puntos(e, TU).total}?${cero ? ' Tienes el <b>Cero</b>: tienes que seguir pidiendo.' : ''}${riesgo}`;
  }

  function resumen() {
    const partes = [];
    if (e.flip7 !== null) partes.push(`🎉 ${nombre(e.flip7)} ${e.flip7 === TU ? 'hiciste' : 'hizo'} <b>Flip 7</b> y la ronda terminó.`);
    if (e.ganador !== null) {
      partes.push(e.ganador === TU ? '🏆 <b>¡Ganaste la partida!</b>' : `🏆 Gana ${nombre(e.ganador)} con <b>${e.totales[e.ganador]}</b>.`);
    } else partes.push(`Nadie llegó a ${e.reglas.meta} todavía.`);
    return partes.join(' ');
  }

  // Cómo salió cada uno: "31 ÷2 = 15 − 4 = 11"
  function cuenta(p) {
    if (p.quemado) return `💥 0${p.restas && e.brutal ? ` − ${p.restas}` : ''}`;
    let t = p.cero ? '0 (Cero)' : `${p.suma}`;
    if (p.mitad) t += ' ÷2';
    if (p.restas) t += ` − ${p.restas}`;
    if (p.bono) t += ` ${p.bono > 0 ? '+' : '−'} ${Math.abs(p.bono)}`;
    return t;
  }

  function marcador() {
    if (e.fase !== 'fin') {
      return `<div class="f7-marcador">${e.nombres.map((n, j) => `<span class="f7-total" style="--color:${COLOR[j]}">${j === TU ? 'Tú' : n} <b>${e.totales[j]}</b></span>`).join('')}<span class="f7-ronda">Ronda ${e.ronda} · hasta ${e.reglas.meta}</span></div>`;
    }
    return `<table class="f7-tabla"><thead><tr><th></th><th>Cuenta</th><th>Ronda</th><th>Total</th></tr></thead><tbody>
      ${e.nombres.map((n, j) => {
        const p = e.fin.puntos[j];
        return `<tr style="--color:${COLOR[j]}"><td>${e.ganador === j ? '👑 ' : ''}${j === TU ? 'Tú' : n}</td><td>${p ? cuenta(p) : '—'}</td><td>${p ? (p.total >= 0 ? '+' : '') + p.total : ''}</td><td><b>${e.totales[j]}</b></td></tr>`;
      }).join('')}
      </tbody></table>`;
  }

  function botones() {
    if (e.fase === 'fin') {
      return e.ganador !== null ? '<button class="boton" data-accion="nueva">Nueva partida</button>'
        : '<button class="boton" data-accion="siguiente">Siguiente ronda</button><button class="boton boton--texto" data-accion="nueva">Nueva partida</button>';
    }
    if (!mio()) return '';
    const c = pendiente();
    if (!c) {
      return `<button class="boton f7-otra" data-accion="otra">Otra carta</button>
        ${puedePlantarse(e, TU) ? '<button class="boton boton--texto" data-accion="planto">✋ Me planto</button>' : ''}`;
    }
    if (deCartas(c)) return primera ? '<button class="boton boton--texto" data-accion="soltar">Soltar la primera</button>' : '';
    return opciones(e).map(o => {
      const tu = o.j === TU;
      const texto = c.tipo === 'bono' ? (tu ? `Sumarme ${e.reglas.bono}` : `Quitarle ${e.reglas.bono} a ${e.nombres[o.j]}`)
        : (tu ? (c.tipo === 'accion' ? 'A mí' : 'Me lo quedo') : e.nombres[o.j]);
      return `<button class="boton${tu ? ' boton--texto' : ''} f7-elige" data-elige="${o.j}" style="--color:${COLOR[o.j]}">${texto}</button>`;
    }).join('');
  }

  function registro() {
    const ultimos = e.log.slice(-7).reverse();
    return `<ol class="f7-registro" aria-label="Lo que pasó">${ultimos.map(r => r.jugador === null
      ? `<li class="f7-registro-aviso">${r.texto}</li>`
      : `<li style="--color:${COLOR[r.jugador]}"><b>${r.jugador === TU ? 'Tú' : e.nombres[r.jugador]}</b> ${r.texto}${ajustes.aprendiz && r.por && r.jugador !== TU ? `<small>🎓 ${r.por}</small>` : ''}</li>`).join('')}</ol>`;
  }

  function pintarInicio() {
    contenedor.innerHTML = `
      <section class="regla f7">
        <div class="f7-inicio">
          <p>Juega Flip 7 contra rivales de la máquina que <b>no hacen trampa</b>: ven lo mismo que tú. Uno es prudente, otro arriesgado y otro normal. Gana quien tenga más cuando alguien llegue a <b>${datos.meta}</b>.</p>
          <p class="f7-etiqueta">¿Cuántos juegan? (contándote a ti)</p>
          <div class="chips f7-chips">${Array.from({ length: MAX_JUGADORES - MIN_JUGADORES + 1 }, (_, k) => k + MIN_JUGADORES).map(n =>
            `<button class="chip${n === ajustes.jugadores ? ' chip--activo' : ''}" data-jugadores="${n}">${n}</button>`).join('')}</div>
          <div class="chips f7-chips">
            <button class="chip${ajustes.aprendiz ? ' chip--activo' : ''}" data-ajuste="aprendiz" aria-pressed="${ajustes.aprendiz}">${ajustes.aprendiz ? '✓ ' : ''}🎓 Modo aprendiz</button>
            <button class="chip${ajustes.brutal ? ' chip--activo' : ''}" data-ajuste="brutal" aria-pressed="${ajustes.brutal}">${ajustes.brutal ? '✓ ' : ''}😈 Modo brutal</button>
          </div>
          <p class="f7-ayuda">🎓 <b>Aprendiz:</b> ves tu riesgo de quemarte con la próxima carta y por qué juega así cada rival. 😈 <b>Brutal:</b> los puntos pueden quedar negativos, las que restan se dan también a los quemados y el Flip 7 puede quitarle ${datos.bono} a otro.</p>
          <button class="boton" data-accion="empezar">Repartir</button>
        </div>
      </section>`;
  }

  function pintar() {
    const rivales = e.nombres.map((_, j) => j).filter(j => j !== TU);
    const c = pendiente();
    contenedor.innerHTML = `
      <section class="regla f7${e.fase === 'fin' && e.flip7 !== null ? ' f7--flip' : ''}">
        ${marcador()}
        <div class="f7-rivales">${rivales.map(fila).join('')}</div>
        <div class="f7-centro">
          <span class="f7-mazo" aria-label="Mazo"><i>${e.mazo.length}</i></span>
          <p class="f7-aviso" aria-live="polite">${aviso()}</p>
        </div>
        ${fila(TU)}
        <div class="f7-botones${c && !deCartas(c) ? ' f7-botones--elige' : ''}">${botones()}</div>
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
    primera = null;
    seguir();
  }

  contenedor.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.jugadores) { ajustes.jugadores = Number(b.dataset.jugadores); pintarInicio(); return; }
    if (b.dataset.ajuste) { ajustes[b.dataset.ajuste] = !ajustes[b.dataset.ajuste]; pintarInicio(); return; }
    const a = b.dataset.accion;
    if (a === 'empezar') { e = nuevaPartida(Math.random, ajustes.jugadores, datos, { brutal: ajustes.brutal }); primera = null; seguir(); return; }
    if (a === 'nueva') { parar(); e = null; pintarInicio(); return; }
    if (!e) return;
    if (a === 'siguiente') return hacer(x => siguienteRonda(x, Math.random));
    if (!mio()) return;
    if (a === 'otra' || a === 'planto') return hacer(x => decidir(x, TU, a, Math.random));
    if (a === 'soltar') { primera = null; pintar(); return; }
    if (b.dataset.elige !== undefined) return hacer(x => resolver(x, { j: Number(b.dataset.elige) }, Math.random));
    if (b.dataset.id === undefined) return;
    const toque = { j: Number(b.dataset.j), id: Number(b.dataset.id) };
    const c = pendiente();
    if (c.accion !== 'cambia') return hacer(x => resolver(x, toque, Math.random));
    if (!primera) { primera = toque; pintar(); return; }
    if (primera.id === toque.id) { primera = null; pintar(); return; }
    // La opción guarda el par en el orden en que aparece; se busca la que tenga las dos cartas
    const par = opciones(e).find(o => [o.a.id, o.b.id].sort().join() === [primera.id, toque.id].sort().join());
    if (par) hacer(x => resolver(x, par, Math.random));
  };

  pintarInicio();
  return () => { parar(); contenedor.onclick = null; };
}
