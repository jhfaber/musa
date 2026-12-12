// Practica, modo "Ronda" (specs 061 y 065): una ronda de 10 cartas contra rivales, con o sin carta de fans. La pantalla elige la carta, muestra las
// cartas volteadas y las coloca una por una con una pausa; las reglas viven en logica/ronda.js.
// Devuelve una función para limpiar (para los temporizadores) al cambiar de modo o salir.
import { nuevaRonda, empezarTurno, colocarSiguiente, ganadores, TU, MIN_RIVALES, MAX_RIVALES } from './logica/ronda.js';
import { cartaSVG } from './dibujo.js';
import { filaHTML, negrita, selectorVariantes, tarjetaVariante } from './vista-mesa.js';
import { VARIANTES, NOMBRE, voltear, sePuedeVoltear } from './logica/variantes.js';

const PAUSA = 750;   // ms entre carta y carta al colocar
const COLOR = ['#f2c14e', '#5fd08a', '#7fb2ff', '#ff8a78', '#c79bff', '#5fd0cf'];

export function montarRonda(contenedor, { base = 'juegos/toma-6/' } = {}) {
  let rivales = 3;
  let variante = 'normal';
  let voltea = false;     // Dedos al revés: jugar la carta elegida volteada
  let estado = null;      // la ronda (o el turno en curso, que es un estado con pendientes y pasos)
  let elegida = null;
  let reloj = null;
  let recien = false;     // true solo en el pintado que sigue a colocar una carta (para animarla una vez)
  const parar = () => { clearTimeout(reloj); reloj = null; };

  const nombre = j => `<b style="color:${COLOR[j]}">${estado.nombres[j]}</b>`;

  function marcador() {
    const lideres = estado.fin ? ganadores(estado) : [];
    return `<div class="t6-marcador">${estado.nombres.map((n, j) => `<span class="t6-jugador${lideres.includes(j) ? ' t6-jugador--gana' : ''}" style="--color:${COLOR[j]}">${lideres.includes(j) ? '👑 ' : ''}${n} <b>${estado.cabezas[j]}</b>🐮</span>`).join('')}</div>`;
  }

  // Las cartas volteadas de este turno, de menor a mayor; la que se acaba de poner va resaltada
  function volteadas() {
    if (!estado.pasos) return '';
    const todas = [...estado.pasos, ...estado.pendientes];
    const actual = estado.pasos.length - 1;
    return `<div class="t6-volteadas">${todas.map((p, k) => `<figure class="t6-volteada${k < estado.pasos.length ? ' t6-volteada--puesta' : ''}${k === actual && estado.pendientes.length ? ' t6-volteada--actual' : ''}">
        ${cartaSVG(p.carta)}${p.volteo ? `<span class="t6-vale">↺ ${p.valor}</span>` : ''}<figcaption style="color:${COLOR[p.jugador]}">${estado.nombres[p.jugador]}</figcaption></figure>`).join('')}</div>`;
  }

  function pintarInicio() {
    contenedor.innerHTML = `
      <div class="t6-inicio">
        <p>Juega una ronda de <b>10 cartas</b> contra rivales que juegan solos. Todos eligen a la vez y las cartas se
          colocan de la más baja a la más alta: <b>lo que juegan los demás cambia dónde cae la tuya</b>.</p>
        <p class="t6-etiqueta">¿Cuántos rivales?</p>
        <div class="chips t6-rivales">${Array.from({ length: MAX_RIVALES - MIN_RIVALES + 1 }, (_, k) => k + MIN_RIVALES).map(n =>
          `<button class="chip${n === rivales ? ' chip--activo' : ''}" data-rivales="${n}">${n}</button>`).join('')}</div>
        <p class="t6-etiqueta">¿Con qué variante?</p>
        ${selectorVariantes(VARIANTES, variante)}
        ${tarjetaVariante(variante, base)}
        <button class="boton" data-accion="empezar">Repartir</button>
      </div>`;
  }

  function pintar() {
    const ultimo = estado.pasos?.at(-1);
    const turnoEnCurso = estado.pendientes?.length > 0;
    const mano = estado.manos[TU];
    let aviso = '';
    if (estado.pide) aviso = `Tu <b>${estado.pendientes[0].carta}</b> es más baja que todas: <b>toca la fila que te llevas</b>.`;
    else if (turnoEnCurso) aviso = ultimo ? `${nombre(ultimo.jugador)} puso el <b>${ultimo.carta}</b>${ultimo.volteo ? ` (volteado: ${ultimo.valor})` : ''}${ultimo.llevadas.length ? ` y se llevó <b>${ultimo.llevadas.length} cartas</b>` : ''}…${ultimo.mov ? ` ${negrita(ultimo.mov)}` : ''}` : 'Se voltean las cartas…';
    else if (estado.resumen) aviso = negrita(estado.resumen);
    else aviso = 'Elige una carta de tu mano y toca <b>Jugar</b>.';
    contenedor.innerHTML = `
      ${marcador()}
      <p class="t6-cuenta">Turno <b>${Math.min(estado.turno + (turnoEnCurso ? 1 : estado.fin ? 0 : 1), 10)}</b> de 10${estado.variante !== 'normal' ? ` · <b>${NOMBRE[estado.variante]}</b>${estado.variante === 'dedos' ? ` (${estado.dedos[TU] ? 'te queda tu carta' : 'ya la usaste'})` : ''}` : ''}</p>
      ${volteadas()}
      <div class="t6-mesa">${estado.filas.map((f, i) => filaHTML(f, i, {
        clase: estado.pide ? 't6-fila--toca' : ultimo && ultimo.fila === i && (turnoEnCurso || estado.resumen) ? (ultimo.llevadas.length ? 't6-fila--mal' : 't6-fila--va') : '',
        tocable: !!estado.pide,
        nueva: ultimo && ultimo.fila === i ? ultimo.carta : null,
        animar: recien,
        mesa: estado, base
      })).join('')}</div>
      <p class="t6-aviso" aria-live="polite">${aviso}</p>
      ${estado.fin && !turnoEnCurso ? fin() : `
        <div class="t6-mano">${mano.map(c => `<button class="t6-mano-carta${c === elegida ? ' t6-mano-carta--elegida' : ''}" data-carta="${c}" ${turnoEnCurso ? 'disabled' : ''} aria-label="Carta ${c}">${cartaSVG(c)}</button>`).join('')}</div>
        <div class="t6-botones">
          ${estado.variante === 'dedos' && estado.dedos[TU] && elegida !== null && sePuedeVoltear(elegida) && !turnoEnCurso ? `<button class="boton boton--texto t6-voltear${voltea ? ' t6-voltear--si' : ''}" data-accion="voltear">🔄 ${voltea ? `Volteada: ${voltear(elegida)}` : `Voltear (${voltear(elegida)})`}</button>` : ''}
          <button class="boton" data-accion="jugar" ${elegida === null || turnoEnCurso ? 'disabled' : ''}>Jugar${elegida !== null ? ` el ${elegida}${voltea ? ` como ${voltear(elegida)}` : ''}` : ''}</button>
          <button class="boton boton--texto" data-accion="reiniciar">🔄 Otra ronda</button>
        </div>`}`;
  }

  function fin() {
    const g = ganadores(estado);
    const tuGanas = g.includes(TU);
    return `<div class="t6-fin">
        <p>${tuGanas ? (g.length > 1 ? '🤝 <b>Empate</b> en el primer puesto: ¡bien jugado!' : '🏆 <b>¡Ganaste la ronda!</b> Te llevaste menos cabezas que todos.')
          : `Ganó ${g.map(nombre).join(' y ')} con <b>${estado.cabezas[g[0]]} 🐮</b>. Tú te llevaste <b>${estado.cabezas[TU]} 🐮</b>.`}</p>
        <button class="boton" data-accion="reiniciar">Otra ronda</button>
      </div>`;
  }

  // Coloca la siguiente carta y programa la próxima; se detiene si tu carta baja necesita que elijas fila
  function avanzar(eleccion) {
    const antes = estado.pasos.length;
    estado = colocarSiguiente(estado, eleccion);
    recien = estado.pasos.length > antes;
    pintar();
    recien = false;
    if (estado.pendientes.length && !estado.pide) reloj = setTimeout(() => avanzar(), PAUSA);
  }

  contenedor.onclick = ev => {
    const boton = ev.target.closest('button');
    if (!boton) return;
    if (boton.dataset.rivales) { rivales = Number(boton.dataset.rivales); pintarInicio(); return; }
    if (boton.dataset.variante && !estado) { variante = boton.dataset.variante; pintarInicio(); return; }
    const accion = boton.dataset.accion;
    if (accion === 'empezar') { estado = nuevaRonda(Math.random, rivales, variante); elegida = null; voltea = false; pintar(); return; }
    if (accion === 'reiniciar') { parar(); estado = null; elegida = null; pintarInicio(); return; }
    if (!estado) return;
    if (boton.dataset.carta) { elegida = Number(boton.dataset.carta) === elegida ? null : Number(boton.dataset.carta); voltea = false; pintar(); return; }
    if (accion === 'voltear') { voltea = !voltea; pintar(); return; }
    if (accion === 'jugar' && elegida !== null) {
      estado = empezarTurno(estado, elegida, Math.random, { voltea });
      elegida = null; voltea = false;
      pintar();
      reloj = setTimeout(() => avanzar(), PAUSA);
      return;
    }
    if (boton.dataset.fila !== undefined && estado.pide) { avanzar(Number(boton.dataset.fila)); }
  };

  pintarInicio();
  return () => { parar(); contenedor.onclick = null; };
}
