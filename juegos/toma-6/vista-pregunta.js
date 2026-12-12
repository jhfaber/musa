// Practica, modo "¿En qué fila va?" (specs 058 y 065): una mesa al azar y tu carta; tocas la fila y la lógica pura
// (logica/variantes.js) decide y explica, con la variante elegida. Devuelve una función para limpiar al cambiar de modo.
import { VARIANTES, nuevaPreguntaEn, revisarEn, colocarEn, filaPara, todasLlevadas, voltear, sePuedeVoltear } from './logica/variantes.js';
import { sumaCabezas } from './logica/filas.js';
import { cartaSVG } from './dibujo.js';
import { filaHTML, negrita, selectorVariantes, tarjetaVariante } from './vista-mesa.js';

export function montarPregunta(contenedor, { base = 'juegos/toma-6/' } = {}) {
  let variante = 'normal';
  let pregunta = nuevaPreguntaEn(Math.random, variante);
  let volteada = false;
  let respuesta = null;          // { tocada, ok, acierto, texto, despues, fila, llevadas, mov }
  let aciertos = 0, total = 0, cabezasTotal = 0;

  function pintar() {
    const mesa = respuesta ? respuesta.despues : pregunta.mesa;
    const { carta } = pregunta;
    const clase = i => !respuesta ? '' : i === respuesta.fila ? 't6-fila--va' : i === respuesta.tocada && !respuesta.ok ? 't6-fila--mal' : '';
    const dedos = variante === 'dedos';
    contenedor.innerHTML = `
      ${selectorVariantes(VARIANTES, variante)}
      ${tarjetaVariante(variante, base)}
      <p class="t6-cuenta">✅ <b>${aciertos}</b> de <b>${total}</b> · 🐮 te llevaste <b>${cabezasTotal}</b></p>
      <div class="t6-turno">
        <span class="t6-mia">${cartaSVG(carta)}${volteada ? `<span class="t6-vale">vale ${voltear(carta)}</span>` : ''}</span>
        <div>
          <p>${respuesta ? '' : `Te tocó el <b>${carta}</b>. <b>Toca la fila</b> donde va.<br><small>¿No cabe en ninguna? Toca la que te quieres llevar.</small>`}</p>
          ${dedos && !respuesta ? `<button class="boton boton--texto t6-voltear${volteada ? ' t6-voltear--si' : ''}" data-accion="voltear" ${sePuedeVoltear(carta) ? '' : 'disabled'}>
            🔄 ${sePuedeVoltear(carta) ? (volteada ? `Volteada: vale ${voltear(carta)}` : `Voltear (vale ${voltear(carta)})`) : 'Esta no se voltea'}</button>` : ''}
        </div>
      </div>
      <div class="t6-mesa">${mesa.filas.map((f, i) => filaHTML(f, i, { clase: clase(i), tocable: !respuesta, nueva: respuesta && i === respuesta.fila ? carta : null, mesa, base })).join('')}</div>
      ${respuesta ? `
        <div class="t6-respuesta t6-respuesta--${respuesta.acierto ? 'bien' : 'mal'}" aria-live="polite">
          <p><b>${respuesta.acierto ? '✅ ¡Bien!' : respuesta.ok ? '🤔 Se puede, pero…' : '❌ No.'}</b> ${negrita(respuesta.texto)}</p>
          ${respuesta.llevadas.length ? `<p class="t6-llevadas">Te llevas: ${respuesta.llevadas.join(' · ')}</p>` : ''}
          ${respuesta.mov ? `<p class="t6-llevadas">➡️ ${negrita(respuesta.mov)}</p>` : ''}
          <button class="boton" data-accion="siguiente">Siguiente carta</button>
        </div>` : ''}`;
  }

  const otra = () => { pregunta = nuevaPreguntaEn(Math.random, variante); respuesta = null; volteada = false; };

  contenedor.onclick = ev => {
    const boton = ev.target.closest('button');
    if (!boton) return;
    if (boton.dataset.variante) {
      variante = boton.dataset.variante; aciertos = total = cabezasTotal = 0; otra();
    } else if (boton.dataset.accion === 'siguiente') {
      otra();
    } else if (boton.dataset.accion === 'voltear') {
      volteada = !volteada;
    } else if (boton.dataset.fila !== undefined && !respuesta) {
      const tocada = Number(boton.dataset.fila);
      const { mesa, carta } = pregunta;
      const valor = volteada ? voltear(carta) : carta;
      const r = revisarEn(mesa, carta, tocada, { volteada });
      const baja = filaPara(mesa, valor) < 0;
      const hecho = colocarEn(mesa, carta, { valor, elegida: baja ? tocada : undefined });
      // Con carta baja cualquier fila vale, pero solo es acierto si era la más barata; con Dedos, si voltear (o no) convenía
      const acierto = r.ok && r.mejor !== false;
      const llevadas = todasLlevadas(hecho);
      respuesta = { tocada, ok: r.ok, acierto, texto: r.texto, despues: hecho.mesa, fila: hecho.fila, llevadas, mov: hecho.mov };
      total++;
      if (acierto) aciertos++;
      cabezasTotal += sumaCabezas(llevadas);
    } else return;
    pintar();
  };

  pintar();
  return () => { contenedor.onclick = null; };
}
