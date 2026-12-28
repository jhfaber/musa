// Guía "Cómo jugar" del modo jefe de obra con el estilo del PDF (spec 136): franjas de color, el turno en filas, los dos
// sabotajes con su dibujo y las cartas con la foto al lado. Solo pinta: todo sale de la pestaña "Cómo jugar" de reglas.json
// (única fuente, decisión 0013), lo mismo que leen el simulador y los PDF. htmlGuia es pura (sin DOM) para poder probarla.

const COLOR = { verde: ['#2e8b57', '#eef7ee'], cafe: ['#c98a14', '#fff6e0'], morado: ['#3c2f86', '#eef0fb'], rojo: ['#b3261e', '#fdecea'] };
const ESPECIALES = ['cambioMetas', 'desvio', 'tesoro', 'cambioManos'];
const SABOTEAR = ['prohibicion', 'paso'];

const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
// El ícono del principio de una línea ("🛤️ **Pones…**") va aparte, grande, a la izquierda
function partir(t) {
  const m = String(t).match(/^(\S+)\s+([\s\S]*)$/);
  return m && !/^[\p{L}\p{N}*"¡¿(]/u.test(m[1]) ? [m[1], m[2]] : ['', t];
}

// Los dos símbolos de sabotear, dibujados: con raya (prohibido) y sin raya, con la puerta
const SIMBOLO = {
  'con-raya': '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="#fff" stroke="#c41e24" stroke-width="11"/><line x1="23" y1="23" x2="77" y2="77" stroke="#c41e24" stroke-width="11"/></svg>',
  'sin-raya': '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="#fff" stroke="#c41e24" stroke-width="11"/><rect x="37" y="27" width="26" height="46" rx="3" fill="#7c4e26" stroke="#46280f" stroke-width="2.5"/><line x1="41" y1="42" x2="59" y2="42" stroke="#46280f" stroke-width="2"/><circle cx="57.5" cy="54" r="2.6" fill="#f0c850"/></svg>'
};

const panel = (color, titulo, cuerpo, n) => {
  const [fuerte, suave] = COLOR[color];
  return `<section class="gj-panel" style="--f:${fuerte};--s:${suave}"><h3>${n ? `<span class="gj-n">${esc(n)}</span>` : ''}${esc(titulo)}</h3><div class="gj-cuerpo">${cuerpo}</div></section>`;
};
const parrafos = ps => (ps ?? []).map(p => `<p>${md(p)}</p>`).join('');
const fotos = (fila, base) => fila?.length ? `<div class="gj-fotos">${fila.map(f => `<figure><img src="${esc(base + f.img)}" alt="" loading="lazy"><figcaption>${esc(f.pie ?? '')}</figcaption></figure>`).join('')}</div>` : '';
const tabla = r => r ? `<div class="gj-tabla"><table><tr><th>👥</th>${r.columnas.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${r.filas.map(f => `<tr>${f.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')}</table></div>` : '';
function mesa(m, base) {
  if (!m) return '';
  const piezas = m.piezas.map(p => `<div class="gj-pieza${p.vacio ? ' gj-vacio' : ''}" style="grid-column:${p.c};grid-row:${p.f}">${p.img ? `<img src="${esc(base + p.img)}" alt="">` : p.emoji ? `<span>${esc(p.emoji)}</span>` : ''}</div>`).join('');
  return `<div class="gj-mesa" style="grid-template-columns:repeat(${m.columnas},1fr);grid-template-rows:repeat(${m.filas},auto)">${piezas}</div>${m.pie ? `<p class="gj-pie">${md(m.pie)}</p>` : ''}`;
}
const opciones = ps => `<p>${md(ps[0])}</p><div class="gj-opciones">${ps.slice(1).map(t => { const [ico, txt] = partir(t); return `<div class="gj-op"><span class="gj-ico">${esc(ico)}</span><p>${md(txt)}</p></div>`; }).join('')}</div>`;
const sabotaje = (cartas, base) => `<div class="gj-sabotaje">${cartas.map(c => `<div class="gj-sab">
  <div class="gj-simb">${SIMBOLO[c.cuadro?.simbolo] ?? ''}</div><b class="gj-nombre">${esc(c.t.split(' · ')[0])}</b>
  <div class="gj-mini">${c.fila.map(f => `<img src="${esc(base + f.img)}" alt="${esc(f.pie ?? '')}">`).join('')}</div>
  <b class="gj-frase">${esc(c.cuadro?.frase)}</b><small>${esc(c.cuadro?.detalle)}</small></div>`).join('')}</div>`;
const filaCarta = (s, base) => `<div class="gj-carta"><img src="${esc(base + s.fila[0].img)}" alt=""><p><b>${esc(s.t)}:</b> ${s.p.map(md).join(' ')}</p></div>`;

// La guía completa, en el orden del PDF (cada parte con su color)
export function htmlGuia(reglas, base = '') {
  const S = reglas.pestanas.find(p => p.id === 'como-jugar').secciones;
  const termina = t => S.find(s => s.t.endsWith(t));
  const carta = id => S.find(s => s.carta?.id === id);
  const cartas = S.filter(s => s.carta);
  const idea = termina('La idea en 10 segundos'), separa = termina('Separa las cartas'), roles = termina('Reparte los roles (en secreto)');
  const mina = termina('Arma la mina'), turno = termina('Tu turno'), jefe = termina('El jefe de obra'), gana = termina('¿Quién gana?');
  return [
    panel('verde', idea.t, parrafos(idea.p)),
    panel('morado', separa.t, parrafos(separa.p), separa.n),
    panel('morado', roles.t, parrafos(roles.p) + fotos(roles.fila, base) + tabla(roles.reparto), roles.n),
    panel('cafe', mina.t, parrafos(mina.p) + mesa(mina.mesa, base) + fotos(mina.fila, base), mina.n),
    panel('verde', turno.t, opciones(turno.p), turno.n),
    panel('rojo', '⛔ Sabotear: las acciones más comunes', sabotaje(SABOTEAR.map(carta), base)),
    panel('cafe', jefe.t, parrafos(jefe.p) + tabla(jefe.reparto), jefe.n),
    panel('morado', '🃏 Las cartas', cartas.filter(s => !ESPECIALES.includes(s.carta.id)).map(s => filaCarta(s, base)).join('')),
    panel('cafe', '✨ Cartas especiales', cartas.filter(s => ESPECIALES.includes(s.carta.id)).map(s => filaCarta(s, base)).join('')),
    panel('morado', gana.t, parrafos(gana.p))
  ].join('');
}

const CSS = `
.gj { display: flex; flex-direction: column; gap: 14px; color: #2a2150; }
.gj-panel { background: var(--s); border-radius: 14px; overflow: hidden; }
.gj-panel h3 { margin: 0; padding: 9px 14px; background: var(--f); color: #fff; font-size: 1.02rem; display: flex; align-items: center; gap: 8px; }
.gj-n { display: inline-grid; place-items: center; width: 1.6em; height: 1.6em; border-radius: 50%; background: rgba(255,255,255,.25); font-size: .85em; }
.gj-cuerpo { padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; font-size: .95rem; line-height: 1.42; }
.gj-cuerpo p { margin: 0; }
.gj-opciones { display: flex; flex-direction: column; gap: 7px; }
.gj-op { display: flex; align-items: center; gap: 12px; background: #fff; border-radius: 10px; padding: 8px 12px; }
.gj-ico { flex: none; width: 2.1rem; text-align: center; font-size: 1.6rem; line-height: 1; }
.gj-sabotaje { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.gj-sab { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; background: #fff; border: 2px solid #e8b4ae; border-radius: 12px; padding: 10px 6px; min-width: 0; }
.gj-simb svg { width: 54px; height: 54px; display: block; }
.gj-nombre { font-size: .92rem; }
.gj-mini { display: flex; gap: 3px; justify-content: center; flex-wrap: wrap; }
.gj-mini img { height: 46px; border-radius: 4px; }
.gj-frase { color: #b3261e; font-size: 1.02rem; line-height: 1.2; }
.gj-sab small { color: #6b5f8f; font-size: .78rem; line-height: 1.25; }
.gj-carta { display: flex; align-items: center; gap: 12px; padding: 6px 0; border-top: 1px solid rgba(0,0,0,.08); }
.gj-carta:first-child { border-top: 0; padding-top: 0; }
.gj-carta img { width: 54px; flex: none; border-radius: 6px; }
.gj-fotos { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.gj-fotos figure { margin: 0; width: 84px; text-align: center; }
.gj-fotos img { width: 100%; border-radius: 6px; display: block; }
.gj-fotos figcaption { font-size: .74rem; line-height: 1.2; margin-top: 3px; }
.gj-tabla { overflow-x: auto; }
.gj-tabla table { border-collapse: collapse; margin: 0 auto; font-size: .86rem; }
.gj-tabla th, .gj-tabla td { border: 1px solid #c9c2e6; padding: 3px 10px; background: #fff; text-align: center; font-weight: 400; }
.gj-tabla tr:first-child th { background: #e4e0f6; font-weight: 600; }
.gj-mesa { display: grid; gap: 3px; max-width: 420px; margin: 0 auto; width: 100%; }
.gj-pieza { aspect-ratio: 2 / 3; border-radius: 4px; background: #fff; display: grid; place-items: center; overflow: hidden; font-weight: 700; color: #3c2f86; }
.gj-pieza img { width: 100%; height: 100%; object-fit: cover; }
.gj-vacio { background: transparent; border: 1.5px dashed #c9a24a; }
.gj-pie { font-size: .84rem; text-align: center; }
@media (max-width: 380px) { .gj-sabotaje { grid-template-columns: 1fr; } }
`;

export function montar(caja, { base, reglas }) {
  if (!document.getElementById('estilos-guia-jefe')) {
    const st = document.createElement('style');
    st.id = 'estilos-guia-jefe';
    st.textContent = CSS;
    document.head.append(st);
  }
  caja.innerHTML = `<div class="gj">${htmlGuia(reglas, base)}</div>`;
}
