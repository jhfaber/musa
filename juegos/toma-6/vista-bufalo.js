// Practica, modo "Retos del Búfalo" (spec 065): una situación del cooperativo con dos cartas especiales boca arriba.
// Eliges una (o ninguna) y cómo usarla, paso a paso; la lógica (logica/bufalo.js) coloca todo, cuenta las cabezas del
// equipo y del búfalo y dice si había una jugada mejor. Primero salen los ejemplos del manual y luego retos al azar.
import {
  TIPOS, NOMBRE, FOTO, AYUDA, BUFALO, RETOS_MANUAL, resolver, mejorJugada, valor, describir, nuevoReto, huecos, mesaAntesDe
} from './logica/bufalo.js';
import { sumaCabezas } from './logica/filas.js';
import { cartaSVG } from './dibujo.js';
import { filaHTML, negrita } from './vista-mesa.js';

// Pasos de cada carta: qué hay que tocar, en orden
const PASOS = {
  toma7: ['fila'], alto: ['fila'], primera: ['carta'], ultima: ['carta'],
  cambia: ['carta', 'nueva'], mete: ['carta', 'filaMete', 'hueco'], empuja: ['mesa', 'hacia', 'hueco'], ordena: ['orden']
};
const PIDE = {
  fila: 'Toca la **fila** donde va la carta.', carta: 'Toca una **carta de tu equipo**.', nueva: 'Elige la carta de su **mano** que juega en vez de esa.',
  filaMete: 'Toca la **fila** donde la metes.', hueco: 'Elige **dónde** va en la fila.', mesa: 'Toca la **carta de la mesa** que empujas.',
  hacia: 'Toca la **fila** a la que la empujas.', orden: 'Toca las cartas jugadas **en el orden** en que quieres colocarlas.'
};
const COLOR = { 'Tú': '#f2c14e', Ana: '#5fd08a', Beto: '#7fb2ff', [BUFALO]: '#ff8a78' };

export function montarBufalo(contenedor, { base = 'juegos/toma-6/' } = {}) {
  let filtro = 'todas';
  let manual = 0;             // cuántos retos del manual ya salieron (en "todas")
  let reto, sel, resultado, mostrarMejor;
  const resueltos = Object.fromEntries(TIPOS.map(t => [t, 0]));

  function otro() {
    if (filtro === 'todas' && manual < RETOS_MANUAL.length) reto = RETOS_MANUAL[manual++];
    else {
      const manualDeEsta = filtro !== 'todas' && RETOS_MANUAL.find(r => r.especiales[0] === filtro && !r.visto);
      if (manualDeEsta) { manualDeEsta.visto = true; reto = manualDeEsta; }
      else reto = nuevoReto(Math.random, filtro === 'todas' ? undefined : filtro) ?? RETOS_MANUAL[0];
    }
    sel = null; resultado = null; mostrarMejor = false;
  }

  const paso = () => sel && PASOS[sel.tipo][sel.datos.length];
  const quienJugo = carta => reto.jugadas.find(j => j.carta === carta)?.quien;
  const equipoJugadas = () => reto.jugadas.filter(j => j.quien !== BUFALO);
  const mesaVisible = () => {
    if (resultado) return (mostrarMejor ? resultado.mejor.resultado : resultado.r).filas;
    if (sel?.tipo === 'mete' && sel.datos.length >= 1) return mesaAntesDe(reto, sel.datos[0]);
    return reto.filas;
  };

  // Arma la acción con lo tocado
  function accion() {
    const [a, b, c] = sel.datos;
    switch (sel.tipo) {
      case 'toma7': case 'alto': return { tipo: sel.tipo, fila: a };
      case 'primera': case 'ultima': return { tipo: sel.tipo, carta: a };
      case 'cambia': return { tipo: 'cambia', quien: quienJugo(a), vieja: a, nueva: b };
      case 'mete': return { tipo: 'mete', carta: a, fila: b, hueco: c };
      case 'empuja': return { tipo: 'empuja', desde: a.fila, pos: a.pos, carta: reto.filas[a.fila][a.pos], hacia: b, hueco: c };
      case 'ordena': return { tipo: 'ordena', orden: a };
      default: return { tipo: null };
    }
  }

  function terminar(a) {
    const r = resolver(reto, a);
    const mejor = mejorJugada(reto);
    resultado = { accion: a, r, mejor, optima: valor(r) >= valor(mejor.resultado) };
    if (resultado.optima) resueltos[reto.especiales.find(t => t === mejor.accion.tipo) ?? reto.especiales[0]]++;
  }

  // Opciones de "dónde va" en una fila (Mete: entre cartas o al principio; Empuja: también al final)
  function opcionesHueco() {
    const conFinal = sel.tipo === 'empuja';
    const carta = sel.tipo === 'mete' ? sel.datos[0] : reto.filas[sel.datos[0].fila][sel.datos[0].pos];
    const filas = sel.tipo === 'mete' ? mesaAntesDe(reto, carta) : reto.filas.map((f, i) => (i === sel.datos[0].fila ? f.filter((_, k) => k !== sel.datos[0].pos) : f));
    const fila = filas[sel.datos[1]];
    return huecos(fila, carta, conFinal).map(k => ({ k, texto: !fila.length ? 'En la fila vacía' : k === 0 ? `Al principio (antes del ${fila[0]})` : k >= fila.length ? `Al final (después del ${fila.at(-1)})` : `Entre el ${fila[k - 1]} y el ${fila[k]}` }));
  }

  function jugadasHTML(tocables) {
    const orden = sel?.orden ?? [];
    return `<div class="t6-volteadas t6-jugadas">${[...reto.jugadas].sort((a, b) => a.carta - b.carta).map(j => {
      const puede = tocables && (paso() === 'orden' ? !orden.includes(j.carta) : j.quien !== BUFALO);
      const n = orden.indexOf(j.carta);
      return `<button class="t6-volteada t6-jugada${puede ? ' t6-jugada--toca' : ''}" data-jugada="${j.carta}" ${puede ? '' : 'disabled'}>
        ${cartaSVG(j.carta)}${n >= 0 ? `<span class="t6-vale">${n + 1}.º</span>` : ''}<span class="t6-quien" style="color:${COLOR[j.quien]}">${j.quien === BUFALO ? '🦬 Búfalo' : j.quien}</span></button>`;
    }).join('')}</div>`;
  }

  function pintar() {
    const p = paso();
    const filas = mesaVisible();
    const tocaFila = p === 'fila' || p === 'hacia' || p === 'filaMete';
    const filaOk = i => p === 'filaMete' ? huecos(filas[i], sel.datos[0]).length > 0
      : p === 'hacia' ? i !== sel.datos[0].fila && huecos(reto.filas[i].filter((_, k) => !(i === sel.datos[0].fila && k === sel.datos[0].pos)), reto.filas[sel.datos[0].fila][sel.datos[0].pos], true).length > 0
      : true;
    const total = Object.values(resueltos).reduce((a, b) => a + b, 0);
    contenedor.innerHTML = `
      <div class="chips t6-variantes" aria-label="Practicar una carta">${['todas', ...TIPOS].map(t => `<button class="chip${t === filtro ? ' chip--activo' : ''}" data-filtro="${t}">${t === 'todas' ? 'Todas' : NOMBRE[t]}</button>`).join('')}</div>
      <p class="t6-cuenta">🏆 Retos resueltos con la mejor jugada: <b>${total}</b>${reto.manual ? ` · <b>Ejemplo del manual</b> (${reto.fuente})` : ' · Reto nuevo'}</p>
      <p class="t6-etiqueta-chica">Jugaron (se colocan de menor a mayor):</p>
      ${jugadasHTML(!resultado && (p === 'carta' || p === 'orden'))}
      ${sel?.tipo === 'mete' && sel.datos.length && !resultado ? `<p class="t6-llevadas">Así está la mesa cuando le toca al ${sel.datos[0]}:</p>` : ''}
      <div class="t6-mesa">${filas.map((f, i) => filaHTML(f, i, { tocable: !resultado && tocaFila && filaOk(i), clase: !resultado && tocaFila && filaOk(i) ? 't6-fila--toca' : '', base })).join('')}</div>
      ${!resultado && p === 'mesa' ? `<div class="t6-elegir-mesa">${reto.filas.map((f, i) => `<div><span>Fila ${i + 1}</span>${f.map((c, k) => `<button class="t6-mini" data-mesa="${i},${k}">${c}</button>`).join('')}</div>`).join('')}</div>` : ''}
      ${!resultado && p === 'nueva' ? `<div class="t6-botones">${(reto.manos[quienJugo(sel.datos[0])] ?? []).map(c => `<button class="t6-mini t6-mini--grande" data-nueva="${c}">${c}</button>`).join('') || '<p>No tiene cartas en la mano.</p>'}</div>` : ''}
      ${!resultado && p === 'hueco' ? `<div class="t6-huecos">${opcionesHueco().map(o => `<button class="boton boton--texto" data-hueco="${o.k}">${o.texto}</button>`).join('')}</div>` : ''}
      ${resultado ? resultadoHTML() : sel ? `
        <p class="t6-aviso"><b>${NOMBRE[sel.tipo]}:</b> ${negrita(PIDE[p])}</p>
        <div class="t6-botones">
          ${p === 'orden' && (sel.orden?.length ?? 0) === reto.jugadas.length ? '<button class="boton" data-accion="listo">Colocar</button>' : ''}
          ${p === 'orden' && sel.orden?.length ? '<button class="boton boton--texto" data-accion="borrar">Borrar el orden</button>' : ''}
          <button class="boton boton--texto" data-accion="cancelar">← Elegir otra</button>
        </div>` : `
        ${reto.especiales.some(t => t === 'cambia') ? `<p class="t6-llevadas">En la mano: ${Object.entries(reto.manos).map(([q, m]) => `${q} ${m.join(', ') || '—'}`).join(' · ')}</p>` : ''}
        <p class="t6-aviso">Tienen <b>dos cartas especiales</b> boca arriba. ¿Usan una para que el búfalo se lleve más cabezas que ustedes?</p>
        <div class="t6-especiales">${reto.especiales.map(t => `<button class="t6-especial" data-especial="${t}">
          <img src="${base}${FOTO[t]}" alt=""><span><b>${NOMBRE[t]}</b><small>${negrita(AYUDA[t])}</small></span></button>`).join('')}</div>
        <div class="t6-botones"><button class="boton boton--texto" data-accion="ninguna">No usar ninguna</button></div>`}`;
  }

  const tu = x => x.quien === 'Tú';

  function resultadoHTML() {
    const { accion: a, r, mejor, optima } = resultado;
    const ver = mostrarMejor ? mejor.resultado : r;
    const pasos = ver.pasos.map(x => `<li><b style="color:${COLOR[x.quien] ?? '#fff'}">${x.quien === BUFALO ? '🦬 Búfalo' : x.quien}</b> ${x.motivo === 'empujada' ? `${tu(x) ? 'empujaste' : 'empujó'} el ${x.carta} a una fila llena` : `${tu(x) ? 'pusiste' : 'puso'} el ${x.carta} en la fila ${x.fila + 1}`}${x.llevadas.length ? ` y ${tu(x) ? 'te llevaste' : 'se llevó'} <b>${x.llevadas.length} cartas (${sumaCabezas(x.llevadas)} 🐮)</b>` : ''}${x.motivo === 'baja' ? ' (carta baja)' : ''}.</li>`).join('');
    const veredicto = optima
      ? (mejor.accion.tipo === null ? '✅ <b>Bien:</b> aquí no hacía falta ninguna especial.' : '🏆 <b>¡La mejor jugada!</b>')
      : `🤔 <b>Había una mejor:</b> ${negrita(describir(reto, mejor.accion))} (equipo ${mejor.resultado.equipo} 🐮 · búfalo ${mejor.resultado.bufalo} 🐮).`;
    return `<div class="t6-respuesta t6-respuesta--${optima ? 'bien' : 'mal'}" aria-live="polite">
        <p class="t6-llevadas">${mostrarMejor ? 'La mejor jugada' : 'Tu jugada'}: ${negrita(describir(reto, mostrarMejor ? mejor.accion : a))}</p>
        <p class="t6-marcador-bufalo"><span>👥 Equipo <b>${ver.equipo}</b> 🐮</span><span>🦬 Búfalo <b>${ver.bufalo}</b> 🐮</span></p>
        <ul class="t6-pasos">${pasos}</ul>
        <p>${veredicto}</p>
        <div class="t6-botones">
          ${!optima ? `<button class="boton boton--texto" data-accion="ver">${mostrarMejor ? 'Ver la mía' : 'Ver la mejor'}</button>` : ''}
          <button class="boton" data-accion="otro">Otro reto</button>
        </div>
      </div>`;
  }

  function tocar(dato) {
    sel.datos.push(dato);
    if (!paso()) terminar(accion());
  }

  contenedor.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.filtro) { filtro = d.filtro; otro(); }
    else if (d.accion === 'otro') otro();
    else if (d.accion === 'ver') mostrarMejor = !mostrarMejor;
    else if (d.accion === 'ninguna') terminar({ tipo: null });
    else if (d.accion === 'cancelar') sel = null;
    else if (d.accion === 'listo') tocar(sel.orden);
    else if (d.accion === 'borrar') sel.orden = [];
    else if (d.especial) sel = { tipo: d.especial, datos: [] };
    else if (!sel || resultado) return;
    else if (d.jugada) {
      const c = Number(d.jugada);
      if (paso() === 'orden') sel.orden = [...(sel.orden ?? []), c];
      else tocar(c);
    } else if (d.fila !== undefined) tocar(Number(d.fila));
    else if (d.mesa) { const [fila, pos] = d.mesa.split(',').map(Number); tocar({ fila, pos }); }
    else if (d.nueva) tocar(Number(d.nueva));
    else if (d.hueco !== undefined) tocar(Number(d.hueco));
    else return;
    pintar();
  };

  otro();
  pintar();
  return () => { contenedor.onclick = null; };
}
