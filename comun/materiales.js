// 🎒 Materiales de una categoría (spec 044): qué llevar y para qué juegos sirve. Sale de los datos de cada juego.
Musa.materiales = (() => {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const enlaces = juegos => juegos.map(j => `<a class="material-juego" href="#${esc(j.id)}">${esc(j.nombre)}</a>`).join('');
  const tarjeta = (titulo, juegos) => `<section class="material">
      <h3>${esc(titulo)}<small>${juegos.length} ${juegos.length === 1 ? 'juego' : 'juegos'}</small></h3>
      <div>${enlaces(juegos)}</div>
    </section>`;

  // Se ve como un filtro más de la categoría (spec 045)
  function html(categoria, juegos) {
    const { grupos, sinNada } = MusaFiltro.porMaterial(juegos, categoria);
    return `<p class="portada-resumen">Qué llevar para ${esc(categoria.nombre)} y para qué juegos sirve.</p>
      <div class="materiales">
        ${grupos.map(g => tarjeta(g.nombre, g.juegos)).join('')}
        ${categoria.siempre?.length ? `<section class="material"><h3>Para cualquier evento</h3>
          <div>${categoria.siempre.map(m => `<span class="material-suelto">${esc(m)}</span>`).join('')}</div></section>` : ''}
        ${sinNada.length ? tarjeta('No necesitan nada', sinNada) : ''}
      </div>`;
  }

  return { html };
})();
